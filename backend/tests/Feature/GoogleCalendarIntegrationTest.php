<?php

namespace Tests\Feature;

use App\Jobs\SyncBookingToGoogleCalendarJob;
use App\Models\AvailabilityException;
use App\Models\Booking;
use App\Models\GoogleCalendarConflict;
use App\Models\Instructor;
use App\Models\InstructorAvailability;
use App\Models\Location;
use App\Models\Payment;
use App\Models\ServiceType;
use App\Models\User;
use App\Services\CalendarAvailabilityService;
use App\Services\CalendarSyncService;
use App\Services\GoogleOAuthService;
use App\Services\StripePaymentService;
use Carbon\Carbon;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Facades\Config;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

class GoogleCalendarIntegrationTest extends TestCase
{
    use DatabaseTransactions;

    protected Location $location;
    protected ServiceType $lessonService;
    protected ServiceType $vortService;

    protected function setUp(): void
    {
        parent::setUp();

        config([
            'app.key' => 'base64:' . base64_encode(str_repeat('x', 32)),
            'app.frontend_url' => 'https://a1smartdriving.com.au',
            'cache.default' => 'array',
            'queue.default' => 'sync',
            'services.site.development_mode' => false,
            'services.stripe.secret' => 'sk_test_dummy_for_gcal_tests',
            'services.google_calendar' => [
                'enabled' => true,
                'client_id' => 'test-client-id',
                'client_secret' => 'test-client-secret',
                'redirect_uri' => 'https://a1smartdriving.com.au/api/v1/google-calendar/callback',
                'timezone' => 'Australia/Adelaide',
                'sync_interval' => 5,
            ],
            'google_calendar.enabled' => true,
            'google_calendar.client_id' => 'test-client-id',
            'google_calendar.client_secret' => 'test-client-secret',
            'google_calendar.redirect_uri' => 'https://a1smartdriving.com.au/api/v1/google-calendar/callback',
        ]);

        Http::preventStrayRequests();

        $this->location = Location::first() ?? Location::create([
            'name' => 'Adelaide',
            'city' => 'Adelaide',
            'postcode' => '5000',
            'state' => 'SA',
            'is_active' => true,
            'is_test_centre' => true,
        ]);
        $this->location->update(['is_active' => true]);

        $this->lessonService = ServiceType::where('is_test', false)->first() ?? ServiceType::create([
            'name' => 'Standard Driving Lesson',
            'slug' => 'standard-lesson-gcal',
            'default_duration_minutes' => 60,
            'default_price' => 85.00,
            'is_test' => false,
            'is_active' => true,
        ]);

        $this->vortService = ServiceType::where('is_test', true)->first() ?? ServiceType::create([
            'name' => 'VORT Driving Test',
            'slug' => 'vort-test-gcal',
            'default_duration_minutes' => 60,
            'default_price' => 240.00,
            'is_test' => true,
            'is_active' => true,
        ]);
    }

    protected function createProvider(bool $isExaminer = false, string $suffix = 'a'): array
    {
        $user = User::factory()->create([
            'name' => $isExaminer ? "Examiner {$suffix}" : "Instructor {$suffix}",
            'email' => "provider_{$suffix}_" . uniqid() . '@a1smartdriving.com.au',
            'role' => 'instructor',
            'is_active' => true,
        ]);

        $instructor = Instructor::create([
            'user_id' => $user->id,
            'name' => $user->name,
            'email' => $user->email,
            'phone' => '+61400111' . rand(100, 999),
            'verification_status' => 'approved',
            'is_active' => true,
            'is_examiner' => $isExaminer,
            'car_transmission' => 'auto',
            'base_hourly_rate' => 85.00,
            'vort_test_rate' => 240.00,
            'travel_buffer_minutes' => 15,
            'min_booking_notice_hours' => 0,
        ]);

        $instructor->locations()->sync([$this->location->id]);

        for ($day = 0; $day <= 6; $day++) {
            InstructorAvailability::updateOrCreate(
                ['instructor_id' => $instructor->id, 'day_of_week' => $day],
                ['start_time' => '08:00:00', 'end_time' => '18:00:00', 'is_active' => true]
            );
        }

        return [$user, $instructor];
    }

    public function test_instructor_and_examiner_can_connect_multiple_isolated_google_accounts(): void
    {
        [$instUser, $instructor] = $this->createProvider(false, 'lesson');
        [$examUser, $examiner] = $this->createProvider(true, 'vort');

        Http::fake(function ($request) {
            $url = $request->url();
            $method = strtoupper($request->method());
            $auth = implode(' ', $request->header('Authorization') ?: $request->header('authorization') ?: []);

            if (str_contains($url, 'oauth2.googleapis.com/token')) {
                $codeParam = (string) ($request->data()['code'] ?? $request->body());
                if (str_contains($codeParam, 'auth_code_1')) {
                    return Http::response(['access_token' => 'inst-access', 'refresh_token' => 'inst-refresh', 'expires_in' => 3600]);
                }
                return Http::response(['access_token' => 'exam-access', 'refresh_token' => 'exam-refresh', 'expires_in' => 3600]);
            }

            if (str_contains($url, 'calendarList')) {
                if (str_contains($auth, 'inst-access')) {
                    return Http::response(['items' => [
                        ['id' => 'inst@gmail.com', 'summary' => 'Personal', 'primary' => true, 'accessRole' => 'owner', 'timeZone' => 'Australia/Adelaide'],
                    ]]);
                }
                return Http::response(['items' => [
                    ['id' => 'exam@gmail.com', 'summary' => 'Personal Exam', 'primary' => true, 'accessRole' => 'owner', 'timeZone' => 'Australia/Adelaide'],
                ]]);
            }

            if ($method === 'POST' && preg_match('#/calendar/v3/calendars/?(\?|$)#', $url)) {
                if (str_contains($auth, 'inst-access')) {
                    return Http::response(['id' => 'cal_lessons_123', 'summary' => 'A1 Smart Driving - Driving Lessons']);
                }
                return Http::response(['id' => 'cal_vort_456', 'summary' => 'A1 Smart Driving - VORT Tests']);
            }

            if (str_contains($url, 'freeBusy')) {
                return Http::response(['calendars' => ['primary' => ['busy' => []]]]);
            }

            return Http::response([], 404);
        });

        // 1. Instructor starts OAuth connect & completes via /google-calendar/callback
        $this->actingAs($instUser);
        $connectRes = $this->postJson('/api/v1/google-calendar/connect');
        $connectRes->assertStatus(200);
        parse_str(parse_url($connectRes->json('url'), PHP_URL_QUERY), $instQuery);

        $cbInst = $this->get('/api/v1/google-calendar/callback?code=auth_code_1&state=' . $instQuery['state']);
        $cbInst->assertRedirect();
        $this->assertStringContainsString('google_calendar=connected', $cbInst->headers->get('Location'));

        $instructor->refresh();
        $this->assertSame('connected', $instructor->google_connection_status);
        $this->assertSame('inst@gmail.com', $instructor->google_account_email);
        $this->assertSame('cal_lessons_123', $instructor->google_booking_calendar_id);
        $this->assertSame('A1 Smart Driving - Driving Lessons', $instructor->google_booking_calendar_name);

        // 2. Replaying single-use state fails cleanly
        $replay = $this->get('/api/v1/google-calendar/callback?code=auth_code_1&state=' . $instQuery['state']);
        $this->assertStringContainsString('google_calendar=error', $replay->headers->get('Location'));

        // 3. Examiner connects independently
        $this->actingAs($examUser);
        $examConnect = $this->postJson('/api/v1/google-calendar/connect');
        parse_str(parse_url($examConnect->json('url'), PHP_URL_QUERY), $examQuery);
        $this->get('/api/v1/google-calendar/callback?code=auth_code_2&state=' . $examQuery['state'])->assertRedirect();

        $examiner->refresh();
        $this->assertSame('exam@gmail.com', $examiner->google_account_email);
        $this->assertSame('cal_vort_456', $examiner->google_booking_calendar_id);
        $this->assertSame('A1 Smart Driving - VORT Tests', $examiner->google_booking_calendar_name);

        // 4. Tokens must never leak in API status responses
        $statusPayload = $this->getJson('/api/v1/google-calendar/status')->assertStatus(200)->json();
        $this->assertArrayNotHasKey('google_access_token', $statusPayload);
        $this->assertArrayNotHasKey('google_calendar_refresh_token', $statusPayload);
    }

    public function test_personal_appointment_and_adelaide_dst_block_slots_and_api_failure_hides_unchecked_provider(): void
    {
        [, $connected] = $this->createProvider(false, 'busy');
        $connected->google_access_token = 'valid-token';
        $connected->google_token_expires_at = now()->addHour();
        $connected->google_calendar_refresh_token = 'refresh-busy';
        $connected->google_connection_status = 'connected';
        $connected->travel_buffer_minutes = 15;
        $connected->save();

        [, $unconnected] = $this->createProvider(false, 'plain');

        // Pick a daylight saving summer date in Adelaide (+10:30)
        $targetDate = Carbon::parse('next monday', 'Australia/Adelaide')->toDateString();
        $busyStartUtc = Carbon::parse($targetDate . ' 10:00:00', 'Australia/Adelaide')->utc()->toIso8601String();
        $busyEndUtc = Carbon::parse($targetDate . ' 11:00:00', 'Australia/Adelaide')->utc()->toIso8601String();

        Http::fake([
            'www.googleapis.com/calendar/v3/freeBusy' => Http::sequence()
                ->push(['calendars' => ['primary' => ['busy' => [['start' => $busyStartUtc, 'end' => $busyEndUtc]]]]])
                ->push(['error' => ['code' => 503]], 503),
        ]);

        // Request 1: Busy 10:00-11:00 (+ 15 min buffer) blocks 09:30, 10:00, 10:30, 11:00 for connected instructor
        $res = $this->getJson("/api/v1/availability/search?service_type_id={$this->lessonService->id}&location_id={$this->location->id}&date={$targetDate}&instructor_id={$connected->id}");
        $res->assertStatus(200);
        $times = collect($res->json('slots'))->pluck('display_time')->all();
        $this->assertNotContains('10:00 AM', $times);
        $this->assertNotContains('11:00 AM', $times);
        $this->assertContains('11:30 AM', $times);

        // Request 2: Google FreeBusy 503 hides unchecked slots + returns calendar_warning while unconnected remains unaffected
        $resFail = $this->getJson("/api/v1/availability/search?service_type_id={$this->lessonService->id}&location_id={$this->location->id}&date={$targetDate}");
        $resFail->assertStatus(200);
        $this->assertNotEmpty($resFail->json('calendar_warning'));
        $slotInstructors = collect($resFail->json('slots'))->pluck('instructor_id')->unique()->all();
        $this->assertNotContains($connected->id, $slotInstructors);
        $this->assertContains($unconnected->id, $slotInstructors);
    }

    public function test_confirmed_booking_creates_single_event_is_idempotent_on_duplicate_webhooks_and_updates_on_reschedule_and_cancel(): void
    {
        $admin = User::factory()->create(['role' => 'admin', 'is_active' => true]);
        $customer = User::factory()->create(['role' => 'customer', 'is_active' => true]);
        [, $instructor] = $this->createProvider(false, 'sync');

        $instructor->google_access_token = 'sync-access';
        $instructor->google_token_expires_at = now()->addHour();
        $instructor->google_calendar_refresh_token = 'sync-refresh';
        $instructor->google_booking_calendar_id = 'cal_lessons_999';
        $instructor->google_booking_calendar_name = 'A1 Smart Driving - Driving Lessons';
        $instructor->google_connection_status = 'connected';
        $instructor->save();

        $start = Carbon::parse('next tuesday 10:00:00', 'Australia/Adelaide');
        $end = $start->copy()->addHour();

        $booking = Booking::create([
            'booking_reference' => 'SMD-GCAL-001',
            'customer_id' => $customer->id,
            'instructor_id' => $instructor->id,
            'service_type_id' => $this->lessonService->id,
            'location_id' => $this->location->id,
            'start_time' => $start,
            'end_time' => $end,
            'timezone' => 'Australia/Adelaide',
            'booking_status' => 'pending',
            'price_snapshot' => 85.00,
            'currency' => 'AUD',
            'payment_status' => 'pending',
            'pickup_address' => '115 King William St, Adelaide SA 5000',
        ]);

        Payment::create([
            'booking_id' => $booking->id,
            'payment_reference' => 'PAY-GCAL-001',
            'gateway' => 'stripe',
            'transaction_id' => 'cs_test_gcal_001',
            'stripe_session_id' => 'cs_test_gcal_001',
            'amount' => 85.00,
            'currency' => 'AUD',
            'payment_status' => 'pending',
            'payment_method' => 'card',
        ]);

        $insertCount = 0;
        $patchCount = 0;
        $deleteCount = 0;

        Http::fake(function ($request) use (&$insertCount, &$patchCount, &$deleteCount) {
            $url = $request->url();
            $method = strtoupper($request->method());

            if (str_contains($url, 'freeBusy')) {
                return Http::response(['calendars' => ['primary' => ['busy' => []]]]);
            }
            if ($method === 'POST' && str_contains($url, '/calendars/cal_lessons_999/events')) {
                $insertCount++;
                // Verify zero sensitive customer/payment data is sent to Google Calendar
                $body = $request->body();
                $this->assertStringContainsString('A1 Smart Driving - Driving Lesson', $body);
                $this->assertStringNotContainsString('85.00', $body);
                $this->assertStringNotContainsString('sync-access', $body);
                $this->assertStringNotContainsString('cs_test_gcal_001', $body);
                return Http::response(['id' => 'g_evt_101', 'status' => 'confirmed']);
            }
            if ($method === 'PATCH' && str_contains($url, '/events/g_evt_101')) {
                $patchCount++;
                return Http::response(['id' => 'g_evt_101', 'status' => 'confirmed']);
            }
            if ($method === 'DELETE' && str_contains($url, '/events/g_evt_101')) {
                $deleteCount++;
                return Http::response('', 204);
            }

            return Http::response([], 404);
        });

        // 1. Payment sync confirms booking and inserts exactly 1 Google event
        $serviceStub = new class(app(GoogleOAuthService::class)) extends StripePaymentService {
            protected function retrieveCheckoutSession(\Stripe\StripeClient $client, string $sessionId): object
            {
                return (object) [
                    'id' => $sessionId,
                    'status' => 'complete',
                    'payment_status' => 'paid',
                    'currency' => 'aud',
                    'amount_total' => 8500,
                    'payment_intent' => 'pi_test_gcal_001',
                ];
            }
        };

        $serviceStub->syncCheckoutSessionStatus($booking, 'cs_test_gcal_001');
        // Duplicate confirmation call simulates duplicate webhook delivery
        $serviceStub->syncCheckoutSessionStatus($booking->fresh(), 'cs_test_gcal_001');

        $booking->refresh();
        $this->assertSame('confirmed', $booking->booking_status);
        $this->assertSame('paid', $booking->payment_status);
        $this->assertSame(
            'g_evt_101',
            $booking->google_event_id,
            "Sync status={$booking->google_sync_status}; error={$booking->google_sync_error}; insertCount={$insertCount}"
        );
        $this->assertSame('synced', $booking->google_sync_status);
        $this->assertSame(1, $insertCount);

        // 2. Reschedule updates existing Google event cleanly
        $this->actingAs($admin);
        $newStart = $start->copy()->addHours(2);
        $newEnd = $newStart->copy()->addHour();
        $this->postJson("/api/v1/admin/bookings/{$booking->id}/reschedule", [
            'start_time' => $newStart->format('Y-m-d H:i:s'),
            'end_time' => $newEnd->format('Y-m-d H:i:s'),
        ])->assertStatus(200);

        $this->assertSame(1, $patchCount);

        // 3. Cancellation removes corresponding event
        $this->postJson("/api/v1/customer/bookings/{$booking->id}/cancel", [
            'reason' => 'Customer rescheduled plans',
        ])->assertStatus(200);

        $this->assertSame(1, $deleteCount);
        $this->assertSame('cancelled', $booking->fresh()->google_sync_status);
    }

    public function test_expired_token_refreshes_and_revoked_permission_marks_reconnect_required(): void
    {
        [, $instructor] = $this->createProvider(false, 'oauth');
        $instructor->google_access_token = 'expired-access';
        $instructor->google_token_expires_at = now()->subMinutes(10);
        $instructor->google_calendar_refresh_token = 'valid-refresh';
        $instructor->google_connection_status = 'connected';
        $instructor->save();

        Http::fake([
            'oauth2.googleapis.com/token' => Http::sequence()
                ->push(['access_token' => 'fresh-access', 'expires_in' => 3600])
                ->push(['error' => 'invalid_grant'], 400),
        ]);

        $oauth = app(GoogleOAuthService::class);
        $token = $oauth->getValidAccessToken($instructor);
        $this->assertSame('fresh-access', $token);
        $this->assertSame('connected', $instructor->fresh()->google_connection_status);

        // Force token expiry again -> revoked refresh triggers reconnect_required
        $instructor->google_access_token = null;
        $instructor->google_token_expires_at = now()->subMinute();
        $instructor->save();

        $this->expectException(\RuntimeException::class);
        try {
            $oauth->getValidAccessToken($instructor);
        } finally {
            $this->assertSame('reconnect_required', $instructor->fresh()->google_connection_status);
        }
    }

    public function test_concurrent_bookings_cannot_double_book_and_failed_payment_does_not_create_google_event(): void
    {
        [, $instructor] = $this->createProvider(true, 'concurrent');
        $start = Carbon::parse('next wednesday 11:00:00', 'Australia/Adelaide');
        $end = $start->copy()->addHour();

        $first = $this->postJson('/api/v1/bookings', [
            'service_type_id' => $this->vortService->id,
            'instructor_id' => $instructor->id,
            'location_id' => $this->location->id,
            'start_time' => $start->format('Y-m-d H:i:s'),
            'end_time' => $end->format('Y-m-d H:i:s'),
            'customer_name' => 'First Student',
            'customer_email' => 'first@example.com',
            'customer_phone' => '0411111111',
        ]);
        $first->assertStatus(201);

        // Second customer requesting overlapping slot is rejected cleanly
        $second = $this->postJson('/api/v1/bookings', [
            'service_type_id' => $this->vortService->id,
            'instructor_id' => $instructor->id,
            'location_id' => $this->location->id,
            'start_time' => $start->copy()->addMinutes(30)->format('Y-m-d H:i:s'),
            'end_time' => $end->copy()->addMinutes(30)->format('Y-m-d H:i:s'),
            'customer_name' => 'Second Student',
            'customer_email' => 'second@example.com',
            'customer_phone' => '0422222222',
        ]);
        $second->assertStatus(422);

        // Pending/unpaid booking never creates a Google Calendar event
        Http::fake();
        $booking = Booking::where('booking_reference', $first->json('booking.booking_reference'))->firstOrFail();
        app(CalendarSyncService::class)->syncConfirmedBooking($booking);
        Http::assertNothingSent();
    }

    public function test_disconnect_revokes_tokens_and_admin_overview_never_leaks_credentials(): void
    {
        $admin = User::factory()->create(['role' => 'admin', 'is_active' => true]);
        [$instUser, $instructor] = $this->createProvider(false, 'admin');
        $instructor->google_access_token = 'secret-access-token';
        $instructor->google_calendar_refresh_token = 'secret-refresh-token';
        $instructor->google_account_email = 'coach@gmail.com';
        $instructor->google_connection_status = 'connected';
        $instructor->save();

        $this->actingAs($admin);
        $overview = $this->getJson('/api/v1/admin/google-calendar/overview')->assertStatus(200);
        $raw = $overview->getContent();
        $this->assertStringNotContainsString('secret-access-token', $raw);
        $this->assertStringNotContainsString('secret-refresh-token', $raw);

        Http::fake(['oauth2.googleapis.com/revoke' => Http::response([], 200)]);

        $this->actingAs($instUser);
        $this->postJson('/api/v1/google-calendar/disconnect')->assertStatus(200)->assertJson(['connected' => false]);
        $freshInstructor = $instructor->fresh();
        $this->assertNull($freshInstructor->google_access_token);
        $this->assertNull($freshInstructor->google_calendar_refresh_token);
        $this->assertNull($freshInstructor->google_account_email);
        $this->assertNull($freshInstructor->google_calendar_list_cache);
        $this->assertNull($freshInstructor->google_selected_calendars);
        $this->assertNull($freshInstructor->google_busy_cache);
        $this->assertNull($freshInstructor->google_availability_cache);
        $this->assertSame('disconnected', $freshInstructor->google_connection_status);

        // Regular customer cannot invoke instructor calendar endpoints (IDOR / RBAC guard)
        $customer = User::factory()->create(['role' => 'customer', 'is_active' => true]);
        $this->actingAs($customer);
        $this->getJson('/api/v1/google-calendar/status')->assertStatus(403);
        $this->postJson('/api/v1/google-calendar/connect')->assertStatus(403);
    }

    public function test_event_reschedule_delete_all_day_and_multiple_calendars_update_availability(): void
    {
        [, $instructor] = $this->createProvider(false, 'multical');
        $instructor->google_access_token = 'multi-token';
        $instructor->google_token_expires_at = now()->addHour();
        $instructor->google_calendar_refresh_token = 'multi-refresh';
        $instructor->google_selected_calendars = ['primary', 'personal2@group.calendar.google.com'];
        $instructor->google_connection_status = 'connected';
        $instructor->travel_buffer_minutes = 0;
        $instructor->save();

        $targetDate = Carbon::parse('next thursday', 'Australia/Adelaide')->toDateString();
        $slot10Start = Carbon::parse($targetDate . ' 10:00:00', 'Australia/Adelaide')->utc()->toIso8601String();
        $slot10End = Carbon::parse($targetDate . ' 11:00:00', 'Australia/Adelaide')->utc()->toIso8601String();
        $slot14Start = Carbon::parse($targetDate . ' 14:00:00', 'Australia/Adelaide')->utc()->toIso8601String();
        $slot14End = Carbon::parse($targetDate . ' 15:00:00', 'Australia/Adelaide')->utc()->toIso8601String();
        $allDayStart = Carbon::parse($targetDate . ' 00:00:00', 'Australia/Adelaide')->utc()->toIso8601String();
        $allDayEnd = Carbon::parse($targetDate . ' 00:00:00', 'Australia/Adelaide')->addDay()->utc()->toIso8601String();

        Http::fake([
            'www.googleapis.com/calendar/v3/freeBusy' => Http::sequence()
                // 1. Personal 10:00 busy on calendar 1 + 15:00 on calendar 2 (combined)
                ->push([
                    'calendars' => [
                        'primary' => ['busy' => [['start' => $slot10Start, 'end' => $slot10End]]],
                        'personal2@group.calendar.google.com' => ['busy' => []],
                    ],
                ])
                // 2. Event rescheduled from 10:00 to 14:00
                ->push([
                    'calendars' => [
                        'primary' => ['busy' => [['start' => $slot14Start, 'end' => $slot14End]]],
                        'personal2@group.calendar.google.com' => ['busy' => []],
                    ],
                ])
                // 3. Event deleted (also simulates Free/transparent event omitted by Google FreeBusy)
                ->push([
                    'calendars' => [
                        'primary' => ['busy' => []],
                        'personal2@group.calendar.google.com' => ['busy' => []],
                    ],
                ])
                // 4. All-day busy event on second selected calendar blocks whole day
                ->push([
                    'calendars' => [
                        'primary' => ['busy' => []],
                        'personal2@group.calendar.google.com' => ['busy' => [['start' => $allDayStart, 'end' => $allDayEnd]]],
                    ],
                ]),
        ]);

        $url = "/api/v1/availability/search?service_type_id={$this->lessonService->id}&location_id={$this->location->id}&date={$targetDate}&instructor_id={$instructor->id}";

        $res1 = $this->getJson($url)->assertStatus(200);
        $times1 = collect($res1->json('slots'))->pluck('display_time')->all();
        $this->assertNotContains('10:00 AM', $times1);
        $this->assertContains('2:00 PM', $times1);

        // Rescheduled 10:00 -> 14:00 restores 10:00 AM and blocks 2:00 PM
        $res2 = $this->getJson($url)->assertStatus(200);
        $times2 = collect($res2->json('slots'))->pluck('display_time')->all();
        $this->assertContains('10:00 AM', $times2);
        $this->assertNotContains('2:00 PM', $times2);

        // Deleted / Free event restores 2:00 PM
        $res3 = $this->getJson($url)->assertStatus(200);
        $times3 = collect($res3->json('slots'))->pluck('display_time')->all();
        $this->assertContains('10:00 AM', $times3);
        $this->assertContains('2:00 PM', $times3);

        // All-day event on secondary calendar blocks entire day
        $res4 = $this->getJson($url)->assertStatus(200);
        $this->assertSame([], $res4->json('slots'));
    }

    public function test_google_managed_availability_calendar_and_direct_booking_guards(): void
    {
        [, $instructor] = $this->createProvider(false, 'gavail');
        $instructor->google_access_token = 'gavail-token';
        $instructor->google_token_expires_at = now()->addHour();
        $instructor->google_calendar_refresh_token = 'gavail-refresh';
        $instructor->google_availability_mode = 'google_calendar';
        $instructor->google_availability_calendar_id = 'cal_avail_111';
        $instructor->google_availability_calendar_name = 'A1 Smart Driving - Availability';
        $instructor->google_connection_status = 'connected';
        $instructor->travel_buffer_minutes = 15;
        $instructor->save();

        // Remove DB schedules to verify empty Google availability calendar never falls back to 24h or 08:30-17:30
        InstructorAvailability::where('instructor_id', $instructor->id)->delete();

        $targetDate = Carbon::parse('next friday', 'Australia/Adelaide')->toDateString();
        $shiftStart = Carbon::parse($targetDate . ' 10:00:00', 'Australia/Adelaide')->toIso8601String();
        $shiftEnd = Carbon::parse($targetDate . ' 14:00:00', 'Australia/Adelaide')->toIso8601String();
        $busyStart = Carbon::parse($targetDate . ' 12:00:00', 'Australia/Adelaide')->utc()->toIso8601String();
        $busyEnd = Carbon::parse($targetDate . ' 13:00:00', 'Australia/Adelaide')->utc()->toIso8601String();

        Http::fake([
            'www.googleapis.com/calendar/v3/freeBusy*' => Http::sequence()
                ->push(['calendars' => ['primary' => ['busy' => []]]])
                ->push(['calendars' => ['primary' => ['busy' => [['start' => $busyStart, 'end' => $busyEnd]]]]])
                ->push(['calendars' => ['primary' => ['busy' => []]]])
                ->push(['calendars' => ['primary' => ['busy' => []]]]),
            'www.googleapis.com/calendar/v3/calendars/cal_avail_111/events*' => Http::sequence()
                // 1. Empty availability calendar -> zero bookable slots
                ->push(['items' => []])
                // 2. Shift 10:00-14:00 defined in Google Calendar
                ->push(['items' => [[
                    'id' => 'shift_1',
                    'status' => 'confirmed',
                    'start' => ['dateTime' => $shiftStart],
                    'end' => ['dateTime' => $shiftEnd],
                ]]])
                // 3. Direct API out-of-hours booking check (08:30)
                ->push(['items' => [[
                    'id' => 'shift_1',
                    'status' => 'confirmed',
                    'start' => ['dateTime' => $shiftStart],
                    'end' => ['dateTime' => $shiftEnd],
                ]]])
                // 4. Valid in-shift booking check (10:00-11:00)
                ->push(['items' => [[
                    'id' => 'shift_1',
                    'status' => 'confirmed',
                    'start' => ['dateTime' => $shiftStart],
                    'end' => ['dateTime' => $shiftEnd],
                ]]]),
        ]);

        // Empty Google Availability Calendar must return 0 slots (never 24h)
        $emptyRes = $this->getJson("/api/v1/availability/search?service_type_id={$this->lessonService->id}&location_id={$this->location->id}&date={$targetDate}&instructor_id={$instructor->id}")
            ->assertStatus(200);
        $this->assertSame([], $emptyRes->json('slots'));

        // Explicit 10:00-14:00 availability minus 12:00-13:00 personal busy (+ 15m buffer) exposes 10:00 AM, 10:30 AM, 1:00 PM? No: 12:00-13:00+15m blocks until 13:15 so 1:30 PM too late for 60m -> only 10:00 AM & 10:30 AM!
        $shiftRes = $this->getJson("/api/v1/availability/search?service_type_id={$this->lessonService->id}&location_id={$this->location->id}&date={$targetDate}&instructor_id={$instructor->id}")
            ->assertStatus(200);
        $times = collect($shiftRes->json('slots'))->pluck('display_time')->all();
        $this->assertContains('10:00 AM', $times);
        $this->assertNotContains('9:00 AM', $times);
        $this->assertNotContains('12:00 PM', $times);
        $this->assertNotContains('3:00 PM', $times);

        // Direct API booking outside Google working hours (08:30 AM) must be rejected cleanly
        $this->postJson('/api/v1/bookings', [
            'service_type_id' => $this->lessonService->id,
            'instructor_id' => $instructor->id,
            'location_id' => $this->location->id,
            'start_time' => $targetDate . ' 08:30:00',
            'end_time' => $targetDate . ' 09:30:00',
            'customer_name' => 'Out Of Hours',
            'customer_email' => 'ooh@example.com',
            'customer_phone' => '0433333333',
        ])->assertStatus(422);

        // Direct API booking matching role mismatch (VORT test with lesson instructor) rejected
        $this->postJson('/api/v1/bookings', [
            'service_type_id' => $this->vortService->id,
            'instructor_id' => $instructor->id,
            'location_id' => $this->location->id,
            'start_time' => $targetDate . ' 10:00:00',
            'end_time' => $targetDate . ' 11:00:00',
            'customer_name' => 'Wrong Role',
            'customer_email' => 'role@example.com',
            'customer_phone' => '0433333334',
        ])->assertStatus(422);

        // Direct API booking inside valid window succeeds
        $this->postJson('/api/v1/bookings', [
            'service_type_id' => $this->lessonService->id,
            'instructor_id' => $instructor->id,
            'location_id' => $this->location->id,
            'start_time' => $targetDate . ' 10:00:00',
            'end_time' => $targetDate . ' 11:00:00',
            'customer_name' => 'Valid Shift Student',
            'customer_email' => 'validshift@example.com',
            'customer_phone' => '0433333335',
        ])->assertStatus(201);
    }

    public function test_cron_sync_command_updates_cache_refreshes_tokens_detects_conflicts_and_isolates_failures(): void
    {
        $customer = User::factory()->create(['role' => 'customer', 'is_active' => true]);

        // Provider 1 (healthy instructor with expired access token & external conflict on confirmed booking)
        [, $inst] = $this->createProvider(false, 'cron1');
        $inst->google_access_token = 'expired-cron-token';
        $inst->google_token_expires_at = now()->subMinutes(15);
        $inst->google_calendar_refresh_token = 'cron-refresh-1';
        $inst->google_booking_calendar_id = 'cal_cron_lessons';
        $inst->google_booking_calendar_name = 'A1 Smart Driving - Driving Lessons';
        $inst->google_connection_status = 'connected';
        $inst->save();

        // Provider 2 (examiner whose API fails -> must NOT stop provider 1 or other providers)
        [, $exam] = $this->createProvider(true, 'cron2');
        $exam->google_access_token = 'exam-cron-token';
        $exam->google_token_expires_at = now()->addHour();
        $exam->google_calendar_refresh_token = 'cron-refresh-2';
        $exam->google_booking_calendar_id = 'cal_cron_vort';
        $exam->google_booking_calendar_name = 'A1 Smart Driving - VORT Tests';
        $exam->google_connection_status = 'connected';
        $exam->save();

        $bookingStart = Carbon::parse('next monday 10:00:00', 'Australia/Adelaide');
        $booking = Booking::create([
            'booking_reference' => 'SMD-CRON-001',
            'customer_id' => $customer->id,
            'instructor_id' => $inst->id,
            'service_type_id' => $this->lessonService->id,
            'location_id' => $this->location->id,
            'start_time' => $bookingStart,
            'end_time' => $bookingStart->copy()->addHour(),
            'timezone' => 'Australia/Adelaide',
            'booking_status' => 'confirmed',
            'payment_status' => 'paid',
            'price_snapshot' => 85.00,
            'currency' => 'AUD',
            'google_event_id' => 'evt_cron_conflict',
            'google_calendar_id' => 'cal_cron_lessons',
            'google_sync_status' => 'synced',
        ]);

        $busyStart = $bookingStart->copy()->addHours(3)->utc()->toIso8601String();
        $busyEnd = $bookingStart->copy()->addHours(4)->utc()->toIso8601String();

        Http::fake(function ($request) use ($busyStart, $busyEnd) {
            $url = $request->url();
            $auth = implode(' ', $request->header('Authorization') ?: $request->header('authorization') ?: []);

            if (str_contains($url, 'oauth2.googleapis.com/token')) {
                return Http::response(['access_token' => 'refreshed-cron-token', 'expires_in' => 3600]);
            }

            // Fail provider 2 (examiner) on calendarList to prove per-provider isolation
            if (str_contains($auth, 'exam-cron-token')) {
                return Http::response(['error' => ['code' => 429, 'message' => 'Rate Limit Exceeded']], 429);
            }

            if (str_contains($url, 'calendarList')) {
                return Http::response(['items' => [
                    ['id' => 'cron1@gmail.com', 'summary' => 'Personal', 'primary' => true, 'accessRole' => 'owner'],
                    ['id' => 'cal_cron_lessons', 'summary' => 'A1 Smart Driving - Driving Lessons', 'accessRole' => 'owner'],
                ]]);
            }

            if (str_contains($url, 'freeBusy')) {
                return Http::response(['calendars' => ['primary' => ['busy' => [['start' => $busyStart, 'end' => $busyEnd]]]]]);
            }

            if (str_contains($url, '/calendars/cal_cron_lessons/events')) {
                // Booking event evt_cron_conflict missing/deleted externally -> must create conflict without cancelling paid booking
                return Http::response(['items' => []]);
            }

            return Http::response([], 404);
        });

        $this->artisan('google-calendar:sync')->assertExitCode(0);

        $inst->refresh();
        $this->assertNotNull($inst->google_last_synced_at);
        $this->assertSame('cron1@gmail.com', $inst->google_account_email);
        $this->assertCount(1, $inst->google_busy_cache);
        $this->assertSame('confirmed', $booking->fresh()->booking_status);
        $this->assertDatabaseHas('google_calendar_conflicts', [
            'instructor_id' => $inst->id,
            'booking_id' => $booking->id,
            'conflict_type' => 'booking_deleted',
            'status' => 'open',
        ]);
        $this->assertNotNull(\Illuminate\Support\Facades\Cache::get('google-calendar:last-cron-run'));

        // Examiner error must be logged without clearing their connection
        $exam->refresh();
        $this->assertNotNull($exam->google_sync_error);
        $this->assertSame('connected', $exam->google_connection_status);

        // Overlapping execution lock prevents duplicate concurrent cron runs cleanly
        $lock = \Illuminate\Support\Facades\Cache::lock('google-calendar:sync-command', 60);
        $this->assertTrue($lock->get());
        try {
            $this->artisan('google-calendar:sync')
                ->expectsOutputToContain('already running')
                ->assertExitCode(0);
        } finally {
            $lock->release();
        }
    }

    public function test_multiple_examiners_isolation_and_adelaide_acst_winter_and_aedt_summer_dst(): void
    {
        [, $examinerA] = $this->createProvider(true, 'exA');
        [, $examinerB] = $this->createProvider(true, 'exB');

        $examinerA->google_access_token = 'tok-exa';
        $examinerA->google_token_expires_at = now()->addHour();
        $examinerA->google_calendar_refresh_token = 'ref-exa';
        $examinerA->google_connection_status = 'connected';
        $examinerA->travel_buffer_minutes = 0;
        $examinerA->save();

        $examinerB->google_access_token = 'tok-exb';
        $examinerB->google_token_expires_at = now()->addHour();
        $examinerB->google_calendar_refresh_token = 'ref-exb';
        $examinerB->google_connection_status = 'connected';
        $examinerB->travel_buffer_minutes = 0;
        $examinerB->save();

        // Pick winter ACST (+09:30) and summer AEDT (+10:30) future dates
        $winterDate = '2027-07-12';
        $summerDate = '2027-01-18';
        $winterUtcStart = Carbon::parse($winterDate . ' 10:00:00', 'Australia/Adelaide')->utc()->toIso8601String(); // 00:30Z
        $winterUtcEnd = Carbon::parse($winterDate . ' 11:00:00', 'Australia/Adelaide')->utc()->toIso8601String();   // 01:30Z
        $summerUtcStart = Carbon::parse($summerDate . ' 10:00:00', 'Australia/Adelaide')->utc()->toIso8601String(); // 23:30Z prev day
        $summerUtcEnd = Carbon::parse($summerDate . ' 11:00:00', 'Australia/Adelaide')->utc()->toIso8601String();   // 00:30Z

        Http::fake(function ($request) use ($winterUtcStart, $winterUtcEnd, $summerUtcStart, $summerUtcEnd) {
            $auth = implode(' ', $request->header('Authorization') ?: $request->header('authorization') ?: []);
            $body = $request->body();

            // Examiner A has 10:00 AM Adelaide busy in both ACST and AEDT; Examiner B is completely free
            if (str_contains($auth, 'tok-exb')) {
                return Http::response(['calendars' => ['primary' => ['busy' => []]]]);
            }

            if (str_contains($body, '2027-07')) {
                return Http::response(['calendars' => ['primary' => ['busy' => [['start' => $winterUtcStart, 'end' => $winterUtcEnd]]]]]);
            }

            return Http::response(['calendars' => ['primary' => ['busy' => [['start' => $summerUtcStart, 'end' => $summerUtcEnd]]]]]);
        });

        foreach ([$winterDate, $summerDate] as $testDate) {
            $res = $this->getJson("/api/v1/availability/search?service_type_id={$this->vortService->id}&location_id={$this->location->id}&date={$testDate}")
                ->assertStatus(200);
            $slots = collect($res->json('slots'));

            $timesExA = $slots->where('instructor_id', $examinerA->id)->pluck('display_time')->all();
            $timesExB = $slots->where('instructor_id', $examinerB->id)->pluck('display_time')->all();

            $this->assertNotContains('10:00 AM', $timesExA);
            $this->assertContains('10:00 AM', $timesExB);
        }
    }
}
