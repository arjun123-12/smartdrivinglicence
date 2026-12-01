<?php

namespace Tests\Unit;

use App\Models\Instructor;
use App\Services\GoogleCalendarService;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\Http;
use Symfony\Component\HttpKernel\Exception\HttpException;
use Tests\TestCase;

class GoogleCalendarServiceTest extends TestCase
{
    protected function setUp(): void
    {
        parent::setUp();

        config([
            'app.key' => 'base64:' . base64_encode(str_repeat('x', 32)),
            'cache.default' => 'array',
            'services.google_calendar' => [
                'client_id' => 'test-client',
                'client_secret' => 'test-secret',
                'redirect_uri' => 'http://localhost:5173/instructor/status',
            ],
        ]);
        Http::preventStrayRequests();
    }

    public function test_google_busy_period_blocks_overlap_but_not_adjacent_slots(): void
    {
        Http::fake([
            'oauth2.googleapis.com/token' => Http::response(['access_token' => 'test-token']),
            'www.googleapis.com/calendar/v3/freeBusy' => Http::response([
                'calendars' => ['provider@example.com' => ['busy' => [[
                    'start' => '2026-12-03T10:30:00+10:30',
                    'end' => '2026-12-03T11:30:00+10:30',
                ]]]],
            ]),
        ]);

        $instructor = new Instructor();
        $instructor->google_calendar_refresh_token = 'test-refresh';
        $calendar = app(GoogleCalendarService::class);
        $day = CarbonImmutable::parse('2026-12-03', 'Australia/Adelaide');
        $periods = $calendar->busyPeriods($instructor, $day, $day->addDay());

        self::assertTrue($calendar->overlaps($periods, $day->setTime(10, 0), $day->setTime(11, 0)));
        self::assertFalse($calendar->overlaps($periods, $day->setTime(11, 30), $day->setTime(12, 30)));
        self::assertArrayNotHasKey('google_calendar_refresh_token', $instructor->toArray());
    }

    public function test_checkout_recheck_rejects_busy_slot_and_accepts_adjacent_slot(): void
    {
        Http::fake([
            'oauth2.googleapis.com/token' => Http::response(['access_token' => 'test-token']),
            'www.googleapis.com/calendar/v3/freeBusy' => Http::sequence()
                ->push(['calendars' => ['primary' => ['busy' => []]]])
                ->push(['calendars' => ['primary' => ['busy' => [[
                    'start' => '2026-12-03T10:30:00+10:30',
                    'end' => '2026-12-03T11:30:00+10:30',
                ]]]]]),
        ]);

        $instructor = new Instructor();
        $instructor->google_calendar_refresh_token = 'test-refresh';
        $calendar = app(GoogleCalendarService::class);
        $day = CarbonImmutable::parse('2026-12-03', 'Australia/Adelaide');

        $calendar->ensureFree($instructor, $day->setTime(11, 30), $day->setTime(12, 30));

        try {
            $calendar->ensureFree($instructor, $day->setTime(10, 0), $day->setTime(11, 0));
            self::fail('Checkout accepted a busy slot.');
        } catch (HttpException $exception) {
            self::assertSame(422, $exception->getStatusCode());
        }

        Http::assertSentCount(3);
    }

    public function test_checkout_recheck_blocks_when_connected_calendar_cannot_be_read(): void
    {
        Http::fake([
            'oauth2.googleapis.com/token' => Http::response(['access_token' => 'test-token']),
            'www.googleapis.com/calendar/v3/freeBusy' => Http::response([
                'calendars' => ['primary' => ['errors' => [['reason' => 'notFound']]]],
            ]),
        ]);

        $instructor = new Instructor();
        $instructor->google_calendar_refresh_token = 'test-refresh';
        $start = CarbonImmutable::parse('2026-12-03 10:00', 'Australia/Adelaide');

        try {
            app(GoogleCalendarService::class)->ensureFree($instructor, $start, $start->addHour());
            self::fail('Checkout accepted an unchecked slot.');
        } catch (HttpException $exception) {
            self::assertSame(503, $exception->getStatusCode());
        }
    }


    public function test_unconnected_instructor_does_not_call_google(): void
    {
        Http::fake();
        $day = CarbonImmutable::parse('2026-12-03', 'Australia/Adelaide');
        $periods = app(GoogleCalendarService::class)->busyPeriods(new Instructor(), $day, $day->addDay());

        self::assertSame([], $periods);
        Http::assertNothingSent();
    }
}
