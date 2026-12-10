<?php

namespace App\Services;

use App\Models\AvailabilityException;
use App\Models\Booking;
use App\Models\Instructor;
use App\Models\InstructorAvailability;
use App\Models\Location;
use App\Models\ServiceType;
use App\Models\Setting;
use Carbon\Carbon;
use Carbon\CarbonImmutable;
use Illuminate\Support\Collection;

class CalendarAvailabilityService
{
    public function __construct(
        protected GoogleCalendarService $calendar
    ) {
    }

    /**
     * Calculate all available slots and eligible instructors/examiners for a date, location, and service.
     *
     * Handles working hours, website bookings, unexpired checkout holds, travel buffers,
     * minimum notice, holidays/exceptions, Adelaide DST, UTC conversions, and Google FreeBusy periods.
     */
    public function getAvailableSlots(
        ServiceType $service,
        Location $location,
        string $dateString,
        ?int $instructorId = null,
        ?string $transmission = null
    ): array {
        $tz = config('google_calendar.timezone', 'Australia/Adelaide');
        $targetDate = Carbon::parse($dateString, $tz)->startOfDay();
        $dayOfWeek = $targetDate->dayOfWeek;
        $durationMinutes = max(15, (int) ($service->default_duration_minutes ?? 60));

        $instructorQuery = Instructor::whereNull('admin_deleted_at')
            ->where('is_active', true)
            ->whereIn('verification_status', ['approved', 'verified'])
            ->whereHas('locations', fn ($q) => $q->where('locations.id', $location->id))
            ->where('is_examiner', (bool) $service->is_test);

        if ($instructorId !== null) {
            $instructorQuery->where('id', $instructorId);
        }

        if (!empty($transmission)) {
            $instructorQuery->where(function ($q) use ($transmission) {
                $q->where('car_transmission', $transmission)
                  ->orWhere('car_transmission', 'both');
            });
        }

        $instructors = $instructorQuery->withCount([
            'bookings as completed_lessons_count' => fn ($query) => $query
                ->where('booking_status', 'completed')
                ->whereHas('serviceType', fn ($serviceQuery) => $serviceQuery->where('is_test', false)),
            'bookings as completed_tests_count' => fn ($query) => $query
                ->where('booking_status', 'completed')
                ->whereHas('serviceType', fn ($serviceQuery) => $serviceQuery->where('is_test', true)),
        ])->get();

        $globalLeadHours = (int) Setting::get('booking_lead_time_hours', 12);
        $nowAdelaide = Carbon::now($tz);

        $availableSlots = [];
        $unavailableCalendarInstructors = [];

        foreach ($instructors as $instructor) {
            $bufferMinutes = max(0, (int) ($instructor->travel_buffer_minutes ?? 15));
            $noticeHours = $instructor->min_booking_notice_hours !== null
                ? max(0, (int) $instructor->min_booking_notice_hours)
                : $globalLeadHours;
            $minimumStartTime = $nowAdelaide->copy()->addHours($noticeHours);

            $rangeStart = $targetDate->copy()->subMinutes($bufferMinutes);
            $rangeEnd = $targetDate->copy()->addDay()->addMinutes($bufferMinutes);

            try {
                $busyPeriods = $this->calendar->busyPeriods($instructor, $rangeStart, $rangeEnd);
            } catch (\Throwable) {
                // If a connected calendar fails, never falsely expose unchecked time slots
                $unavailableCalendarInstructors[] = $instructor->name;
                continue;
            }

            $schedules = InstructorAvailability::where('instructor_id', $instructor->id)
                ->where('day_of_week', $dayOfWeek)
                ->get();

            if ($schedules->isEmpty()) {
                $schedules = collect([
                    (object) [
                        'start_time' => '08:30:00',
                        'end_time' => '17:30:00',
                        'is_active' => true,
                    ],
                ]);
            } else {
                $schedules = $schedules->where('is_active', true);
            }

            if ($schedules->isEmpty()) {
                continue;
            }

            $exceptions = AvailabilityException::where('instructor_id', $instructor->id)
                ->whereDate('date', $targetDate->toDateString())
                ->where('is_unavailable', true)
                ->get();

            $isFullDayOff = $exceptions->contains(fn ($ex) => empty($ex->start_time) && empty($ex->end_time));
            if ($isFullDayOff) {
                continue;
            }

            $existingBookings = $this->activeBookingsForDate($instructor->id, $targetDate);

            foreach ($schedules as $sched) {
                $schedStart = Carbon::parse($targetDate->toDateString() . ' ' . $sched->start_time, $tz);
                $schedEnd = Carbon::parse($targetDate->toDateString() . ' ' . $sched->end_time, $tz);

                $slotCursor = $schedStart->copy();

                while ($slotCursor->copy()->addMinutes($durationMinutes)->lte($schedEnd)) {
                    $slotStart = $slotCursor->copy();
                    $slotEnd = $slotStart->copy()->addMinutes($durationMinutes);

                    if ($slotStart->lt($minimumStartTime)) {
                        $slotCursor->addMinutes(30);
                        continue;
                    }

                    if ($this->hasWebsiteBookingOverlap($existingBookings, $slotStart, $slotEnd, $bufferMinutes, $tz)) {
                        $slotCursor->addMinutes(30);
                        continue;
                    }

                    if ($this->hasExceptionOverlap($exceptions, $targetDate, $slotStart, $slotEnd, $bufferMinutes, $tz)) {
                        $slotCursor->addMinutes(30);
                        continue;
                    }

                    if ($this->calendar->overlaps($busyPeriods, $slotStart, $slotEnd, $bufferMinutes)) {
                        $slotCursor->addMinutes(30);
                        continue;
                    }

                    $price = (float) $service->default_price;

                    $availableSlots[] = [
                        'instructor_id' => $instructor->id,
                        'instructor_name' => $instructor->name,
                        'instructor_image' => $instructor->profile_image,
                        'car_model' => $instructor->car_model,
                        'car_transmission' => $instructor->car_transmission,
                        'is_examiner' => (bool) $instructor->is_examiner,
                        'location_id' => $location->id,
                        'location_name' => $location->name,
                        'service_type_id' => $service->id,
                        'service_name' => $service->name,
                        'date' => $targetDate->toDateString(),
                        'start_time' => $slotStart->format('Y-m-d H:i:s'),
                        'end_time' => $slotEnd->format('Y-m-d H:i:s'),
                        'start_time_utc' => CarbonImmutable::instance($slotStart)->utc()->toIso8601String(),
                        'end_time_utc' => CarbonImmutable::instance($slotEnd)->utc()->toIso8601String(),
                        'display_time' => $slotStart->format('g:i A'),
                        'display_end' => $slotEnd->format('g:i A'),
                        'duration_minutes' => $durationMinutes,
                        'price' => number_format($price, 2, '.', ''),
                        'currency' => 'AUD',
                    ];

                    $slotCursor->addMinutes(30);
                }
            }
        }

        return [
            'slots' => $availableSlots,
            'instructors' => $instructors,
            'calendar_warning' => count($unavailableCalendarInstructors) > 0
                ? 'Live Google Calendar verification was temporarily unavailable for ' . count($unavailableCalendarInstructors) . ' provider(s). Their times are hidden to protect against double bookings.'
                : null,
        ];
    }

    /**
     * Validate an exact slot for checkout / confirmation (website bookings + travel buffer + notice + Google FreeBusy).
     */
    public function isSlotAvailableForBooking(
        Instructor $instructor,
        Carbon $startTime,
        Carbon $endTime,
        ?int $ignoreBookingId = null
    ): array {
        $tz = config('google_calendar.timezone', 'Australia/Adelaide');
        $bufferMinutes = max(0, (int) ($instructor->travel_buffer_minutes ?? 15));
        $bufferedStart = $startTime->copy()->subMinutes($bufferMinutes);
        $bufferedEnd = $endTime->copy()->addMinutes($bufferMinutes);

        $overlappingBooking = Booking::where('instructor_id', $instructor->id)
            ->when($ignoreBookingId !== null, fn ($q) => $q->where('id', '!=', $ignoreBookingId))
            ->where(function ($q) {
                $q->whereIn('booking_status', ['confirmed', 'in_progress'])
                  ->orWhere(function ($pendingQ) use ($q) {
                      $pendingQ->where('booking_status', 'pending')
                               ->where(function ($expQ) {
                                   $expQ->whereNull('expires_at')
                                        ->orWhere('expires_at', '>', Carbon::now('Australia/Adelaide'));
                               });
                  });
            })
            ->where('start_time', '<', $bufferedEnd)
            ->where('end_time', '>', $bufferedStart)
            ->first();

        if ($overlappingBooking) {
            return [
                'available' => false,
                'reason' => 'overlapping_website_booking',
                'message' => 'The selected appointment slot overlaps another booking or travel buffer.',
            ];
        }

        $targetDate = Carbon::parse($startTime->format('Y-m-d'), $tz);
        $exceptions = AvailabilityException::where('instructor_id', $instructor->id)
            ->whereDate('date', $targetDate->toDateString())
            ->where('is_unavailable', true)
            ->get();

        if ($this->hasExceptionOverlap($exceptions, $targetDate, $startTime, $endTime, 0, $tz)) {
            return [
                'available' => false,
                'reason' => 'leave_or_holiday',
                'message' => 'This date or time is marked unavailable by the instructor.',
            ];
        }

        if ($instructor->hasGoogleCalendarConnected()) {
            try {
                $periods = $this->calendar->busyPeriods($instructor, $bufferedStart, $bufferedEnd);
                if ($this->calendar->overlaps($periods, $startTime, $endTime, $bufferMinutes)) {
                    return [
                        'available' => false,
                        'reason' => 'google_calendar_busy',
                        'message' => 'This time conflicts with an external event or travel buffer in Google Calendar.',
                    ];
                }
            } catch (\Throwable) {
                return [
                    'available' => false,
                    'reason' => 'google_calendar_unreachable',
                    'message' => 'Live Google Calendar availability could not be verified right now.',
                ];
            }
        }

        return ['available' => true, 'reason' => null, 'message' => null];
    }

    private function activeBookingsForDate(int $instructorId, Carbon $targetDate): Collection
    {
        return Booking::where('instructor_id', $instructorId)
            ->whereDate('start_time', '>=', $targetDate->copy()->subDay()->toDateString())
            ->whereDate('start_time', '<=', $targetDate->copy()->addDay()->toDateString())
            ->where(function ($q) {
                $q->whereIn('booking_status', ['confirmed', 'in_progress'])
                  ->orWhere(function ($pendingQ) {
                      $pendingQ->where('booking_status', 'pending')
                               ->where(function ($expQ) {
                                   $expQ->whereNull('expires_at')
                                        ->orWhere('expires_at', '>', Carbon::now('Australia/Adelaide'));
                               });
                  });
            })
            ->get(['id', 'start_time', 'end_time']);
    }

    private function hasWebsiteBookingOverlap(
        Collection $bookings,
        Carbon $slotStart,
        Carbon $slotEnd,
        int $bufferMinutes,
        string $tz
    ): bool {
        $bufferedStart = $slotStart->copy()->subMinutes($bufferMinutes);
        $bufferedEnd = $slotEnd->copy()->addMinutes($bufferMinutes);

        return $bookings->contains(function ($b) use ($bufferedStart, $bufferedEnd, $tz) {
            $bStart = Carbon::parse($b->getRawOriginal('start_time') ?: $b->start_time, $tz);
            $bEnd = Carbon::parse($b->getRawOriginal('end_time') ?: $b->end_time, $tz);
            return $bufferedStart->lt($bEnd) && $bufferedEnd->gt($bStart);
        });
    }

    private function hasExceptionOverlap(
        Collection $exceptions,
        Carbon $targetDate,
        Carbon $slotStart,
        Carbon $slotEnd,
        int $bufferMinutes,
        string $tz
    ): bool {
        $bufferedStart = $bufferMinutes > 0 ? $slotStart->copy()->subMinutes($bufferMinutes) : $slotStart;
        $bufferedEnd = $bufferMinutes > 0 ? $slotEnd->copy()->addMinutes($bufferMinutes) : $slotEnd;

        return $exceptions->contains(function ($ex) use ($targetDate, $bufferedStart, $bufferedEnd, $tz) {
            if (empty($ex->start_time) || empty($ex->end_time)) {
                return true;
            }
            $exStart = Carbon::parse($targetDate->toDateString() . ' ' . $ex->start_time, $tz);
            $exEnd = Carbon::parse($targetDate->toDateString() . ' ' . $ex->end_time, $tz);
            return $bufferedStart->lt($exEnd) && $bufferedEnd->gt($exStart);
        });
    }
}
