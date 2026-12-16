<?php

namespace App\Services;

use App\Models\Instructor;
use App\Models\Notification;
use Carbon\Carbon;
use Google\Client as GoogleClient;
use GuzzleHttp\Client as GuzzleClient;
use GuzzleHttp\HandlerStack;
use GuzzleHttp\Promise\Create;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Str;
use Psr\Http\Message\RequestInterface;
use RuntimeException;

class GoogleOAuthService
{
    public function configured(): bool
    {
        $servicesConfig = config('services.google_calendar');
        if (is_array($servicesConfig) && array_key_exists('enabled', $servicesConfig)) {
            $enabled = (bool) $servicesConfig['enabled'];
        } elseif (is_array($servicesConfig) && (filled($servicesConfig['client_id'] ?? null) || filled($servicesConfig['client_secret'] ?? null))) {
            // Supports test overrides setting services.google_calendar keys directly without 'enabled'
            $enabled = true;
        } else {
            $enabled = (bool) config('google_calendar.enabled', false);
        }

        return $enabled
            && filled($this->clientId())
            && filled($this->clientSecret())
            && filled($this->redirectUri());
    }

    public function scopes(): array
    {
        return config('google_calendar.scopes', [
            'https://www.googleapis.com/auth/calendar.freebusy',
            'https://www.googleapis.com/auth/calendar.calendarlist.readonly',
            'https://www.googleapis.com/auth/calendar.app.created',
        ]);
    }

    public function buildClient(?string $accessToken = null): GoogleClient
    {
        $client = new GoogleClient();
        $client->setApplicationName('A1 Smart Driving');
        $client->setClientId((string) $this->clientId());
        $client->setClientSecret((string) $this->clientSecret());
        $client->setRedirectUri((string) $this->redirectUri());
        $client->setScopes($this->scopes());
        $client->setAccessType('offline');
        $client->setPrompt('consent select_account');
        $client->setIncludeGrantedScopes(true);

        if ($accessToken) {
            $client->setAccessToken([
                'access_token' => $accessToken,
                'created' => time(),
            ]);
        }

        $handler = HandlerStack::create(function (RequestInterface $request) {
            $headers = [];
            foreach ($request->getHeaders() as $name => $values) {
                $lower = strtolower($name);
                if ($lower === 'host' || $lower === 'content-length') {
                    continue;
                }
                $headers[$name] = implode(', ', $values);
            }

            $body = (string) $request->getBody();
            $pending = Http::withHeaders($headers)->connectTimeout(3)->timeout(8);
            if ($body !== '') {
                $contentType = $request->getHeaderLine('Content-Type') ?: 'application/json';
                $pending = $pending->withBody($body, $contentType);
            }

            $response = $pending->send($request->getMethod(), (string) $request->getUri());

            return Create::promiseFor($response->toPsrResponse());
        });

        $client->setHttpClient(new GuzzleClient([
            'handler' => $handler,
            'http_errors' => false,
        ]));

        return $client;
    }

    public function authorizationUrl(string $state): string
    {
        if (!$this->configured()) {
            throw new RuntimeException('Google Calendar is not configured.');
        }

        $client = $this->buildClient();
        $client->setState($state);

        return $client->createAuthUrl();
    }

    public function createStateToken(Instructor $instructor, string $returnTo = '/instructor/status'): string
    {
        $state = Str::random(64);
        $safeReturn = $this->sanitizeReturnPath($returnTo);

        Cache::put($this->stateCacheKey($state), [
            'instructor_id' => $instructor->id,
            'return_to' => $safeReturn,
            'issued_at' => now()->timestamp,
        ], now()->addMinutes(10));

        // Preserve compatibility with legacy per-instructor state lookups
        Cache::put($this->legacyStateKey($instructor, $state), true, now()->addMinutes(10));

        return $state;
    }

    /**
     * Validate and consume a single-use OAuth state token.
     */
    public function consumeStateToken(string $state, ?Instructor $expectedInstructor = null): array
    {
        $payload = Cache::pull($this->stateCacheKey($state));
        if (is_array($payload) && isset($payload['instructor_id'])) {
            Cache::forget($this->legacyStateKeyById((int) $payload['instructor_id'], $state));
            if ($expectedInstructor !== null && (int) $payload['instructor_id'] !== (int) $expectedInstructor->id) {
                throw new RuntimeException('Calendar connection state does not match your account.');
            }

            return $payload;
        }

        if ($expectedInstructor !== null && Cache::pull($this->legacyStateKey($expectedInstructor, $state))) {
            return [
                'instructor_id' => $expectedInstructor->id,
                'return_to' => '/instructor/status',
            ];
        }

        throw new RuntimeException('Calendar connection expired or invalid. Please start again.');
    }

    public function exchangeCode(string $code): array
    {
        $data = $this->tokenRequest([
            'grant_type' => 'authorization_code',
            'code' => $code,
            'redirect_uri' => $this->redirectUri(),
        ]);

        if (empty($data['refresh_token'])) {
            throw new RuntimeException('Google did not grant offline calendar access. Please reconnect and approve consent.');
        }

        return [
            'access_token' => $data['access_token'],
            'refresh_token' => $data['refresh_token'],
            'expires_at' => Carbon::now()->addSeconds(max(60, (int) ($data['expires_in'] ?? 3500))),
        ];
    }

    public function persistTokens(Instructor $instructor, array $tokens): void
    {
        $instructor->google_access_token = $tokens['access_token'];
        $instructor->google_calendar_refresh_token = $tokens['refresh_token'];
        $instructor->google_token_expires_at = $tokens['expires_at'] ?? Carbon::now()->addHour();
        $instructor->google_connection_status = 'connected';
        $instructor->google_sync_error = null;
        $instructor->save();
    }

    public function getValidAccessToken(Instructor $instructor): string
    {
        if (
            !empty($instructor->google_access_token)
            && $instructor->google_token_expires_at
            && $instructor->google_token_expires_at->gt(Carbon::now()->addMinutes(2))
        ) {
            return $instructor->google_access_token;
        }

        $refreshToken = $instructor->google_calendar_refresh_token;
        if (empty($refreshToken)) {
            throw new RuntimeException('Google Calendar is not connected.');
        }

        $cacheKey = $this->accessCacheKey($refreshToken);

        // When using an unsaved/ephemeral Instructor model in isolated tests, retain cache-backed tokens
        if (!$instructor->exists) {
            return Cache::remember($cacheKey, now()->addMinutes(5), function () use ($refreshToken) {
                return $this->tokenRequest([
                    'grant_type' => 'refresh_token',
                    'refresh_token' => $refreshToken,
                ])['access_token'];
            });
        }

        try {
            $data = $this->tokenRequest([
                'grant_type' => 'refresh_token',
                'refresh_token' => $refreshToken,
            ]);
        } catch (RuntimeException $e) {
            Cache::forget($cacheKey);
            $this->handleRefreshFailure($instructor, $e->getMessage());
            throw $e;
        }

        $instructor->google_access_token = $data['access_token'];
        $instructor->google_token_expires_at = Carbon::now()->addSeconds(max(60, (int) ($data['expires_in'] ?? 3500)));
        if (!empty($data['refresh_token'])) {
            $instructor->google_calendar_refresh_token = $data['refresh_token'];
        }
        $instructor->google_connection_status = 'connected';
        $instructor->google_sync_error = null;
        $instructor->save();

        Cache::put($cacheKey, $data['access_token'], $instructor->google_token_expires_at->subMinute());

        return $data['access_token'];
    }

    public function getAuthorizedClient(Instructor $instructor): GoogleClient
    {
        $accessToken = $this->getValidAccessToken($instructor);

        return $this->buildClient($accessToken);
    }

    public function revokeAndDisconnect(Instructor $instructor): void
    {
        $tokenToRevoke = $instructor->google_calendar_refresh_token ?: $instructor->google_access_token;

        if ($tokenToRevoke) {
            Cache::forget($this->accessCacheKey($tokenToRevoke));
            try {
                Http::asForm()->connectTimeout(2)->timeout(4)->post('https://oauth2.googleapis.com/revoke', [
                    'token' => $tokenToRevoke,
                ]);
            } catch (\Throwable $e) {
                Log::warning('Google token revocation skipped or failed cleanly for instructor #' . $instructor->id);
            }
        }

        $instructor->google_account_email = null;
        $instructor->google_access_token = null;
        $instructor->google_calendar_refresh_token = null;
        $instructor->google_token_expires_at = null;
        $instructor->google_connection_status = 'disconnected';
        $instructor->google_booking_calendar_id = null;
        $instructor->google_booking_calendar_name = null;
        $instructor->google_selected_calendars = null;
        $instructor->google_calendar_list_cache = null;
        $instructor->google_availability_mode = 'weekly_hours';
        $instructor->google_availability_calendar_id = null;
        $instructor->google_availability_calendar_name = null;
        $instructor->google_busy_cache = null;
        $instructor->google_availability_cache = null;
        $instructor->google_last_synced_at = null;
        $instructor->google_sync_error = null;
        $instructor->google_channel_id = null;
        $instructor->google_channel_resource_id = null;
        $instructor->google_channel_expires_at = null;
        $instructor->save();
    }

    public function invalidateAccessCache(Instructor $instructor): void
    {
        if ($instructor->google_calendar_refresh_token) {
            Cache::forget($this->accessCacheKey($instructor->google_calendar_refresh_token));
        }
        if ($instructor->exists) {
            $instructor->google_access_token = null;
            $instructor->google_token_expires_at = null;
            $instructor->save();
        }
    }

    public function markReconnectRequired(Instructor $instructor, string $reason): void
    {
        if (!$instructor->exists) {
            return;
        }

        $previouslyRequired = $instructor->google_connection_status === 'reconnect_required';
        $instructor->google_access_token = null;
        $instructor->google_token_expires_at = null;
        $instructor->google_connection_status = 'reconnect_required';
        $instructor->google_sync_error = mb_substr($reason, 0, 500);
        $instructor->save();

        if (!$previouslyRequired && $instructor->user_id) {
            Notification::create([
                'user_id' => $instructor->user_id,
                'title' => 'Google Calendar Reconnection Required',
                'message' => 'Your Google Calendar authorization expired or was revoked. Open your Calendar & Availability panel to reconnect.',
                'type' => 'calendar_reconnect_required',
            ]);
        }
    }

    private function handleRefreshFailure(Instructor $instructor, string $message): void
    {
        $lower = strtolower($message);
        if (str_contains($lower, 'revoked') || str_contains($lower, 'invalid_grant') || str_contains($lower, 'expired')) {
            $this->markReconnectRequired($instructor, 'Google Calendar access expired or was revoked. Please reconnect your Google account.');
            return;
        }

        if ($instructor->exists) {
            $instructor->google_sync_error = mb_substr($message, 0, 500);
            $instructor->save();
        }
    }

    private function tokenRequest(array $params): array
    {
        if (!$this->configured()) {
            throw new RuntimeException('Google Calendar is not configured.');
        }

        $response = Http::asForm()->connectTimeout(3)->timeout(8)->post('https://oauth2.googleapis.com/token', [
            ...$params,
            'client_id' => $this->clientId(),
            'client_secret' => $this->clientSecret(),
        ]);

        $errorCode = $response->json('error');
        if ($errorCode === 'invalid_grant') {
            throw new RuntimeException('Google Calendar permission was revoked or expired (invalid_grant). Please reconnect.');
        }

        if (!$response->successful() || !is_string($response->json('access_token'))) {
            throw new RuntimeException('Google Calendar authorization failed. Please reconnect.');
        }

        return $response->json();
    }

    private function accessCacheKey(string $refreshToken): string
    {
        return 'google-calendar:access:' . hash('sha256', $refreshToken);
    }

    private function stateCacheKey(string $state): string
    {
        return 'google-calendar:oauth-state:' . hash('sha256', $state);
    }

    private function legacyStateKey(Instructor $instructor, string $state): string
    {
        return $this->legacyStateKeyById((int) $instructor->id, $state);
    }

    private function legacyStateKeyById(int $instructorId, string $state): string
    {
        return 'google-calendar:state:' . $instructorId . ':' . hash('sha256', $state);
    }

    private function sanitizeReturnPath(string $returnTo): string
    {
        $trimmed = trim($returnTo);
        if ($trimmed === '' || !str_starts_with($trimmed, '/') || str_starts_with($trimmed, '//')) {
            return '/instructor/status';
        }

        return $trimmed;
    }

    private function clientId(): ?string
    {
        return config('services.google_calendar.client_id') ?: config('google_calendar.client_id');
    }

    private function clientSecret(): ?string
    {
        return config('services.google_calendar.client_secret') ?: config('google_calendar.client_secret');
    }

    private function redirectUri(): ?string
    {
        return config('services.google_calendar.redirect_uri') ?: config('google_calendar.redirect_uri');
    }
}
