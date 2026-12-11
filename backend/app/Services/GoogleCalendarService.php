<?php

namespace App\Services;

use App\Models\Instructor;
use Carbon\CarbonImmutable;
use DateTimeInterface;
use Illuminate\Support\Facades\Http;
use RuntimeException;

class GoogleCalendarService
{
    public function __construct(
        protected ?GoogleOAuthService $oauth = null
    ) {
        $this->oauth ??= app(GoogleOAuthService::class);
    }

    public function configured(): bool
    {
        return $this->oauth->configured();
    }

    public function authorizationUrl(string $state): string
    {
        return $this->oauth->authorizationUrl($state);
    }

    public function exchangeCode(string $code): string
    {
        return $this->oauth->exchangeCode($code)['refresh_token'];
    }

    public function exchangeCodeWithTokens(string $code): array
    {
        return $this->oauth->exchangeCode($code);
    }

    /**
     * Resolve calendars to check FreeBusy against for an instructor/examiner.
     * Excludes the dedicated Google Availability Calendar so working blocks are never treated as busy conflicts.
     */
    public static function filterSelectedCalendars(array $ids): array
    {
        return array_values(array_unique(array_filter($ids, static fn ($id) =>
            is_string($id) && trim($id) !== '' &&
            !str_contains(strtolower($id), '#holiday@group.v.calendar.google.com')
        )));
    }

    public function calendarIdsForFreeBusy(Instructor $instructor): array
    {
        $selected = is_array($instructor->google_selected_calendars) && count($instructor->google_selected_calendars) > 0
            ? array_values(array_unique(array_filter(array_map('strval', $instructor->google_selected_calendars))))
            : ['primary'];

        if (!empty($instructor->google_booking_calendar_id) && !in_array($instructor->google_booking_calendar_id, $selected, true)) {
            $selected[] = $instructor->google_booking_calendar_id;
        }

        if (!empty($instructor->google_availability_calendar_id)) {
            $selected = array_values(array_filter(
                $selected,
                fn (string $id) => $id !== $instructor->google_availability_calendar_id
            ));
        }

        $selected = self::filterSelectedCalendars($selected);

        return count($selected) > 0 ? $selected : ['primary'];
    }

    /**
     * Query Google Calendar FreeBusy API (UTC RFC3339 intervals) across selected calendars.
     *
     * @return array<int, array{0: CarbonImmutable, 1: CarbonImmutable}>
     */
    public function busyPeriods(Instructor $instructor, DateTimeInterface $start, DateTimeInterface $end): array
    {
        $refreshToken = $instructor->google_calendar_refresh_token;
        if (!$refreshToken) {
            return [];
        }

        if ($instructor->google_connection_status === 'reconnect_required') {
            throw new RuntimeException('Google Calendar needs reconnection.');
        }

        $token = $this->oauth->getValidAccessToken($instructor);
        $calendarIds = $this->calendarIdsForFreeBusy($instructor);

        $response = Http::withToken($token)->connectTimeout(3)->timeout(6)
            ->post('https://www.googleapis.com/calendar/v3/freeBusy', [
                'timeMin' => CarbonImmutable::instance($start)->utc()->format(DATE_RFC3339),
                'timeMax' => CarbonImmutable::instance($end)->utc()->format(DATE_RFC3339),
                'timeZone' => config('google_calendar.timezone', 'Australia/Adelaide'),
                'items' => array_map(fn (string $id) => ['id' => $id], $calendarIds),
            ]);

        $calendars = $response->json('calendars');
        if (!$response->successful() || !is_array($calendars) || count($calendars) === 0) {
            $status = $response->status();
            $errMsg = strtolower((string) ($response->json('error.message') ?? ''));
            $errReason = strtolower((string) ($response->json('error.errors.0.reason') ?? ''));

            if ($status === 401 || ($status === 403 && (str_contains($errReason, 'insufficient') || str_contains($errMsg, 'insufficient')))) {
                $this->oauth->invalidateAccessCache($instructor);
                $this->oauth->markReconnectRequired($instructor, "Google Calendar session unauthorized (HTTP {$status}). Please reconnect.");
            } elseif ($status !== 429 && $status < 500) {
                $this->oauth->invalidateAccessCache($instructor);
            }

            throw new RuntimeException('Google Calendar availability could not be verified.');
        }

        $periods = [];
        foreach ($calendars as $calData) {
            if (!empty($calData['errors']) || !is_array($calData['busy'] ?? null)) {
                $this->oauth->invalidateAccessCache($instructor);
                throw new RuntimeException('Google Calendar availability could not be verified.');
            }

            foreach ($calData['busy'] as $period) {
                if (empty($period['start']) || empty($period['end'])) {
                    continue;
                }
                $periods[] = [
                    CarbonImmutable::parse($period['start']),
                    CarbonImmutable::parse($period['end']),
                ];
            }
        }

        return $periods;
    }

    /**
     * Fetch explicit working-hour availability windows from an instructor's dedicated Google Availability Calendar.
     *
     * @return array<int, array{0: CarbonImmutable, 1: CarbonImmutable}>
     */
    public function availabilityWindows(Instructor $instructor, DateTimeInterface $start, DateTimeInterface $end): array
    {
        if (!$instructor->usesGoogleAvailabilityCalendar()) {
            return [];
        }

        if ($instructor->google_connection_status === 'reconnect_required') {
            throw new RuntimeException('Google Calendar needs reconnection.');
        }

        $tz = config('google_calendar.timezone', 'Australia/Adelaide');
        $token = $this->oauth->getValidAccessToken($instructor);
        $calendarId = rawurlencode((string) $instructor->google_availability_calendar_id);

        $response = Http::withToken($token)->connectTimeout(3)->timeout(6)
            ->get("https://www.googleapis.com/calendar/v3/calendars/{$calendarId}/events", [
                'timeMin' => CarbonImmutable::instance($start)->utc()->format(DATE_RFC3339),
                'timeMax' => CarbonImmutable::instance($end)->utc()->format(DATE_RFC3339),
                'singleEvents' => 'true',
                'orderBy' => 'startTime',
                'timeZone' => $tz,
                'maxResults' => 250,
            ]);

        if (!$response->successful()) {
            $status = $response->status();
            $errReason = strtolower((string) ($response->json('error.errors.0.reason') ?? ''));
            if ($status === 401 || ($status === 403 && str_contains($errReason, 'insufficient'))) {
                $this->oauth->invalidateAccessCache($instructor);
                $this->oauth->markReconnectRequired($instructor, "Google Availability Calendar unauthorized (HTTP {$status}). Please reconnect.");
            } elseif ($status !== 429 && $status < 500) {
                $this->oauth->invalidateAccessCache($instructor);
            }
            throw new RuntimeException('Google Calendar working hours could not be verified.');
        }

        $items = $response->json('items');
        if (!is_array($items)) {
            return [];
        }

        $windows = [];
        foreach ($items as $item) {
            if (($item['status'] ?? '') === 'cancelled') {
                continue;
            }

            $rawStart = $item['start']['dateTime'] ?? null;
            $rawEnd = $item['end']['dateTime'] ?? null;

            if ($rawStart && $rawEnd) {
                $winStart = CarbonImmutable::parse($rawStart)->setTimezone($tz);
                $winEnd = CarbonImmutable::parse($rawEnd)->setTimezone($tz);
            } elseif (!empty($item['start']['date']) && !empty($item['end']['date'])) {
                $winStart = CarbonImmutable::parse($item['start']['date'], $tz)->startOfDay();
                $winEnd = CarbonImmutable::parse($item['end']['date'], $tz)->startOfDay();
            } else {
                continue;
            }

            if ($winEnd->gt($winStart)) {
                $windows[] = [$winStart, $winEnd];
            }
        }

        return $windows;
    }

    public function overlaps(array $periods, DateTimeInterface $start, DateTimeInterface $end, int $bufferMinutes = 0): bool
    {
        $bufferedStart = $bufferMinutes > 0 ? CarbonImmutable::instance($start)->subMinutes($bufferMinutes) : $start;
        $bufferedEnd = $bufferMinutes > 0 ? CarbonImmutable::instance($end)->addMinutes($bufferMinutes) : $end;

        foreach ($periods as [$busyStart, $busyEnd]) {
            if ($bufferedStart < $busyEnd && $bufferedEnd > $busyStart) {
                return true;
            }
        }

        return false;
    }

    public function ensureFree(Instructor $instructor, DateTimeInterface $start, DateTimeInterface $end): void
    {
        $bufferMinutes = max(0, (int) ($instructor->travel_buffer_minutes ?? 15));
        $windowStart = CarbonImmutable::instance($start)->subMinutes($bufferMinutes);
        $windowEnd = CarbonImmutable::instance($end)->addMinutes($bufferMinutes);

        try {
            $periods = $this->busyPeriods($instructor, $windowStart, $windowEnd);
        } catch (\Exception) {
            abort(503, 'Calendar availability could not be verified. Please try again shortly.');
        }

        $effectiveBuffer = $instructor->exists ? $bufferMinutes : 0;
        abort_if(
            $this->overlaps($periods, $start, $end, $effectiveBuffer),
            422,
            'The instructor is busy at this time. Please choose another slot.'
        );
    }
}
