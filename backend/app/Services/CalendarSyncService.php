<?php

namespace App\Services;

use App\Models\AuditLog;
use App\Models\Booking;
use App\Models\GoogleCalendarConflict;
use App\Models\Instructor;
use App\Models\Notification;
use Carbon\Carbon;
use Google\Service\Calendar as GoogleServiceCalendar;
use Google\Service\Calendar\Calendar as GoogleCalendarResource;
use Google\Service\Calendar\Event as GoogleEvent;
use Google\Service\Calendar\EventDateTime as GoogleEventDateTime;
use Google\Service\Calendar\EventExtendedProperties as GoogleEventExtendedProperties;
use Google\Service\Exception as GoogleServiceException;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use RuntimeException;

class CalendarSyncService
{
    public function __construct(
        protected GoogleOAuthService $oauth,
        protected GoogleCalendarService $calendar
    ) {
    }

    /**
     * Fetch sanitised calendar list for an instructor/examiner (never includes personal event details).
     */
    public function fetchCalendars(Instructor $instructor): array
    {
        $client = $this->oauth->getAuthorizedClient($instructor);
        $service = new GoogleServiceCalendar($client);

        try {
            $list = $service->calendarList->listCalendarList(['minAccessRole' => 'freeBusyReader']);
        } catch (GoogleServiceException $e) {
            $this->handleGoogleApiException($instructor, $e, 'Failed reading calendar list.');
            throw new RuntimeException('Unable to load Google Calendars. Please check connection.');
        }

        $calendars = [];
        $primaryEmail = null;

        foreach ($list->getItems() ?? [] as $item) {
            $id = (string) $item->getId();
            $isPrimary = (bool) $item->getPrimary();
            if ($isPrimary && filter_var($id, FILTER_VALIDATE_EMAIL)) {
                $primaryEmail = $id;
            }

            $calendars[] = [
                'id' => $id,
                'summary' => (string) ($item->getSummaryOverride() ?: $item->getSummary() ?: $id),
                'primary' => $isPrimary,
                'access_role' => (string) $item->getAccessRole(),
                'time_zone' => (string) ($item->getTimeZone() ?: 'Australia/Adelaide'),
                'is_booking_calendar' => $id === $instructor->google_booking_calendar_id,
                'is_availability_calendar' => $id === $instructor->google_availability_calendar_id,
            ];
        }

        if ($primaryEmail) {
            $instructor->google_account_email = $primaryEmail;
        }
        $instructor->google_calendar_list_cache = $calendars;
        $validIds = array_column($calendars, 'id');
        if (empty($instructor->google_selected_calendars)) {
            $instructor->google_selected_calendars = ['primary'];
        } elseif (!empty($validIds)) {
            $pruned = array_values(array_filter(
                $instructor->google_selected_calendars,
                fn ($id) => $id === 'primary' || in_array((string) $id, $validIds, true)
            ));
            $instructor->google_selected_calendars = count($pruned) > 0 ? $pruned : ['primary'];
        }
        $instructor->save();

        return $calendars;
    }

    /**
     * Create or reuse the dedicated app-created availability calendar for Google-managed working hours.
     */
    public function ensureDedicatedAvailabilityCalendar(Instructor $instructor): string
    {
        $targetTitle = $instructor->availabilityCalendarTitle();
        $calendars = $this->fetchCalendars($instructor);

        if (!empty($instructor->google_availability_calendar_id)) {
            foreach ($calendars as $cal) {
                if ($cal['id'] === $instructor->google_availability_calendar_id) {
                    if ($instructor->google_availability_calendar_name !== $targetTitle) {
                        $instructor->google_availability_calendar_name = $targetTitle;
                        $instructor->save();
                    }
                    return $instructor->google_availability_calendar_id;
                }
            }
        }

        foreach ($calendars as $cal) {
            if (strcasecmp(trim($cal['summary']), trim($targetTitle)) === 0 && ($cal['access_role'] ?? '') === 'owner') {
                $instructor->google_availability_calendar_id = $cal['id'];
                $instructor->google_availability_calendar_name = $targetTitle;
                $instructor->save();
                return $cal['id'];
            }
        }

        $client = $this->oauth->getAuthorizedClient($instructor);
        $service = new GoogleServiceCalendar($client);

        $calendar = new GoogleCalendarResource();
        $calendar->setSummary($targetTitle);
        $calendar->setTimeZone(config('google_calendar.timezone', 'Australia/Adelaide'));
        $calendar->setDescription('Explicit bookable working hours managed by the instructor/examiner for A1 Smart Driving.');

        try {
            $created = $service->calendars->insert($calendar);
        } catch (GoogleServiceException $e) {
            $this->handleGoogleApiException($instructor, $e, 'Unable to create dedicated availability calendar.');
            throw new RuntimeException('Could not create A1 Smart Driving availability calendar in Google.');
        }

        $createdId = (string) $created->getId();
        $instructor->google_availability_calendar_id = $createdId;
        $instructor->google_availability_calendar_name = $targetTitle;
        $instructor->save();

        $this->fetchCalendars($instructor);

        return $createdId;
    }

    /**
     * Create or reuse the dedicated app-created booking calendar for the instructor/examiner.
     */
    public function ensureDedicatedBookingCalendar(Instructor $instructor): string
    {
        $targetTitle = $instructor->bookingCalendarTitle();
        $calendars = $this->fetchCalendars($instructor);

        // 1. Reuse stored booking calendar ID if still present
        if (!empty($instructor->google_booking_calendar_id)) {
            foreach ($calendars as $cal) {
                if ($cal['id'] === $instructor->google_booking_calendar_id) {
                    if ($instructor->google_booking_calendar_name !== $targetTitle) {
                        $instructor->google_booking_calendar_name = $targetTitle;
                        $instructor->save();
                    }
                    return $instructor->google_booking_calendar_id;
                }
            }
        }

        // 2. Reuse an existing calendar matching exact title from a previous connection
        foreach ($calendars as $cal) {
            if (strcasecmp(trim($cal['summary']), trim($targetTitle)) === 0 && ($cal['access_role'] ?? '') === 'owner') {
                $instructor->google_booking_calendar_id = $cal['id'];
                $instructor->google_booking_calendar_name = $targetTitle;
                $instructor->save();
                return $cal['id'];
            }
        }

        // 3. Create new dedicated booking calendar via Google Calendar API
        $client = $this->oauth->getAuthorizedClient($instructor);
        $service = new GoogleServiceCalendar($client);

        $calendar = new GoogleCalendarResource();
        $calendar->setSummary($targetTitle);
        $calendar->setTimeZone(config('google_calendar.timezone', 'Australia/Adelaide'));
        $calendar->setDescription('Automated driving booking events synced by A1 Smart Driving.');

        try {
            $created = $service->calendars->insert($calendar);
        } catch (GoogleServiceException $e) {
            $this->handleGoogleApiException($instructor, $e, 'Unable to create dedicated booking calendar.');
            throw new RuntimeException('Could not create A1 Smart Driving booking calendar in Google.');
        }

        $createdId = (string) $created->getId();
        $instructor->google_booking_calendar_id = $createdId;
        $instructor->google_booking_calendar_name = $targetTitle;
        $instructor->save();

        // Refresh cache with newly created calendar included
        $this->fetchCalendars($instructor);

        return $createdId;
    }

    /**
     * Idempotently create or update the Google Calendar event for a confirmed, paid booking.
     */
    public function syncConfirmedBooking(Booking $booking): void
    {
        $booking->loadMissing(['instructor', 'serviceType', 'location']);

        if ($booking->booking_status !== 'confirmed' || $booking->payment_status !== 'paid') {
            return;
        }

        $instructor = $booking->instructor;
        if (!$instructor || !$instructor->hasGoogleCalendarConnected()) {
            $booking->update(['google_sync_status' => 'not_required']);
            return;
        }

        try {
            $calendarId = $instructor->google_booking_calendar_id ?: $this->ensureDedicatedBookingCalendar($instructor);
            $client = $this->oauth->getAuthorizedClient($instructor);
            $service = new GoogleServiceCalendar($client);
            $eventPayload = $this->buildBookingEvent($booking);

            if (!empty($booking->google_event_id)) {
                try {
                    $targetCalId = $booking->google_calendar_id ?: $calendarId;
                    $updated = $service->events->patch($targetCalId, $booking->google_event_id, $eventPayload);
                    $this->markBookingSynced($booking, $targetCalId, (string) $updated->getId());
                    return;
                } catch (GoogleServiceException $e) {
                    // Only re-insert if event was permanently deleted in Google
                    if (!in_array((int) $e->getCode(), [404, 410], true)) {
                        throw $e;
                    }
                }
            }

            $created = $service->events->insert($calendarId, $eventPayload);
            $this->markBookingSynced($booking, $calendarId, (string) $created->getId());
        } catch (\Throwable $e) {
            $this->recordBookingSyncFailure($booking, $instructor, $e);
        }
    }

    /**
     * Update an existing Google Calendar event after rescheduling or instructor reassignment.
     */
    public function updateBookingEvent(Booking $booking, ?int $previousInstructorId = null): void
    {
        $booking->loadMissing(['instructor', 'serviceType', 'location']);

        if ($previousInstructorId !== null && $previousInstructorId !== (int) $booking->instructor_id && !empty($booking->google_event_id)) {
            $oldInstructor = Instructor::find($previousInstructorId);
            if ($oldInstructor && $oldInstructor->hasGoogleCalendarConnected()) {
                $this->deleteRemoteEvent($oldInstructor, $booking->google_calendar_id ?: $oldInstructor->google_booking_calendar_id, $booking->google_event_id);
            }
            $booking->google_event_id = null;
            $booking->google_calendar_id = null;
            $booking->save();
        }

        if ($booking->booking_status === 'confirmed' && $booking->payment_status === 'paid') {
            $this->syncConfirmedBooking($booking);
        }
    }

    /**
     * Cancel / remove the booking event from Google Calendar when cancelled in Laravel.
     */
    public function cancelBookingEvent(Booking $booking): void
    {
        $booking->loadMissing(['instructor']);
        $instructor = $booking->instructor;

        if (empty($booking->google_event_id) || !$instructor || !$instructor->hasGoogleCalendarConnected()) {
            $booking->update([
                'google_sync_status' => 'cancelled',
                'google_synced_at' => now(),
            ]);
            return;
        }

        $calendarId = $booking->google_calendar_id ?: $instructor->google_booking_calendar_id;
        if (!$calendarId) {
            $booking->update(['google_sync_status' => 'cancelled']);
            return;
        }

        try {
            $this->deleteRemoteEvent($instructor, $calendarId, $booking->google_event_id);
            $booking->update([
                'google_sync_status' => 'cancelled',
                'google_synced_at' => now(),
                'google_sync_error' => null,
            ]);
        } catch (\Throwable $e) {
            $this->recordBookingSyncFailure($booking, $instructor, $e);
        }
    }

    /**
     * Run full synchronisation for one instructor/examiner:
     * refresh calendar list, retry failed booking syncs, verify FreeBusy and check booking event integrity.
     */
    public function syncInstructor(Instructor $instructor): array
    {
        if (!$instructor->hasGoogleCalendarConnected()) {
            throw new RuntimeException('Google Calendar is not connected for this provider.');
        }

        $calendarId = !empty($instructor->google_booking_calendar_id)
            ? $instructor->google_booking_calendar_id
            : $this->ensureDedicatedBookingCalendar($instructor);

        $this->fetchCalendars($instructor);

        $tz = config('google_calendar.timezone', 'Australia/Adelaide');

        // 1. Retry any confirmed bookings needing sync
        $pendingBookings = Booking::where('instructor_id', $instructor->id)
            ->where('booking_status', 'confirmed')
            ->where('payment_status', 'paid')
            ->where(function ($q) {
                $q->whereNull('google_event_id')
                  ->orWhere('google_sync_status', 'failed')
                  ->orWhere('google_sync_status', 'pending');
            })
            ->where('end_time', '>=', Carbon::now($tz)->subHour())
            ->get();

        $syncedCount = 0;
        foreach ($pendingBookings as $pending) {
            $this->syncConfirmedBooking($pending);
            if ($pending->fresh()?->google_sync_status === 'synced') {
                $syncedCount++;
            }
        }

        // 2. Refresh 14-day FreeBusy availability & update cached busy blocks (and availability blocks if Google-managed)
        $windowStart = Carbon::now($tz);
        $windowEnd = $windowStart->copy()->addDays(14);
        $busyPeriods = $this->calendar->busyPeriods($instructor, $windowStart, $windowEnd);
        $busyCache = array_map(fn (array $pair) => [
            'start' => $pair[0]->utc()->toIso8601String(),
            'end' => $pair[1]->utc()->toIso8601String(),
        ], $busyPeriods);

        $availabilityCache = null;
        if ($instructor->usesGoogleAvailabilityCalendar()) {
            $windows = $this->calendar->availabilityWindows($instructor, $windowStart, $windowEnd);
            $availabilityCache = array_map(fn (array $pair) => [
                'start' => $pair[0]->utc()->toIso8601String(),
                'end' => $pair[1]->utc()->toIso8601String(),
            ], $windows);
        }

        // 3. Reconcile confirmed future bookings that already have Google Event IDs inside the dedicated calendar
        $conflictsDetected = $this->reconcileBookingEvents($instructor, $calendarId, $windowStart, $windowEnd);

        $instructor->google_busy_cache = $busyCache;
        if ($availabilityCache !== null) {
            $instructor->google_availability_cache = $availabilityCache;
        }
        $instructor->google_last_synced_at = now();
        $instructor->google_connection_status = 'connected';
        $instructor->google_sync_error = null;
        $instructor->save();

        return [
            'synced_at' => $instructor->google_last_synced_at->toIso8601String(),
            'busy_blocks_count' => count($busyPeriods),
            'retried_bookings_synced' => $syncedCount,
            'conflicts_detected' => $conflictsDetected,
        ];
    }

    /**
     * Flag conflict notifications if external edits modified or removed a confirmed paid booking event.
     * Never silently cancels or alters paid bookings in Laravel.
     */
    private function reconcileBookingEvents(
        Instructor $instructor,
        string $calendarId,
        Carbon $windowStart,
        Carbon $windowEnd
    ): int {
        $confirmedBookings = Booking::where('instructor_id', $instructor->id)
            ->where('booking_status', 'confirmed')
            ->where('payment_status', 'paid')
            ->whereNotNull('google_event_id')
            ->where('start_time', '>=', $windowStart)
            ->where('start_time', '<=', $windowEnd)
            ->get();

        if ($confirmedBookings->isEmpty()) {
            return 0;
        }

        $client = $this->oauth->getAuthorizedClient($instructor);
        $service = new GoogleServiceCalendar($client);

        try {
            $eventsResponse = $service->events->listEvents($calendarId, [
                'timeMin' => $windowStart->copy()->utc()->format(DATE_RFC3339),
                'timeMax' => $windowEnd->copy()->utc()->format(DATE_RFC3339),
                'singleEvents' => true,
                'maxResults' => 250,
            ]);
        } catch (GoogleServiceException) {
            return 0;
        }

        $eventsById = [];
        foreach ($eventsResponse->getItems() ?? [] as $ev) {
            $eventsById[(string) $ev->getId()] = $ev;
        }

        $tz = config('google_calendar.timezone', 'Australia/Adelaide');
        $newConflicts = 0;

        foreach ($confirmedBookings as $booking) {
            $remote = $eventsById[$booking->google_event_id] ?? null;

            if (!$remote || $remote->getStatus() === 'cancelled') {
                $created = $this->createConflictOnce($instructor, $booking, 'booking_deleted', 'warning',
                    "Confirmed booking {$booking->booking_reference} was removed from Google Calendar",
                    'The paid booking in A1 Smart Driving remains confirmed. Re-sync or review schedule.');
                if ($created) {
                    $newConflicts++;
                }
                continue;
            }

            $remoteStart = $remote->getStart()?->getDateTime();
            $remoteEnd = $remote->getEnd()?->getDateTime();
            if ($remoteStart && $remoteEnd) {
                $dbStart = Carbon::parse($booking->getRawOriginal('start_time') ?: $booking->start_time, $tz)->utc();
                $dbEnd = Carbon::parse($booking->getRawOriginal('end_time') ?: $booking->end_time, $tz)->utc();
                $gStart = Carbon::parse($remoteStart)->utc();
                $gEnd = Carbon::parse($remoteEnd)->utc();

                if (abs($dbStart->diffInSeconds($gStart)) > 60 || abs($dbEnd->diffInSeconds($gEnd)) > 60) {
                    $created = $this->createConflictOnce($instructor, $booking, 'booking_modified', 'warning',
                        "Confirmed booking {$booking->booking_reference} time differs in Google Calendar",
                        'External calendar edits do not overwrite paid website bookings. Please review and align.');
                    if ($created) {
                        $newConflicts++;
                    }
                }
            }
        }

        return $newConflicts;
    }

    public function recordPostPaymentConflict(Booking $booking, string $details): void
    {
        $booking->loadMissing('instructor');
        $instructor = $booking->instructor;
        if (!$instructor) {
            return;
        }

        $booking->update([
            'google_sync_status' => 'conflict',
            'google_sync_error' => mb_substr($details, 0, 255),
        ]);

        $this->createConflictOnce(
            $instructor,
            $booking,
            'double_booking_paid',
            'critical',
            "Calendar conflict occurred during payment for {$booking->booking_reference}",
            $details
        );
    }

    private function createConflictOnce(
        Instructor $instructor,
        ?Booking $booking,
        string $type,
        string $severity,
        string $title,
        string $details
    ): bool {
        $exists = GoogleCalendarConflict::where('instructor_id', $instructor->id)
            ->where('booking_id', $booking?->id)
            ->where('conflict_type', $type)
            ->where('status', 'open')
            ->exists();

        if ($exists) {
            return false;
        }

        GoogleCalendarConflict::create([
            'instructor_id' => $instructor->id,
            'booking_id' => $booking?->id,
            'conflict_type' => $type,
            'severity' => $severity,
            'title' => $title,
            'details' => $details,
            'event_start' => $booking?->start_time,
            'event_end' => $booking?->end_time,
            'google_event_id' => $booking?->google_event_id,
            'status' => 'open',
            'detected_at' => now(),
        ]);

        if ($instructor->user_id) {
            Notification::create([
                'user_id' => $instructor->user_id,
                'title' => 'Calendar Conflict Detected',
                'message' => $title,
                'type' => 'calendar_conflict',
            ]);
        }

        return true;
    }

    private function buildBookingEvent(Booking $booking): GoogleEvent
    {
        $tz = config('google_calendar.timezone', 'Australia/Adelaide');
        $isTest = (bool) $booking->serviceType?->is_test;
        $title = $isTest ? 'A1 Smart Driving - VORT Test' : 'A1 Smart Driving - Driving Lesson';

        $startLocal = Carbon::parse($booking->getRawOriginal('start_time') ?: $booking->start_time, $tz);
        $endLocal = Carbon::parse($booking->getRawOriginal('end_time') ?: $booking->end_time, $tz);
        $durationMinutes = max(1, (int) $startLocal->diffInMinutes($endLocal));

        // Privacy-friendly event body: zero payment, licence, or personal contact data
        $descriptionLines = array_filter([
            "Booking Reference: {$booking->booking_reference}",
            'Service: ' . ($booking->serviceType?->name ?? ($isTest ? 'VORT Test' : 'Driving Lesson')),
            'Suburb / Hub: ' . ($booking->location?->name ?? 'Adelaide'),
            'Date: ' . $startLocal->format('D, j M Y'),
            'Time: ' . $startLocal->format('g:i A') . ' - ' . $endLocal->format('g:i A') . " ({$tz})",
            "Duration: {$durationMinutes} minutes",
        ]);

        $event = new GoogleEvent();
        $event->setSummary($title);
        $event->setDescription(implode("\n", $descriptionLines));

        $startDt = new GoogleEventDateTime();
        $startDt->setDateTime($startLocal->toIso8601String());
        $startDt->setTimeZone($tz);
        $event->setStart($startDt);

        $endDt = new GoogleEventDateTime();
        $endDt->setDateTime($endLocal->toIso8601String());
        $endDt->setTimeZone($tz);
        $event->setEnd($endDt);

        $extProps = new GoogleEventExtendedProperties();
        $extProps->setPrivate([
            'booking_id' => (string) $booking->id,
            'booking_reference' => $booking->booking_reference,
        ]);
        $event->setExtendedProperties($extProps);

        return $event;
    }

    private function deleteRemoteEvent(Instructor $instructor, string $calendarId, string $eventId): void
    {
        $client = $this->oauth->getAuthorizedClient($instructor);
        $service = new GoogleServiceCalendar($client);

        try {
            $service->events->delete($calendarId, $eventId);
        } catch (GoogleServiceException $e) {
            if (!in_array((int) $e->getCode(), [404, 410], true)) {
                throw $e;
            }
        }
    }

    private function markBookingSynced(Booking $booking, string $calendarId, string $eventId): void
    {
        $booking->update([
            'google_calendar_id' => $calendarId,
            'google_event_id' => $eventId,
            'google_sync_status' => 'synced',
            'google_synced_at' => now(),
            'google_sync_error' => null,
        ]);

        $booking->instructor?->update([
            'google_last_synced_at' => now(),
            'google_sync_error' => null,
        ]);
    }

    private function recordBookingSyncFailure(Booking $booking, Instructor $instructor, \Throwable $e): void
    {
        $safeMsg = mb_substr($e->getMessage(), 0, 250);
        Log::warning("Google Calendar sync failed for booking {$booking->booking_reference}: {$safeMsg}");

        $booking->update([
            'google_sync_status' => 'failed',
            'google_sync_error' => $safeMsg,
            'google_sync_attempts' => ((int) $booking->google_sync_attempts) + 1,
        ]);

        if ($e instanceof GoogleServiceException) {
            $this->handleGoogleApiException($instructor, $e, $safeMsg);
        } else {
            $instructor->update(['google_sync_error' => $safeMsg]);
        }

        AuditLog::create([
            'user_id' => $booking->customer_id,
            'action' => 'google_calendar_sync_failed',
            'entity_type' => 'Booking',
            'entity_id' => (string) $booking->id,
            'new_values' => ['error' => $safeMsg],
        ]);
    }

    private function handleGoogleApiException(Instructor $instructor, GoogleServiceException $e, string $fallbackMessage): void
    {
        $code = (int) $e->getCode();
        $msgLower = strtolower($e->getMessage());

        if (
            $code === 401
            || ($code === 403 && (str_contains($msgLower, 'insufficient') || str_contains($msgLower, 'invalid_grant')))
        ) {
            $this->oauth->markReconnectRequired($instructor, 'Google Calendar credentials expired or revoked. Please reconnect.');
            return;
        }

        // Rate limits & transient 5xx preserve 'connected' state while recording diagnostics
        $isTransient = in_array($code, [429, 500, 502, 503, 504], true)
            || str_contains($msgLower, 'ratelimit');

        $instructor->update([
            'google_connection_status' => $isTransient ? ($instructor->google_connection_status ?: 'connected') : 'error',
            'google_sync_error' => mb_substr($fallbackMessage, 0, 500),
        ]);
    }
}
