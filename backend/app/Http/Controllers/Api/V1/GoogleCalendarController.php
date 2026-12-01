<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\Instructor;
use App\Services\GoogleCalendarService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Str;

class GoogleCalendarController extends Controller
{
    public function status(Request $request, GoogleCalendarService $calendar): JsonResponse
    {
        $instructor = $this->instructor($request);

        return response()->json([
            'configured' => $calendar->configured(),
            'connected' => filled($instructor->google_calendar_refresh_token),
        ]);
    }

    public function connect(Request $request, GoogleCalendarService $calendar): JsonResponse
    {
        $instructor = $this->instructor($request);
        abort_unless($calendar->configured(), 503, 'Google Calendar has not been configured.');

        $state = Str::random(64);
        Cache::put($this->stateKey($instructor, $state), true, now()->addMinutes(10));

        return response()->json(['url' => $calendar->authorizationUrl($state)]);
    }

    public function complete(Request $request, GoogleCalendarService $calendar): JsonResponse
    {
        $instructor = $this->instructor($request);
        $data = $request->validate([
            'state' => 'required|string|size:64|alpha_num:ascii',
            'code' => 'required|string|max:2048',
        ]);

        abort_unless(Cache::pull($this->stateKey($instructor, $data['state'])), 422, 'Calendar connection expired. Please start again.');

        try {
            $instructor->google_calendar_refresh_token = $calendar->exchangeCode($data['code']);
        } catch (\Exception) {
            abort(422, 'Google Calendar authorization failed. Please reconnect.');
        }

        $instructor->save();

        return response()->json(['connected' => true, 'configured' => true]);
    }

    public function disconnect(Request $request): JsonResponse
    {
        $instructor = $this->instructor($request);
        if ($instructor->google_calendar_refresh_token) {
            Cache::forget('google-calendar:access:' . hash('sha256', $instructor->google_calendar_refresh_token));
        }
        $instructor->google_calendar_refresh_token = null;
        $instructor->save();

        return response()->json(['connected' => false]);
    }

    private function instructor(Request $request): Instructor
    {
        $instructor = $request->user()->instructor;
        abort_unless($instructor?->isApproved(), 403, 'An approved instructor or examiner account is required.');

        return $instructor;
    }

    private function stateKey(Instructor $instructor, string $state): string
    {
        return 'google-calendar:state:' . $instructor->id . ':' . hash('sha256', $state);
    }
}
