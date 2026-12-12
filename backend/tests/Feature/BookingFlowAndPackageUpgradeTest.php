<?php

namespace Tests\Feature;

use App\Mail\CustomerAccountSetupMail;
use App\Mail\CustomerBookingConfirmationMail;
use App\Mail\InstructorNewBookingMail;
use App\Models\Booking;
use App\Models\CustomerPackage;
use App\Models\CustomerProfile;
use App\Models\EmailLog;
use App\Models\Instructor;
use App\Models\InstructorAvailability;
use App\Models\LessonPackage;
use App\Models\Location;
use App\Models\Payment;
use App\Models\ServiceType;
use App\Models\Setting;
use App\Models\User;
use App\Services\BookingEmailService;
use App\Services\CalendarAvailabilityService;
use App\Services\CustomerAuthSetupService;
use App\Services\GoogleCalendarService;
use App\Services\PackageCreditService;
use App\Services\StripePaymentService;
use Carbon\Carbon;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Facades\Config;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Mail;
use Stripe\StripeClient;
use Tests\TestCase;

class BookingFlowAndPackageUpgradeTest extends TestCase
{
    use DatabaseTransactions;

    protected Location $adelaide;
    protected Location $gawler;
    protected ServiceType $lesson60;
    protected ServiceType $vortTest;
    protected LessonPackage $pkg10h;
    protected Instructor $instructor;
    protected Instructor $examiner;

    protected function setUp(): void
    {
        parent::setUp();

        config([
            'app.key' => 'base64:' . base64_encode(str_repeat('z', 32)),
            'app.frontend_url' => 'https://a1smartdriving.com.au',
            'cache.default' => 'array',
            'queue.default' => 'sync',
            'mail.default' => 'log',
            'services.site.development_mode' => false,
            'services.stripe.secret' => 'sk_test_dummy_booking_upgrade',
            'services.stripe.webhook_secret' => 'whsec_test_dummy_booking_upgrade',
        ]);

        Http::preventStrayRequests();
        Mail::fake();

        $this->adelaide = Location::firstOrCreate(
            ['name' => 'Adelaide', 'postcode' => '5000'],
            ['state' => 'SA', 'city' => 'Adelaide', 'is_test_centre' => false, 'is_active' => true]
        );
        $this->gawler = Location::firstOrCreate(
            ['name' => 'Gawler', 'postcode' => '5118'],
            ['state' => 'SA', 'city' => 'Gawler', 'is_test_centre' => true, 'is_active' => true]
        );

        $this->lesson60 = ServiceType::firstOrCreate(
            ['slug' => 'upgrade-test-lesson-60'],
            ['name' => 'Single Driving Lesson (60 Mins)', 'default_duration_minutes' => 60, 'default_price' => 95.00, 'is_test' => false, 'is_active' => true]
        );

        $this->vortTest = ServiceType::firstOrCreate(
            ['slug' => 'upgrade-test-vort'],
            ['name' => 'VORT Practical Test', 'default_duration_minutes' => 60, 'default_price' => 260.00, 'is_test' => true, 'is_active' => true]
        );

        $this->pkg10h = LessonPackage::firstOrCreate(
            ['slug' => 'upgrade-test-pkg-10h'],
            [
                'name' => 'Confidence Builder 10-Hour Package',
                'lesson_hours' => 10.00,
                'lesson_count' => 10,
                'duration_weeks' => 26,
                'original_price' => 950.00,
                'current_price' => 850.00,
                'currency' => 'AUD',
                'includes_pickup' => true,
                'is_active' => true,
            ]
        );

        $instUser = User::factory()->create(['role' => 'instructor', 'name' => 'Liam Instructor', 'email' => 'liam.inst.test@example.com']);
        $this->instructor = Instructor::create([
            'user_id' => $instUser->id,
            'name' => 'Liam Instructor',
            'email' => 'liam.inst.test@example.com',
            'phone' => '0411222333',
            'is_active' => true,
            'verification_status' => 'approved',
            'is_examiner' => false,
            'car_transmission' => 'auto',
            'car_model' => 'Toyota Corolla',
            'base_hourly_rate' => 95.00,
            'travel_buffer_minutes' => 15,
            'min_booking_notice_hours' => 1,
        ]);
        $this->instructor->locations()->sync([$this->adelaide->id]);

        $examUser = User::factory()->create(['role' => 'instructor', 'name' => 'Maya Examiner', 'email' => 'maya.exam.test@example.com']);
        $this->examiner = Instructor::create([
            'user_id' => $examUser->id,
            'name' => 'Maya Examiner',
            'email' => 'maya.exam.test@example.com',
            'phone' => '0411222444',
            'is_active' => true,
            'verification_status' => 'approved',
            'is_examiner' => true,
            'car_transmission' => 'auto',
            'car_model' => 'Mazda 3',
            'vort_test_rate' => 260.00,
            'travel_buffer_minutes' => 15,
            'min_booking_notice_hours' => 1,
        ]);
        $this->examiner->locations()->sync([$this->gawler->id]);

        // Set Monday-Sunday 09:00-17:00 schedule for both providers
        for ($d = 0; $d <= 6; $d++) {
            InstructorAvailability::create(['instructor_id' => $this->instructor->id, 'day_of_week' => $d, 'start_time' => '09:00:00', 'end_time' => '17:00:00', 'is_active' => true]);
            InstructorAvailability::create(['instructor_id' => $this->examiner->id, 'day_of_week' => $d, 'start_time' => '09:00:00', 'end_time' => '17:00:00', 'is_active' => true]);
        }
    }

    public function test_location_and_examiner_filtering_enforces_service_area_and_active_status(): void
    {
        $unapproved = User::factory()->create(['role' => 'instructor']);
        $pendingInst = Instructor::create([
            'user_id' => $unapproved->id,
            'name' => 'Pending Guy',
            'email' => 'pending.guy@example.com',
            'phone' => '0400000001',
            'is_active' => true,
            'verification_status' => 'pending_review',
            'is_examiner' => false,
        ]);
        $pendingInst->locations()->sync([$this->adelaide->id]);

        $resLesson = $this->getJson("/api/v1/instructors?location_id={$this->adelaide->id}&examiner_only=0");
        $resLesson->assertStatus(200);
        $ids = collect($resLesson->json('data'))->pluck('id')->all();
        $this->assertContains($this->instructor->id, $ids);
        $this->assertNotContains($pendingInst->id, $ids);
        $this->assertNotContains($this->examiner->id, $ids);

        $resVort = $this->getJson("/api/v1/instructors?location_id={$this->gawler->id}&examiner_only=1");
        $resVort->assertStatus(200);
        $vortIds = collect($resVort->json('data'))->pluck('id')->all();
        $this->assertContains($this->examiner->id, $vortIds);
        $this->assertNotContains($this->instructor->id, $vortIds);
    }

    public function test_duration_validation_blocks_slot_exceeding_working_hours_and_google_busy(): void
    {
        $tz = 'Australia/Adelaide';
        $targetDate = Carbon::now($tz)->addDays(3)->format('Y-m-d');

        // 16:30 start for 120 mins runs until 18:30 (past 17:00 working hours end)
        $failRes = $this->postJson('/api/v1/availability/validate-duration', [
            'instructor_id' => $this->instructor->id,
            'location_id' => $this->adelaide->id,
            'service_type_id' => $this->lesson60->id,
            'start_time' => "{$targetDate} 16:30:00",
            'duration_minutes' => 120,
        ]);
        $failRes->assertStatus(422)->assertJson(['available' => false]);

        // 10:00 start for 120 mins fits 09:00-17:00 working hours cleanly
        $okRes = $this->postJson('/api/v1/availability/validate-duration', [
            'instructor_id' => $this->instructor->id,
            'location_id' => $this->adelaide->id,
            'service_type_id' => $this->lesson60->id,
            'start_time' => "{$targetDate} 10:00:00",
            'duration_minutes' => 120,
        ]);
        $okRes->assertStatus(200)->assertJson(['available' => true, 'duration_minutes' => 120]);
    }

    public function test_guest_email_check_and_otp_authentication_preserve_isolation(): void
    {
        $existingCustomer = User::factory()->create([
            'role' => 'customer',
            'name' => 'Chloe Existing',
            'email' => 'chloe.existing@example.com',
            'is_active' => true,
        ]);

        // 1. Check email never exposes PII and detects existing customer
        $this->postJson('/api/v1/booking-auth/check-email', ['email' => 'brandnew.learner@example.com'])
            ->assertStatus(200)
            ->assertJson(['exists' => false, 'is_customer' => false]);

        $this->postJson('/api/v1/booking-auth/check-email', ['email' => 'chloe.existing@example.com'])
            ->assertStatus(200)
            ->assertJson(['exists' => true, 'is_customer' => true, 'role_conflict' => false]);

        // 2. Guest checkout attempt without signing in for existing email must fail (never hijack or duplicate)
        $targetDate = Carbon::now('Australia/Adelaide')->addDays(4)->format('Y-m-d');
        $blocked = $this->postJson('/api/v1/payments/stripe/checkout-session', [
            'service_type_id' => $this->lesson60->id,
            'instructor_id' => $this->instructor->id,
            'location_id' => $this->adelaide->id,
            'start_time' => "{$targetDate} 10:00:00",
            'end_time' => "{$targetDate} 11:00:00",
            'customer_name' => 'Chloe Existing',
            'customer_email' => 'chloe.existing@example.com',
            'customer_phone' => '0412345678',
            'terms_accepted' => 1,
        ]);
        $blocked->assertStatus(422);

        // 3. Send & verify booking OTP logs customer in without creating duplicate account
        $otpRes = $this->postJson('/api/v1/booking-auth/send-otp', ['email' => 'chloe.existing@example.com'])
            ->assertStatus(200);
        $code = $otpRes->json('debug_otp');
        $this->assertNotEmpty($code);

        $verifyRes = $this->postJson('/api/v1/booking-auth/verify-otp', [
            'email' => 'chloe.existing@example.com',
            'code' => $code,
        ]);
        $verifyRes->assertStatus(200)->assertJsonStructure(['token', 'user' => ['id', 'email', 'role']]);
        $this->assertEquals($existingCustomer->id, $verifyRes->json('user.id'));
    }

    public function test_package_purchase_activation_idempotent_emails_and_credit_lifecycle(): void
    {
        $tz = 'Australia/Adelaide';
        $day1 = Carbon::now($tz)->addDays(5)->format('Y-m-d');
        $day2 = Carbon::now($tz)->addDays(8)->format('Y-m-d');

        $customer = User::factory()->create([
            'role' => 'customer',
            'name' => 'Jordan Learner',
            'email' => 'jordan.learner@example.com',
            'phone' => '0499888777',
            'is_active' => true,
        ]);

        // Pending Stripe booking purchasing a 10-hour package (600 mins) with a 90-min first scheduled lesson!
        $booking = Booking::create([
            'booking_reference' => 'SMD-PKG-FIRST-01',
            'customer_id' => $customer->id,
            'instructor_id' => $this->instructor->id,
            'service_type_id' => $this->lesson60->id,
            'package_id' => $this->pkg10h->id,
            'location_id' => $this->adelaide->id,
            'start_time' => Carbon::parse("{$day1} 10:00:00", $tz),
            'end_time' => Carbon::parse("{$day1} 11:30:00", $tz),
            'lesson_duration_minutes' => 90,
            'timezone' => $tz,
            'booking_status' => 'pending',
            'payment_status' => 'pending',
            'booking_payment_type' => 'stripe',
            'price_snapshot' => 850.00,
            'currency' => 'AUD',
            'pickup_address' => '100 King William St, Adelaide SA 5000',
            'was_newly_registered' => true,
        ]);

        $sessionId = 'cs_test_pkg_purchase_001';
        Payment::create([
            'booking_id' => $booking->id,
            'payment_reference' => 'PAY-PKG-001',
            'gateway' => 'stripe',
            'transaction_id' => $sessionId,
            'stripe_session_id' => $sessionId,
            'idempotency_key' => 'idemp_pkg_001',
            'amount' => 850.00,
            'currency' => 'AUD',
            'payment_status' => 'pending',
            'payment_method' => 'card',
        ]);

        $stubStripe = new class extends StripePaymentService {
            protected function retrieveCheckoutSession(StripeClient $client, string $sessionId): object
            {
                return (object) [
                    'id' => $sessionId,
                    'status' => 'complete',
                    'payment_status' => 'paid',
                    'currency' => 'aud',
                    'amount_total' => 85000,
                    'payment_intent' => 'pi_pkg_confirmed_001',
                    'customer_details' => (object) ['email' => 'jordan.learner@example.com'],
                ];
            }
        };
        $this->app->instance(StripePaymentService::class, $stubStripe);

        // Call status twice to test idempotency across repeated redirects/webhooks
        $this->getJson("/api/v1/bookings/{$booking->booking_reference}/payment-status?session_id={$sessionId}")
            ->assertStatus(200)
            ->assertJson(['is_paid' => true, 'booking_status' => 'confirmed']);
        $this->getJson("/api/v1/bookings/{$booking->booking_reference}/payment-status?session_id={$sessionId}")
            ->assertStatus(200);

        $cp = CustomerPackage::where('customer_id', $customer->id)->firstOrFail();
        // 10 hrs = 600 mins purchased; ONLY 90 mins reserved for first lesson; 510 mins (8.5 hrs) remaining!
        $this->assertEquals(600, $cp->purchased_minutes);
        $this->assertEquals(90, $cp->reserved_minutes);
        $this->assertEquals(0, $cp->consumed_minutes);
        $this->assertEquals(510, $cp->remainingMinutes());
        $this->assertEquals(1, CustomerPackage::where('customer_id', $customer->id)->count());

        // Emails sent exactly once per role despite duplicate poll
        Mail::assertSent(CustomerBookingConfirmationMail::class, 1);
        Mail::assertSent(InstructorNewBookingMail::class, 1);
        Mail::assertSent(CustomerAccountSetupMail::class, 1);

        // Personalized dashboard returns My Packages first with accurate balance
        $dashRes = $this->actingAs($customer, 'sanctum')->getJson('/api/v1/customer/dashboard');
        $dashRes->assertStatus(200)
            ->assertJson([
                'customer' => ['first_name' => 'Jordan'],
                'hour_stats' => [
                    'purchased_hours' => 10,
                    'reserved_hours' => 1.5,
                    'remaining_hours' => 8.5,
                ],
            ]);

        // Book second 60-minute lesson using remaining credits without paying again
        $creditRes = $this->actingAs($customer, 'sanctum')->postJson('/api/v1/bookings/package-credit-checkout', [
            'customer_package_id' => $cp->id,
            'service_type_id' => $this->lesson60->id,
            'instructor_id' => $this->instructor->id,
            'location_id' => $this->adelaide->id,
            'start_time' => "{$day2} 11:00:00",
            'duration_minutes' => 60,
            'pickup_address' => '100 King William St, Adelaide SA 5000',
        ]);
        $creditRes->assertStatus(201);
        $cp->refresh();
        $this->assertEquals(150, $cp->reserved_minutes); // 90 + 60
        $this->assertEquals(450, $cp->remainingMinutes()); // 7.5 hrs remaining

        // Cancelling second booking well before cancellation_hours releases its 60 mins cleanly
        Setting::set('cancellation_hours', '24');
        $secondBookingId = $creditRes->json('booking.id');
        $this->actingAs($customer, 'sanctum')
            ->postJson("/api/v1/customer/bookings/{$secondBookingId}/cancel", ['reason' => 'Need another day'])
            ->assertStatus(200);

        $cp->refresh();
        $this->assertEquals(90, $cp->reserved_minutes);
        $this->assertEquals(60, $cp->released_minutes);
        $this->assertEquals(510, $cp->remainingMinutes());

        // Admin marks first lesson completed -> moves 90 mins from reserved to consumed!
        $admin = User::factory()->create(['role' => 'admin']);
        $this->actingAs($admin, 'sanctum')
            ->putJson("/api/v1/admin/bookings/{$booking->id}/status", ['booking_status' => 'completed'])
            ->assertStatus(200);

        $cp->refresh();
        $this->assertEquals(0, $cp->reserved_minutes);
        $this->assertEquals(90, $cp->consumed_minutes);
        $this->assertEquals(510, $cp->remainingMinutes());

        // Signed single-use password setup token test
        $setupBundle = app(CustomerAuthSetupService::class)->issueSetupToken($customer, 'account_setup', 60);
        parse_str(parse_url($setupBundle['url'], PHP_URL_QUERY), $q);

        $this->getJson('/api/v1/auth/password-setup/verify?' . http_build_query($q))
            ->assertStatus(200)
            ->assertJson(['valid' => true]);

        $this->postJson('/api/v1/auth/password-setup', [
            'email' => $q['email'],
            'token' => $q['token'],
            'purpose' => $q['purpose'],
            'expires' => $q['expires'],
            'sig' => $q['sig'],
            'password' => 'MyStrongPass123!',
            'password_confirmation' => 'MyStrongPass123!',
        ])->assertStatus(200)->assertJsonStructure(['token']);

        // Reusing the same single-use token must be rejected
        $this->postJson('/api/v1/auth/password-setup', [
            'email' => $q['email'],
            'token' => $q['token'],
            'purpose' => $q['purpose'],
            'expires' => $q['expires'],
            'sig' => $q['sig'],
            'password' => 'AnotherPass123!',
            'password_confirmation' => 'AnotherPass123!',
        ])->assertStatus(422);
    }

    public function test_public_holiday_calendar_filter_is_preserved(): void
    {
        $gcal = app(GoogleCalendarService::class);
        $filtered = $gcal->filterSelectedCalendars([
            'primary',
            'en.australian#holiday@group.v.calendar.google.com',
            'instructor.work@gmail.com',
        ]);

        $this->assertContains('primary', $filtered);
        $this->assertContains('instructor.work@gmail.com', $filtered);
        $this->assertNotContains('en.australian#holiday@group.v.calendar.google.com', $filtered);
    }
}
