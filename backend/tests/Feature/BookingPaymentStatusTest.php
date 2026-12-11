<?php

namespace Tests\Feature;

use App\Models\Booking;
use App\Models\Instructor;
use App\Models\Payment;
use App\Models\ServiceType;
use App\Models\User;
use App\Services\StripePaymentService;
use Carbon\Carbon;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Facades\Config;
use Stripe\StripeClient;
use Tests\TestCase;

class BookingPaymentStatusTest extends TestCase
{
    use DatabaseTransactions;

    /**
     * Test payment-status API returns verified amount, instructor, and sanitized payment data without leaking secrets.
     */
    public function test_payment_status_returns_verified_amount_and_sanitized_details(): void
    {
        $customer = User::factory()->create(['role' => 'customer']);
        $instructorUser = User::factory()->create(['name' => 'Sarah Connor']);
        $instructor = Instructor::create([
            'user_id' => $instructorUser->id,
            'name' => 'Sarah Connor',
            'email' => 'sarah.connor@test.com',
            'phone' => '+61 400 111 222',
            'is_active' => true,
            'verification_status' => 'verified',
            'base_hourly_rate' => 85.00,
            'vort_test_rate' => 240.00,
        ]);
        $service = ServiceType::first() ?? ServiceType::create([
            'name' => 'Standard Driving Lesson',
            'slug' => 'standard-lesson',
            'default_price' => 85.00,
            'is_test' => false,
        ]);

        $booking = Booking::create([
            'booking_reference' => 'SMD-TEST-VERIFIED-01',
            'customer_id' => $customer->id,
            'instructor_id' => $instructor->id,
            'service_type_id' => $service->id,
            'location_id' => 1,
            'start_time' => Carbon::parse('2026-11-25 09:30:00', 'Australia/Adelaide'),
            'end_time' => Carbon::parse('2026-11-25 10:30:00', 'Australia/Adelaide'),
            'timezone' => 'Australia/Adelaide',
            'booking_status' => 'confirmed',
            'payment_status' => 'paid',
            'price_snapshot' => '240.00',
            'currency' => 'AUD',
            'pickup_address' => '42 King William St, Adelaide',
        ]);

        $sessionId = 'cs_test_mock_verified_session';
        Payment::create([
            'booking_id' => $booking->id,
            'payment_reference' => 'PAY-TEST-001',
            'gateway' => 'stripe',
            'transaction_id' => 'ch_test_mock_charge',
            'stripe_session_id' => $sessionId,
            'idempotency_key' => 'idemp_test_secret_123',
            'amount' => '240.00',
            'currency' => 'AUD',
            'payment_status' => 'succeeded',
            'payment_method' => 'card',
            'gateway_response' => [
                'checkout_url' => 'https://checkout.stripe.com/pay/cs_test_secret_url',
                'raw_secret_data' => 'secret_internal_value',
            ],
            'paid_at' => Carbon::now('Australia/Adelaide'),
        ]);

        // Request with matching session_id
        $response = $this->getJson("/api/v1/bookings/{$booking->booking_reference}/payment-status?session_id={$sessionId}");

        $response->assertStatus(200)
            ->assertJson([
                'status' => 'success',
                'booking_reference' => 'SMD-TEST-VERIFIED-01',
                'booking_status' => 'confirmed',
                'payment_status' => 'paid',
                'is_paid' => true,
                'amount' => '240.00',
                'paid_amount' => '240.00',
                'price_snapshot' => '240.00',
                'instructor_name' => 'Sarah Connor',
                'instructor' => [
                    'id' => $instructor->id,
                    'name' => 'Sarah Connor',
                ],
                'display_date' => 'Wed, 25 Nov 2026',
                'display_time' => '9:30 AM - 10:30 AM',
                'timezone' => 'Australia/Adelaide',
            ]);

        // Ensure internal secrets and Stripe checkout URLs are NOT exposed
        $data = $response->json();
        $this->assertArrayNotHasKey('checkout_url', $data);
        $this->assertArrayNotHasKey('gateway_response', $data);
        if (isset($data['latest_payment'])) {
            $this->assertArrayNotHasKey('checkout_url', $data['latest_payment']);
            $this->assertArrayNotHasKey('gateway_response', $data['latest_payment']);
            $this->assertArrayNotHasKey('idempotency_key', $data['latest_payment']);
            $this->assertEquals('240.00', $data['latest_payment']['amount']);
            $this->assertEquals('succeeded', $data['latest_payment']['payment_status']);
        }
    }

    /**
     * Test payment-status API falls back to retrieving the Stripe Checkout Session directly when webhook has not arrived.
     */
    public function test_payment_status_syncs_pending_booking_directly_from_stripe_session(): void
    {
        Config::set('services.site.development_mode', false);
        Config::set('services.stripe.secret', 'sk_test_dummy_key_for_unit_test');

        $customer = User::factory()->create(['role' => 'customer']);
        $instructorUser = User::factory()->create(['name' => 'Alex Morgan']);
        $instructor = Instructor::create([
            'user_id' => $instructorUser->id,
            'name' => 'Alex Morgan',
            'email' => 'alex.morgan@test.com',
            'phone' => '+61 400 222 333',
            'is_active' => true,
            'verification_status' => 'verified',
            'base_hourly_rate' => 85.00,
            'vort_test_rate' => 240.00,
        ]);
        $service = ServiceType::first() ?? ServiceType::create([
            'name' => 'Standard Driving Lesson',
            'slug' => 'standard-lesson',
            'default_price' => 85.00,
            'is_test' => false,
        ]);

        $booking = Booking::create([
            'booking_reference' => 'SMD-TEST-SYNC-01',
            'customer_id' => $customer->id,
            'instructor_id' => $instructor->id,
            'service_type_id' => $service->id,
            'location_id' => 1,
            'start_time' => Carbon::parse('2026-12-10 09:30:00', 'Australia/Adelaide'),
            'end_time' => Carbon::parse('2026-12-10 10:30:00', 'Australia/Adelaide'),
            'timezone' => 'Australia/Adelaide',
            'booking_status' => 'pending',
            'payment_status' => 'pending',
            'price_snapshot' => '240.00',
            'currency' => 'AUD',
            'pickup_address' => '42 King William St, Adelaide',
        ]);

        $sessionId = 'cs_test_pending_webhook_delay_01';
        $payment = Payment::create([
            'booking_id' => $booking->id,
            'payment_reference' => 'PAY-SYNC-001',
            'gateway' => 'stripe',
            'transaction_id' => $sessionId,
            'stripe_session_id' => $sessionId,
            'idempotency_key' => 'idemp_sync_test_01',
            'amount' => '240.00',
            'currency' => 'AUD',
            'payment_status' => 'pending',
            'payment_method' => 'card',
        ]);

        $stubService = new class extends StripePaymentService {
            protected function retrieveCheckoutSession(StripeClient $client, string $sessionId): object
            {
                return (object) [
                    'id' => $sessionId,
                    'status' => 'complete',
                    'payment_status' => 'paid',
                    'currency' => 'aud',
                    'amount_total' => 24000,
                    'payment_intent' => 'pi_test_synced_01',
                    'customer_details' => (object) ['email' => 'learner@example.com'],
                ];
            }
        };
        $this->app->instance(StripePaymentService::class, $stubService);

        $response = $this->getJson("/api/v1/bookings/{$booking->booking_reference}/payment-status?session_id={$sessionId}");

        $response->assertStatus(200)
            ->assertJson([
                'status' => 'success',
                'booking_reference' => 'SMD-TEST-SYNC-01',
                'booking_status' => 'confirmed',
                'payment_status' => 'paid',
                'is_paid' => true,
                'paid_amount' => '240.00',
            ]);

        $this->assertDatabaseHas('bookings', [
            'id' => $booking->id,
            'booking_status' => 'confirmed',
            'payment_status' => 'paid',
            'expires_at' => null,
        ]);
        $this->assertDatabaseHas('payments', [
            'id' => $payment->id,
            'payment_status' => 'succeeded',
            'transaction_id' => 'pi_test_synced_01',
        ]);
    }

    /**
     * Test payment-status API allows verification with matching Stripe session_id
     * even when a different user (e.g. an instructor) is authenticated in the browser.
     */
    public function test_payment_status_allows_valid_session_id_even_when_logged_in_as_another_user(): void
    {
        $customer = User::factory()->create(['role' => 'customer']);
        $loggedInInstructorUser = User::factory()->create(['role' => 'instructor', 'name' => 'Sarah Connor']);
        $instructor = Instructor::create([
            'user_id' => $loggedInInstructorUser->id,
            'name' => 'Sarah Connor',
            'email' => 'sarah.connor.auth@test.com',
            'phone' => '+61 400 111 222',
            'is_active' => true,
            'verification_status' => 'verified',
            'base_hourly_rate' => 85.00,
            'vort_test_rate' => 240.00,
        ]);
        $service = ServiceType::first() ?? ServiceType::create([
            'name' => 'Standard Driving Lesson',
            'slug' => 'standard-lesson-auth-test',
            'default_price' => 85.00,
            'is_test' => false,
        ]);

        $booking = Booking::create([
            'booking_reference' => 'SMD-TEST-SESS-AUTH-01',
            'customer_id' => $customer->id,
            'instructor_id' => $instructor->id,
            'service_type_id' => $service->id,
            'location_id' => 1,
            'start_time' => Carbon::parse('2026-12-15 10:00:00', 'Australia/Adelaide'),
            'end_time' => Carbon::parse('2026-12-15 11:00:00', 'Australia/Adelaide'),
            'timezone' => 'Australia/Adelaide',
            'booking_status' => 'confirmed',
            'payment_status' => 'paid',
            'price_snapshot' => '85.00',
            'currency' => 'AUD',
            'pickup_address' => '100 King William St, Adelaide',
        ]);

        $sessionId = 'cs_live_matching_session_for_instructor_browser';
        Payment::create([
            'booking_id' => $booking->id,
            'payment_reference' => 'PAY-AUTH-001',
            'gateway' => 'stripe',
            'transaction_id' => 'pi_auth_test_01',
            'stripe_session_id' => $sessionId,
            'idempotency_key' => 'idemp_auth_test_01',
            'amount' => '85.00',
            'currency' => 'AUD',
            'payment_status' => 'succeeded',
            'payment_method' => 'card',
            'paid_at' => Carbon::now('Australia/Adelaide'),
        ]);

        // Logged in as another user, but carrying the exact Stripe session_id -> allowed
        $okResponse = $this->actingAs($loggedInInstructorUser, 'sanctum')
            ->getJson("/api/v1/bookings/{$booking->booking_reference}/payment-status?session_id={$sessionId}");

        $okResponse->assertStatus(200)
            ->assertJson([
                'status' => 'success',
                'booking_reference' => 'SMD-TEST-SESS-AUTH-01',
                'is_paid' => true,
            ]);

        // Logged in as another user WITHOUT a matching session_id -> still rejected
        $badSessionResponse = $this->actingAs($loggedInInstructorUser, 'sanctum')
            ->getJson("/api/v1/bookings/{$booking->booking_reference}/payment-status?session_id=cs_live_wrong_session");
        $badSessionResponse->assertStatus(403);

        $noSessionResponse = $this->actingAs($loggedInInstructorUser, 'sanctum')
            ->getJson("/api/v1/bookings/{$booking->booking_reference}/payment-status");
        $noSessionResponse->assertStatus(403);
    }
}
