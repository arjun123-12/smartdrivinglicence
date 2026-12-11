<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\AvailabilityException;
use App\Models\Booking;
use App\Models\GoogleCalendarConflict;
use App\Models\Instructor;
use App\Models\InstructorAvailability;
use App\Models\ServiceType;
use App\Models\Setting;
use App\Services\CalendarSyncService;
use App\Services\GoogleCalendarService;
use App\Services\GoogleOAuthService;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class GoogleCalendarController extends Controller
{
    public function status(Request $request, GoogleOAuthService $oauth, GoogleCalendarService $calendar): JsonResponse
    {
        $instructor = $this->instructor($request);

        return response()->json($this->buildStatusPayload($instructor, $oauth, $calendar));
    }

    public function connect(Request $request, GoogleOAuthService $oauth): JsonResponse
    {
        $instructor = $this->instructor($request);
        abort_unless($oauth->configured(), 503, 'Google Calendar has not been configured.');

        $returnTo = (string) $request->input('return_to', '/instructor/status');
        $state = $oauth->createStateToken($instructor, $returnTo);

        return response()->json(['url' => $oauth->authorizationUrl($state)]);
    }

    /**
     * Public OAuth2 callback matching GOOGLE_REDIRECT_URI (/api/v1/google-calendar/callback).
     * Verifies expiring single-use state token cleanly without trusting client identity claims.
     */
    public function callback(
        Request $request,
        GoogleOAuthService $oauth,
        CalendarSyncService $sync
    ): RedirectResponse {
        $frontendUrl = rtrim(config('app.frontend_url') ?: env('FRONTEND_URL', 'https://a1smartdriving.com.au'), '/');
        $error = $request->query('error');
        $code = $request->query('code');
        $state = $request->query('state');

        if ($error) {
            return redirect()->away($frontendUrl . '/instructor/status?google_calendar=cancelled');
        }

        if (!is_string($code) || $code === '' || !is_string($state) || strlen($state) !== 64) {
            return redirect()->away($frontendUrl . '/instructor/status?google_calendar=error&reason=invalid_callback');
        }

        try {
            $payload = $oauth->consumeStateToken($state);
            $returnTo = $payload['return_to'] ?? '/instructor/status';
            $instructor = Instructor::whereNull('admin_deleted_at')->findOrFail((int) $payload['instructor_id']);
            abort_unless($instructor->isApproved(), 403);

            $tokens = $oauth->exchangeCode($code);
            $oauth->persistTokens($instructor, $tokens);

            try {
                $sync->ensureDedicatedBookingCalendar($instructor);
                $sync->syncInstructor($instructor);
            } catch (\Throwable) {
                // Initial background sync warnings should not block OAuth connection completion
            }

            $sep = str_contains($returnTo, '?') ? '&' : '?';
            return redirect()->away($frontendUrl . $returnTo . $sep . 'google_calendar=connected');
        } catch (\Throwable $e) {
            \Illuminate\Support\Facades\Log::error('Google Calendar OAuth failed', [
                'exception' => get_class($e),
                'file' => $e->getFile(),
                'line' => $e->getLine(),
                'code' => $e->getCode(),
            ]);
            return redirect()->away($frontendUrl . '/instructor/status?google_calendar=error&reason=oauth_failed');
        }
    }

    /**
     * Legacy SPA-driven completion endpoint retained cleanly for compatibility.
     */
    public function complete(
        Request $request,
        GoogleOAuthService $oauth,
        GoogleCalendarService $calendar,
        CalendarSyncService $sync
    ): JsonResponse {
        $instructor = $this->instructor($request);
        $data = $request->validate([
            'state' => 'required|string|size:64|alpha_num:ascii',
            'code' => 'required|string|max:2048',
        ]);

        try {
            $oauth->consumeStateToken($data['state'], $instructor);
            $tokens = $oauth->exchangeCode($data['code']);
            $oauth->persistTokens($instructor, $tokens);

            try {
                $sync->ensureDedicatedBookingCalendar($instructor);
            } catch (\Throwable) {
                // Calendar list / dedicated calendar setup can still be retried in settings
            }
        } catch (\Exception $e) {
            abort(422, $e->getMessage() ?: 'Google Calendar authorization failed. Please reconnect.');
        }

        return response()->json([
            ...$this->buildStatusPayload($instructor->fresh(), $oauth, $calendar),
            'connected' => true,
            'configured' => true,
        ]);
    }

    public function calendars(Request $request, CalendarSyncService $sync): JsonResponse
    {
        $instructor = $this->instructor($request);
        abort_unless($instructor->hasGoogleCalendarConnected(), 422, 'Google Calendar is not connected.');

        try {
            $calendars = $sync->fetchCalendars($instructor);
        } catch (\Throwable $e) {
            abort(422, $e->getMessage() ?: 'Unable to fetch Google Calendars.');
        }

        return response()->json([
            'status' => 'success',
            'account_email' => $instructor->fresh()->google_account_email,
            'booking_calendar_id' => $instructor->google_booking_calendar_id,
            'booking_calendar_name' => $instructor->google_booking_calendar_name ?: $instructor->bookingCalendarTitle(),
            'selected_calendars' => GoogleCalendarService::filterSelectedCalendars($instructor->google_selected_calendars ?: []) ?: ['primary'],
            'calendars' => $calendars,
        ]);
    }

    public function updateSettings(
        Request $request,
        GoogleOAuthService $oauth,
        GoogleCalendarService $calendar,
        CalendarSyncService $sync
    ): JsonResponse {
        $instructor = $this->instructor($request);

        $validated = $request->validate([
            'selected_calendars' => 'sometimes|array|min:1|max:25',
            'selected_calendars.*' => 'required|string|max:255',
            'google_availability_mode' => 'sometimes|in:weekly_hours,google_calendar',
            'google_availability_calendar_id' => 'sometimes|nullable|string|max:255',
            'create_booking_calendar' => 'sometimes|boolean',
            'create_availability_calendar' => 'sometimes|boolean',
            'travel_buffer_minutes' => 'sometimes|integer|min:0|max:120',
            'min_booking_notice_hours' => 'sometimes|nullable|integer|min:0|max:168',
            'schedules' => 'sometimes|array',
            'schedules.*.day_of_week' => 'required_with:schedules|integer|between:0,6|distinct',
            'schedules.*.start_time' => 'required_with:schedules|date_format:H:i:s',
            'schedules.*.end_time' => 'required_with:schedules|date_format:H:i:s|after:schedules.*.start_time',
            'schedules.*.is_active' => 'required_with:schedules|boolean',
        ]);

        DB::transaction(function () use ($instructor, $validated) {
            $locked = Instructor::whereKey($instructor->id)->lockForUpdate()->firstOrFail();

            if (array_key_exists('selected_calendars', $validated)) {
                $locked->google_selected_calendars = GoogleCalendarService::filterSelectedCalendars($validated['selected_calendars']) ?: ['primary'];
            }
            if (array_key_exists('google_availability_mode', $validated)) {
                $locked->google_availability_mode = $validated['google_availability_mode'];
            }
            if (array_key_exists('google_availability_calendar_id', $validated)) {
                $locked->google_availability_calendar_id = $validated['google_availability_calendar_id'] ?: null;
            }
            if (array_key_exists('travel_buffer_minutes', $validated)) {
                $locked->travel_buffer_minutes = $validated['travel_buffer_minutes'];
            }
            if (array_key_exists('min_booking_notice_hours', $validated)) {
                $locked->min_booking_notice_hours = $validated['min_booking_notice_hours'];
            }
            $locked->save();

            if (!empty($validated['schedules'])) {
                foreach ($validated['schedules'] as $item) {
                    InstructorAvailability::updateOrCreate(
                        [
                            'instructor_id' => $locked->id,
                            'day_of_week' => $item['day_of_week'],
                        ],
                        [
                            'start_time' => $item['start_time'],
                            'end_time' => $item['end_time'],
                            'is_active' => $item['is_active'],
                        ]
                    );
                }
            }
        });

        $fresh = $instructor->fresh();
        if (!empty($validated['create_booking_calendar']) && $fresh->hasGoogleCalendarConnected()) {
            try {
                $sync->ensureDedicatedBookingCalendar($fresh);
                $fresh = $fresh->fresh();
            } catch (\Throwable $e) {
                abort(422, $e->getMessage() ?: 'Could not create dedicated Google booking calendar.');
            }
        }
        if (
            $fresh->hasGoogleCalendarConnected()
            && (!empty($validated['create_availability_calendar'])
                || ($fresh->google_availability_mode === 'google_calendar' && empty($fresh->google_availability_calendar_id)))
        ) {
            try {
                $sync->ensureDedicatedAvailabilityCalendar($fresh);
                $fresh = $fresh->fresh();
            } catch (\Throwable $e) {
                abort(422, $e->getMessage() ?: 'Could not create dedicated Google availability calendar.');
            }
        }

        return response()->json([
            'status' => 'success',
            'message' => 'Calendar and availability settings saved.',
            ...$this->buildStatusPayload($fresh, $oauth, $calendar),
        ]);
    }

    public function sync(
        Request $request,
        GoogleOAuthService $oauth,
        GoogleCalendarService $calendar,
        CalendarSyncService $sync
    ): JsonResponse {
        $instructor = $this->instructor($request);
        abort_unless($instructor->hasGoogleCalendarConnected(), 422, 'Connect Google Calendar first to sync.');

        try {
            $summary = $sync->syncInstructor($instructor);
        } catch (\Throwable $e) {
            return response()->json([
                'status' => 'error',
                'message' => $e->getMessage() ?: 'Synchronisation failed.',
                ...$this->buildStatusPayload($instructor->fresh(), $oauth, $calendar),
            ], 422);
        }

        return response()->json([
            'status' => 'success',
            'message' => 'Google Calendar synchronised successfully.',
            'sync_summary' => $summary,
            ...$this->buildStatusPayload($instructor->fresh(), $oauth, $calendar),
        ]);
    }

    public function storeException(Request $request): JsonResponse
    {
        $instructor = $this->instructor($request);

        $validated = $request->validate([
            'date' => 'required|date',
            'start_time' => 'nullable|required_with:end_time|date_format:H:i,H:i:s',
            'end_time' => 'nullable|required_with:start_time|date_format:H:i,H:i:s|after:start_time',
            'reason' => 'required|string|max:255',
        ]);

        $exception = AvailabilityException::create([
            'instructor_id' => $instructor->id,
            'date' => $validated['date'],
            'start_time' => $validated['start_time'] ?? null,
            'end_time' => $validated['end_time'] ?? null,
            'is_unavailable' => true,
            'reason' => $validated['reason'],
        ]);

        return response()->json([
            'status' => 'success',
            'message' => 'Unavailable time / holiday saved.',
            'data' => $exception,
        ], 201);
    }

    public function destroyException(Request $request, int $id): JsonResponse
    {
        $instructor = $this->instructor($request);
        $exception = AvailabilityException::where('instructor_id', $instructor->id)->findOrFail($id);
        $exception->delete();

        return response()->json(['status' => 'success', 'message' => 'Entry removed.']);
    }

    public function resolveConflict(Request $request, int $conflictId): JsonResponse
    {
        $instructor = $this->instructor($request);
        $validated = $request->validate([
            'resolution_note' => 'nullable|string|max:500',
        ]);

        $conflict = GoogleCalendarConflict::where('instructor_id', $instructor->id)->findOrFail($conflictId);
        $conflict->update([
            'status' => 'resolved',
            'resolved_at' => now(),
            'resolved_by' => $request->user()->id,
            'resolution_note' => $validated['resolution_note'] ?? 'Reviewed by instructor.',
        ]);

        return response()->json(['status' => 'success', 'message' => 'Conflict marked resolved.']);
    }

    public function disconnect(Request $request, GoogleOAuthService $oauth): JsonResponse
    {
        $instructor = $this->instructor($request);
        $oauth->revokeAndDisconnect($instructor);

        return response()->json([
            'status' => 'success',
            'connected' => false,
            'connection_status' => 'disconnected',
            'message' => 'Google Calendar disconnected cleanly.',
        ]);
    }

    private function instructor(Request $request): Instructor
    {
        $instructor = $request->user()->instructor;
        abort_unless($instructor?->isApproved(), 403, 'An approved instructor or examiner account is required.');

        return $instructor;
    }

    private function buildStatusPayload(
        Instructor $instructor,
        GoogleOAuthService $oauth,
        GoogleCalendarService $calendar
    ): array {
        $tz = config('google_calendar.timezone', 'Australia/Adelaide');
        $connected = $instructor->hasGoogleCalendarConnected();
        $status = $instructor->google_connection_status ?: ($connected ? 'connected' : 'disconnected');

        $existingSchedules = InstructorAvailability::where('instructor_id', $instructor->id)
            ->orderBy('day_of_week')
            ->get();

        $schedules = [];
        for ($day = 0; $day <= 6; $day++) {
            $found = $existingSchedules->firstWhere('day_of_week', $day);
            $schedules[] = $found ? [
                'day_of_week' => $day,
                'start_time' => $found->start_time,
                'end_time' => $found->end_time,
                'is_active' => (bool) $found->is_active,
            ] : [
                'day_of_week' => $day,
                'start_time' => '08:30:00',
                'end_time' => '17:30:00',
                'is_active' => true,
            ];
        }

        $exceptions = AvailabilityException::where('instructor_id', $instructor->id)
            ->whereDate('date', '>=', Carbon::now($tz)->toDateString())
            ->orderBy('date')
            ->get();

        $upcomingBookings = Booking::where('instructor_id', $instructor->id)
            ->whereIn('booking_status', ['confirmed', 'in_progress', 'pending'])
            ->where('end_time', '>=', Carbon::now($tz))
            ->with(['serviceType:id,name,is_test,default_duration_minutes', 'location:id,name'])
            ->orderBy('start_time')
            ->limit(40)
            ->get(['id', 'booking_reference', 'service_type_id', 'location_id', 'start_time', 'end_time', 'booking_status', 'payment_status', 'google_event_id', 'google_sync_status']);

        $conflicts = GoogleCalendarConflict::where('instructor_id', $instructor->id)
            ->where('status', 'open')
            ->orderByDesc('detected_at')
            ->limit(20)
            ->get();

        // Only expose sanitised start/end busy & availability intervals (no personal calendar titles or descriptions)
        $busyBlocks = [];
        $availabilityBlocks = [];
        if ($connected && $status === 'connected') {
            $rangeStart = Carbon::now($tz)->startOfDay();
            $rangeEnd = $rangeStart->copy()->addDays(14);
            try {
                foreach ($calendar->busyPeriods($instructor, $rangeStart, $rangeEnd) as [$bStart, $bEnd]) {
                    $busyBlocks[] = [
                        'start' => $bStart->setTimezone($tz)->toIso8601String(),
                        'end' => $bEnd->setTimezone($tz)->toIso8601String(),
                    ];
                }
            } catch (\Throwable) {
                foreach ($instructor->google_busy_cache ?: [] as $cached) {
                    if (!empty($cached['start']) && !empty($cached['end'])) {
                        $busyBlocks[] = [
                            'start' => Carbon::parse($cached['start'])->setTimezone($tz)->toIso8601String(),
                            'end' => Carbon::parse($cached['end'])->setTimezone($tz)->toIso8601String(),
                        ];
                    }
                }
            }

            if ($instructor->usesGoogleAvailabilityCalendar()) {
                try {
                    foreach ($calendar->availabilityWindows($instructor, $rangeStart, $rangeEnd) as [$aStart, $aEnd]) {
                        $availabilityBlocks[] = [
                            'start' => $aStart->setTimezone($tz)->toIso8601String(),
                            'end' => $aEnd->setTimezone($tz)->toIso8601String(),
                        ];
                    }
                } catch (\Throwable) {
                    foreach ($instructor->google_availability_cache ?: [] as $cached) {
                        if (!empty($cached['start']) && !empty($cached['end'])) {
                            $availabilityBlocks[] = [
                                'start' => Carbon::parse($cached['start'])->setTimezone($tz)->toIso8601String(),
                                'end' => Carbon::parse($cached['end'])->setTimezone($tz)->toIso8601String(),
                            ];
                        }
                    }
                }
            }
        }

        $globalNotice = (int) Setting::get('booking_lead_time_hours', 12);
        $serviceDurations = ServiceType::where('is_active', true)
            ->where('is_test', (bool) $instructor->is_examiner)
            ->orderBy('default_duration_minutes')
            ->get(['id', 'name', 'default_duration_minutes', 'default_price', 'is_test']);

        return [
            'configured' => $oauth->configured(),
            'enabled' => (bool) config('google_calendar.enabled', config('services.google_calendar.enabled', false)),
            'connected' => $connected && $status === 'connected',
            'connection_status' => $status,
            'is_examiner' => (bool) $instructor->is_examiner,
            'account_email' => $instructor->google_account_email,
            'booking_calendar_id' => $instructor->google_booking_calendar_id,
            'booking_calendar_name' => $instructor->google_booking_calendar_name ?: $instructor->bookingCalendarTitle(),
            'google_availability_mode' => $instructor->google_availability_mode ?: 'weekly_hours',
            'google_availability_calendar_id' => $instructor->google_availability_calendar_id,
            'google_availability_calendar_name' => $instructor->google_availability_calendar_name ?: $instructor->availabilityCalendarTitle(),
            'availability_calendar_title' => $instructor->availabilityCalendarTitle(),
            'selected_calendars' => GoogleCalendarService::filterSelectedCalendars($instructor->google_selected_calendars ?: []) ?: ['primary'],
            'calendars' => $instructor->google_calendar_list_cache ?: [],
            'last_synced_at' => $instructor->google_last_synced_at?->toIso8601String(),
            'sync_error' => $instructor->google_sync_error,
            'travel_buffer_minutes' => (int) ($instructor->travel_buffer_minutes ?? 15),
            'min_booking_notice_hours' => $instructor->min_booking_notice_hours,
            'effective_notice_hours' => $instructor->min_booking_notice_hours ?? $globalNotice,
            'timezone' => $tz,
            'working_hours' => $schedules,
            'exceptions' => $exceptions,
            'upcoming_bookings' => $upcomingBookings,
            'busy_blocks' => $busyBlocks,
            'availability_blocks' => $availabilityBlocks,
            'conflicts' => $conflicts,
            'service_durations' => $serviceDurations,
        ];
    }
}
