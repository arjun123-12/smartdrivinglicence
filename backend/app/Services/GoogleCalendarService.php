<?php

namespace App\Services;

use App\Models\Instructor;
use Carbon\CarbonImmutable;
use DateTimeInterface;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;
use RuntimeException;

class GoogleCalendarService
{
    public function configured(): bool
    {
        return filled(config('services.google_calendar.client_id'))
            && filled(config('services.google_calendar.client_secret'))
            && filled(config('services.google_calendar.redirect_uri'));
    }

    public function authorizationUrl(string $state): string
    {
        return 'https://accounts.google.com/o/oauth2/v2/auth?' . http_build_query([
            'client_id' => config('services.google_calendar.client_id'),
            'redirect_uri' => config('services.google_calendar.redirect_uri'),
            'response_type' => 'code',
            'scope' => 'https://www.googleapis.com/auth/calendar.freebusy',
            'access_type' => 'offline',
            'prompt' => 'consent select_account',
            'state' => $state,
        ], '', '&', PHP_QUERY_RFC3986);
    }

    public function exchangeCode(string $code): string
    {
        $data = $this->tokenRequest([
            'grant_type' => 'authorization_code',
            'code' => $code,
            'redirect_uri' => config('services.google_calendar.redirect_uri'),
        ]);

        if (empty($data['refresh_token'])) {
            throw new RuntimeException('Google did not grant offline calendar access. Please reconnect.');
        }

        return $data['refresh_token'];
    }

    public function busyPeriods(Instructor $instructor, DateTimeInterface $start, DateTimeInterface $end): array
    {
        $refreshToken = $instructor->google_calendar_refresh_token;
        if (!$refreshToken) {
            return [];
        }

        $cacheKey = 'google-calendar:access:' . hash('sha256', $refreshToken);
        $token = Cache::remember($cacheKey, now()->addMinutes(5), function () use ($refreshToken) {
            return $this->tokenRequest([
                'grant_type' => 'refresh_token',
                'refresh_token' => $refreshToken,
            ])['access_token'];
        });

        $response = Http::withToken($token)->connectTimeout(2)->timeout(5)
            ->post('https://www.googleapis.com/calendar/v3/freeBusy', [
                'timeMin' => $start->format(DATE_RFC3339),
                'timeMax' => $end->format(DATE_RFC3339),
                'items' => [['id' => 'primary']],
            ]);

        $calendars = $response->json('calendars');
        // Google may key the result by the canonical calendar ID.
        $calendar = is_array($calendars) && count($calendars) === 1 ? reset($calendars) : null;
        if (!$response->successful() || !empty($calendar['errors']) || !is_array($calendar['busy'] ?? null)) {
            Cache::forget($cacheKey);
            throw new RuntimeException('Google Calendar availability could not be verified.');
        }

        return array_map(fn ($period) => [
            CarbonImmutable::parse($period['start']),
            CarbonImmutable::parse($period['end']),
        ], $calendar['busy']);
    }

    public function overlaps(array $periods, DateTimeInterface $start, DateTimeInterface $end): bool
    {
        foreach ($periods as [$busyStart, $busyEnd]) {
            if ($start < $busyEnd && $end > $busyStart) {
                return true;
            }
        }

        return false;
    }

    public function ensureFree(Instructor $instructor, DateTimeInterface $start, DateTimeInterface $end): void
    {
        try {
            $periods = $this->busyPeriods($instructor, $start, $end);
        } catch (\Exception) {
            abort(503, 'Calendar availability could not be verified. Please try again shortly.');
        }

        abort_if($this->overlaps($periods, $start, $end), 422, 'The instructor is busy at this time. Please choose another slot.');
    }

    private function tokenRequest(array $params): array
    {
        if (!$this->configured()) {
            throw new RuntimeException('Google Calendar is not configured.');
        }

        $response = Http::asForm()->connectTimeout(2)->timeout(5)->post('https://oauth2.googleapis.com/token', [
            ...$params,
            'client_id' => config('services.google_calendar.client_id'),
            'client_secret' => config('services.google_calendar.client_secret'),
        ]);

        if (!$response->successful() || !is_string($response->json('access_token'))) {
            throw new RuntimeException('Google Calendar authorization failed. Please reconnect.');
        }

        return $response->json();
    }
}
