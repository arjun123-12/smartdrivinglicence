<?php

namespace App\Services;

use App\Models\AuditLog;
use App\Models\Booking;
use App\Models\BookingItem;
use App\Models\CustomerProfile;
use App\Models\Instructor;
use App\Models\LessonPackage;
use App\Models\Location;
use App\Models\Notification;
use App\Models\Payment;
use App\Models\ServiceType;
use App\Models\User;
use Carbon\Carbon;
use Exception;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Str;
use Stripe\StripeClient;
use Stripe\Webhook;

class StripePaymentService
{
    protected ?StripeClient $stripe = null;
    protected ?string $secretKey;
    protected ?string $webhookSecret;

    public function __construct()
    {
        $this->secretKey = config('services.stripe.secret') ?: env('STRIPE_SECRET');
        $this->webhookSecret = config('services.stripe.webhook_secret') ?: env('STRIPE_WEBHOOK_SECRET');

        if (!empty($this->secretKey)) {
            $this->stripe = new StripeClient($this->secretKey);
        }
    }

    /**
     * Get initialized StripeClient or throw clear exception.
     */
    public function getClient(): StripeClient
    {
        if (!$this->stripe) {
            throw new Exception('Stripe secret key is not configured. Please set STRIPE_SECRET in your backend/.env with your Stripe Sandbox key (sk_test_...).');
        }

        return $this->stripe;
    }

    private function checkoutCancelUrl(string $frontendUrl, Booking $booking): string
    {
        $service = $booking->serviceType?->is_test ? 'vort' : 'lesson';

        return "{$frontendUrl}/booking/cancelled?session_id={CHECKOUT_SESSION_ID}&reference={$booking->booking_reference}&service={$service}";
    }

    private function checkoutLineItems(Booking $booking, string $serviceName, string $instructorName): array
    {
        $addOns = $booking->vort_add_ons ?? [];
        $totalCents = (int) round($booking->price_snapshot * 100);
        $baseCents = $totalCents - array_sum(array_column($addOns, 'price_cents'));

        $items = [[
            'price_data' => [
                'currency' => 'aud',
                'product_data' => [
                    'name' => "A1 Smart Driving: {$serviceName}",
                    'description' => "Booking Ref: {$booking->booking_reference} | Instructor: {$instructorName}",
                ],
                'unit_amount' => $baseCents,
            ],
            'quantity' => 1,
        ]];

        foreach ($addOns as $addOn) {
            $items[] = [
                'price_data' => [
                    'currency' => 'aud',
                    'product_data' => ['name' => $addOn['name']],
                    'unit_amount' => $addOn['price_cents'],
                ],
                'quantity' => 1,
            ];
        }

        return $items;
    }

    /**
     * Atomically hold slot, create/reuse pending booking, and create/reuse Stripe Checkout Session.
     */
    public function createOrReuseCheckoutSession(array $validated, ?User $authenticatedUser = null, ?string $clientIp = null, ?string $userAgent = null): array
    {
        $client = $this->getClient();

        $tz = config('google_calendar.timezone', 'Australia/Adelaide');
        $startTime = Carbon::parse($validated['start_time'], $tz);
        $endTime = Carbon::parse($validated['end_time'], $tz);

        abort_if($startTime->lte(Carbon::now($tz)), 422, 'Appointment start time must be in the future.');

        // Check if reusing an existing pending booking passed by reference
        if (!empty($validated['booking_reference'])) {
            $existingBooking = Booking::where('booking_reference', $validated['booking_reference'])->firstOrFail();
            return $this->resumeBookingSession($existingBooking, $authenticatedUser);
        }

        // 1. Transaction to atomically reserve slot and calculate server-side price
        $booking = DB::transaction(function () use ($validated, $startTime, $endTime, $authenticatedUser, $tz) {
            $instructor = Instructor::whereKey($validated['instructor_id'])->lockForUpdate()->firstOrFail();
            abort_unless($instructor->isApproved(), 422, 'The selected instructor or examiner is currently unavailable.');

            $service = ServiceType::findOrFail($validated['service_type_id']);
            abort_unless((bool) $service->is_active, 422, 'The selected service is currently unavailable.');
            abort_if((bool) $instructor->is_examiner !== (bool) $service->is_test, 422, 'Selected provider does not conduct this service type.');
            abort_unless(
                $instructor->locations()->where('locations.id', $validated['location_id'])->exists(),
                422,
                'Selected instructor or examiner does not service this location.'
            );

            $package = !empty($validated['package_id']) ? LessonPackage::find($validated['package_id']) : null;
            $slotDuration = max(15, (int) $startTime->diffInMinutes($endTime));
            $requestedDuration = (int) ($validated['lesson_duration_minutes'] ?? $slotDuration);
            $additionalSessions = [];

            if ($package) {
                abort_if($service->is_test, 422, 'Select a driving lesson to use this package.');
                $packageTotalMinutes = max(60, (int) round((float) $package->lesson_hours * 60));
                abort_if(
                    $slotDuration > $packageTotalMinutes,
                    422,
                    'First scheduled lesson duration cannot exceed total package hours.'
                );
                abort_if($slotDuration < 60, 422, 'First scheduled lesson duration must be at least 60 minutes.');
                $lessonDurationMinutes = $slotDuration;
                $scheduledMinutes = $slotDuration;
                foreach ($validated['package_sessions'] ?? [] as $session) {
                    $start = Carbon::parse($session['start_time'], $tz);
                    $end = Carbon::parse($session['end_time'], $tz);
                    $minutes = (int) $start->diffInMinutes($end);
                    abort_if($start->lte(Carbon::now($tz)) || $minutes < 15 || $minutes > 360, 422, 'One of the package sessions has an invalid time or duration.');
                    $scheduledMinutes += $minutes;
                    $additionalSessions[] = [$start, $end, $minutes];
                }
                abort_unless($scheduledMinutes === $packageTotalMinutes, 422, 'Select dates and times for all package hours before checkout.');
            } else {
                abort_if(!empty($validated['package_sessions']), 422, 'Additional sessions require a lesson package.');
                $requiredMinutes = max(15, (int) ($service->default_duration_minutes ?? 60));
                abort_if(
                    $slotDuration < $requiredMinutes,
                    422,
                    "Selected slot duration must be at least {$requiredMinutes} minutes."
                );
                $lessonDurationMinutes = max($slotDuration, $requestedDuration);
            }

            $availabilityCheck = app(CalendarAvailabilityService::class)->isSlotAvailableForBooking($instructor, $startTime, $endTime);
            if (!$availabilityCheck['available']) {
                abort($availabilityCheck['http_status'] ?? 422, $availabilityCheck['message'] ?: 'The selected appointment slot is no longer available.');
            }

            // Check double-booking conflicts (active or unexpired pending holds)
            $conflictingBooking = Booking::where('instructor_id', $validated['instructor_id'])
                ->where(function ($q) use ($tz) {
                    $q->whereIn('booking_status', ['confirmed', 'in_progress'])
                      ->orWhere(function ($pendingQ) use ($tz) {
                          $pendingQ->where('booking_status', 'pending')
                                   ->where(function ($expQ) use ($tz) {
                                       $expQ->whereNull('expires_at')
                                            ->orWhere('expires_at', '>', Carbon::now($tz));
                                   });
                      });
                })
                ->where(function ($query) use ($startTime, $endTime) {
                    $query->where('start_time', '<', $endTime)
                          ->where('end_time', '>', $startTime);
                })
                ->lockForUpdate()
                ->first();

            if ($conflictingBooking) {
                abort(422, 'The selected appointment slot has just been reserved by another customer. Please choose another time slot.');
            }

            // Customer account resolution:
            // - Logged-in customers reuse their account (no duplicate creation).
            // - Guests with an email matching an existing account must sign in or verify identity first.
            // - Brand-new guest emails register securely with an unguessable password + welcome setup link after payment.
            $isNewCustomer = false;
            $normalizedEmail = strtolower(trim($validated['customer_email']));

            if ($authenticatedUser && $authenticatedUser->isCustomer()) {
                $user = $authenticatedUser;
                $user->update([
                    'name' => $validated['customer_name'] ?: $user->name,
                    'phone' => $validated['customer_phone'] ?? $user->phone,
                ]);
                CustomerProfile::firstOrCreate(
                    ['user_id' => $user->id],
                    [
                        'licence_number' => $validated['licence_number'] ?? null,
                        'licence_type' => $validated['licence_type'] ?? 'learner',
                        'licence_state' => 'SA',
                        'address' => $validated['pickup_address'] ?? null,
                        'suburb' => $validated['pickup_suburb'] ?? null,
                        'postcode' => $validated['pickup_postcode'] ?? null,
                    ]
                );
            } else {
                $existingAccount = User::where('email', $normalizedEmail)->first();
                if ($existingAccount) {
                    if ($authenticatedUser && $authenticatedUser->isAdmin()) {
                        $user = $existingAccount;
                    } else {
                        abort(422, 'An account with this email address already exists. Please sign in or verify your email with a one-time code to continue.');
                    }
                } else {
                    $isNewCustomer = true;
                    $user = User::create([
                        'name' => $validated['customer_name'],
                        'email' => $normalizedEmail,
                        'phone' => $validated['customer_phone'] ?? null,
                        'password' => Hash::make(Str::random(40)),
                        'role' => 'customer',
                        'is_active' => true,
                    ]);

                    CustomerProfile::create([
                        'user_id' => $user->id,
                        'licence_number' => $validated['licence_number'] ?? null,
                        'licence_type' => $validated['licence_type'] ?? 'learner',
                        'licence_state' => 'SA',
                        'address' => $validated['pickup_address'] ?? null,
                        'suburb' => $validated['pickup_suburb'] ?? null,
                        'postcode' => $validated['pickup_postcode'] ?? null,
                    ]);
                }
            }

            // Calculate price strictly from server-side database models
            $addOnKeys = $validated['vort_add_ons'] ?? [];
            abort_if($service->is_test && $addOnKeys !== [], 422, 'These add-ons are available with a driving lesson booking.');
            $catalog = config('booking.vort_add_ons', []);
            $addOns = [];
            foreach ($addOnKeys as $key) {
                abort_unless(isset($catalog[$key]), 422, 'An add-on is no longer available.');
                $addOns[] = [
                    'key' => $key,
                    'name' => $catalog[$key]['name'],
                    'price_cents' => $catalog[$key]['price_cents'],
                ];
            }

            if ($package) {
                $finalPrice = (float) $package->current_price;
                $itemDesc = $package->name . ' (' . $package->lesson_hours . ' hrs total; first lesson ' . round($lessonDurationMinutes / 60, 2) . ' hrs)';
                $itemType = 'package';
            } else {
                $durationHours = $startTime->diffInMinutes($endTime) / 60;
                $finalPrice = (float) $service->default_price;
                $itemDesc = $service->name . ' (' . round($durationHours, 1) . ' hrs)';
                $itemType = 'lesson';
            }

            // Reference and booking creation (default 30 min hold before Stripe session response)
            $reference = 'SMD-' . date('Ymd') . '-' . strtoupper(Str::random(4));
            $initialExpiry = Carbon::now('Australia/Adelaide')->addMinutes(30);

            $newBooking = Booking::create([
                'booking_reference' => $reference,
                'customer_id' => $user->id,
                'instructor_id' => $instructor->id,
                'service_type_id' => $service->id,
                'package_id' => $package?->id,
                'location_id' => $validated['location_id'],
                'start_time' => $startTime,
                'end_time' => $endTime,
                'lesson_duration_minutes' => $lessonDurationMinutes,
                'package_credits_used_minutes' => 0,
                'timezone' => 'Australia/Adelaide',
                'booking_status' => 'pending',
                'price_snapshot' => ((int) round($finalPrice * 100) + array_sum(array_column($addOns, 'price_cents'))) / 100,
                ...($addOns !== [] ? ['vort_add_ons' => $addOns] : []),
                'currency' => 'AUD',
                'payment_status' => 'pending',
                'booking_payment_type' => 'stripe',
                'expires_at' => $initialExpiry,
                'pickup_address' => $validated['pickup_address'] ?? Location::findOrFail($validated['location_id'])->name,
                'pickup_suburb' => $validated['pickup_suburb'] ?? null,
                'pickup_postcode' => $validated['pickup_postcode'] ?? null,
                'pickup_latitude' => $validated['pickup_latitude'] ?? null,
                'pickup_longitude' => $validated['pickup_longitude'] ?? null,
                'notes' => $validated['notes'] ?? null,
                'was_newly_registered' => $isNewCustomer,
            ]);

            foreach ($additionalSessions as $index => [$start, $end, $minutes]) {
                $availability = app(CalendarAvailabilityService::class)->isSlotAvailableForBooking($instructor, $start, $end);
                abort_unless($availability['available'], $availability['http_status'] ?? 422,
                    $availability['message'] ?: 'A package session is no longer available. Choose a different time.');
                $lesson = $newBooking->replicate(['vort_add_ons', 'was_newly_registered']);
                $lesson->forceFill([
                    'checkout_booking_id' => $newBooking->id,
                    'booking_reference' => $reference . '-' . ($index + 2),
                    'package_id' => null,
                    'start_time' => $start,
                    'end_time' => $end,
                    'lesson_duration_minutes' => $minutes,
                    'price_snapshot' => 0,
                    'booking_payment_type' => 'package_credit',
                    'was_newly_registered' => false,
                ])->save();
            }

            BookingItem::create([
                'booking_id' => $newBooking->id,
                'item_type' => $itemType,
                'description' => $itemDesc,
                'quantity' => 1,
                'unit_price' => $finalPrice,
                'total_price' => $finalPrice,
            ]);

            return $newBooking;
        });

        // 2. Create Stripe Checkout Session with error handling so no slot remains stranded
        try {
            $paymentRef = 'PAY-' . date('Ymd') . '-' . strtoupper(Str::random(5));
            $idempotencyKey = 'stripe_checkout_' . $booking->id . '_' . $booking->booking_reference;

            $frontendUrl = rtrim(config('app.frontend_url') ?: env('FRONTEND_URL', 'http://localhost:5173'), '/');
            $successUrl = "{$frontendUrl}/booking/confirmed?session_id={CHECKOUT_SESSION_ID}&reference={$booking->booking_reference}";
            $cancelUrl = $this->checkoutCancelUrl($frontendUrl, $booking);

            $amountInCents = (int) round($booking->price_snapshot * 100);
            $serviceName = $booking->serviceType?->name ?? 'Driving Lesson';
            $instructorName = $booking->instructor?->name ?? 'Accredited Instructor';
            $sessionExpiresAt = Carbon::now('Australia/Adelaide')->addMinutes(30)->timestamp;

            $session = $client->checkout->sessions->create([
                'mode' => 'payment',
                'client_reference_id' => $booking->booking_reference,
                'customer_email' => $booking->customer?->email,
                'line_items' => $this->checkoutLineItems($booking, $serviceName, $instructorName),
                'metadata' => [
                    'booking_id' => (string) $booking->id,
                    'booking_reference' => $booking->booking_reference,
                    'customer_id' => (string) $booking->customer_id,
                    'amount_cents' => (string) $amountInCents,
                    'currency' => 'AUD',
                ],
                'expires_at' => $sessionExpiresAt,
                'success_url' => $successUrl,
                'cancel_url' => $cancelUrl,
            ], [
                'idempotency_key' => $idempotencyKey,
            ]);

            // Synchronize hold expiry with Stripe session expiry
            $booking->updateCheckoutHold([
                'expires_at' => Carbon::createFromTimestamp($session->expires_at, 'Australia/Adelaide'),
            ]);

            // Save session ID and payment record
            Payment::create([
                'booking_id' => $booking->id,
                'payment_reference' => $paymentRef,
                'gateway' => 'stripe',
                'transaction_id' => $session->id,
                'stripe_session_id' => $session->id,
                'idempotency_key' => $idempotencyKey,
                'amount' => $booking->price_snapshot,
                'currency' => 'AUD',
                'payment_status' => 'pending',
                'payment_method' => 'card',
                'gateway_response' => [
                    'checkout_url' => $session->url,
                    'session_id' => $session->id,
                    'expires_at' => $session->expires_at,
                ],
            ]);

            AuditLog::create([
                'user_id' => $booking->customer_id,
                'action' => 'stripe_checkout_created',
                'entity_type' => 'Booking',
                'entity_id' => (string) $booking->id,
                'new_values' => [
                    'reference' => $booking->booking_reference,
                    'stripe_session_id' => $session->id,
                    'amount' => $booking->price_snapshot,
                ],
                'ip_address' => $clientIp,
                'user_agent' => $userAgent,
            ]);

            return [
                'status' => 'success',
                'checkout_url' => $session->url,
                'session_id' => $session->id,
                'booking_reference' => $booking->booking_reference,
                'expires_at' => $booking->expires_at?->toIso8601String(),
            ];
        } catch (Exception $e) {
            // Session creation failed - release the slot immediately so no stranded slot is left
            $booking->updateCheckoutHold([
                'booking_status' => 'cancelled',
                'payment_status' => 'failed',
                'cancellation_reason' => 'Stripe session creation failed: ' . $e->getMessage(),
                'expires_at' => Carbon::now('Australia/Adelaide'),
            ]);

            Log::error('Stripe Checkout Session Creation Error: ' . $e->getMessage(), [
                'booking_id' => $booking->id,
                'trace' => $e->getTraceAsString(),
            ]);

            throw $e;
        }
    }

    /**
     * Resume an existing pending booking Checkout Session or create a new active one.
     */
    public function resumeBookingSession(Booking $booking, ?User $authenticatedUser = null, bool $authorizedBySession = false): array
    {
        abort_if($booking->checkout_booking_id, 422, 'Resume payment from the package checkout reference.');
        $client = $this->getClient();

        // Customer access authorization
        if (!$authorizedBySession && $authenticatedUser && !$authenticatedUser->isAdmin() && (int) $booking->customer_id !== (int) $authenticatedUser->id) {
            abort(403, 'Unauthorized access to this booking.');
        }

        if ($booking->payment_status === 'paid' || $booking->booking_status === 'confirmed') {
            return [
                'status' => 'already_paid',
                'message' => 'This booking has already been paid for and confirmed.',
                'booking_reference' => $booking->booking_reference,
            ];
        }

        $tz = config('google_calendar.timezone', 'Australia/Adelaide');
        $rawExpiry = $booking->getRawOriginal('expires_at');
        if ($rawExpiry && Carbon::parse($rawExpiry, $tz)->lte(Carbon::now($tz))) {
            $booking->updateCheckoutHold([
                'booking_status' => 'cancelled',
                'payment_status' => 'failed',
                'cancellation_reason' => 'Checkout session expired unpaid.',
            ]);
            abort(422, 'The reservation for this slot has expired. Please select a fresh appointment slot.');
        }

        abort_if($booking->instructor === null, 422, 'This booking has no assigned instructor. Please select a fresh appointment slot.');

        $bookingStart = Carbon::parse($booking->getRawOriginal('start_time') ?: $booking->start_time, $tz);
        $bookingEnd = Carbon::parse($booking->getRawOriginal('end_time') ?: $booking->end_time, $tz);

        $availabilityCheck = app(CalendarAvailabilityService::class)->isSlotAvailableForBooking(
            $booking->instructor,
            $bookingStart,
            $bookingEnd,
            $booking->id,
            true
        );
        abort_if(
            !$availabilityCheck['available'],
            $availabilityCheck['http_status'] ?? 422,
            $availabilityCheck['message'] ?: 'This slot is no longer available.'
        );

        // Check latest payment record
        $latestPayment = Payment::where('booking_id', $booking->id)->latest()->first();
        if ($latestPayment && !empty($latestPayment->stripe_session_id)) {
            try {
                $session = $client->checkout->sessions->retrieve($latestPayment->stripe_session_id);
                if ($session && $session->status === 'open' && !empty($session->url)) {
                    return [
                        'status' => 'success',
                        'checkout_url' => $session->url,
                        'session_id' => $session->id,
                        'booking_reference' => $booking->booking_reference,
                        'expires_at' => $booking->expires_at?->toIso8601String(),
                    ];
                }
            } catch (Exception $e) {
                Log::warning('Failed retrieving existing Stripe session for resume: ' . $e->getMessage());
            }
        }

        // If previous session is closed/expired but booking hold is still within allowable window, create fresh session
        $amountInCents = (int) round($booking->price_snapshot * 100);
        $serviceName = $booking->serviceType?->name ?? 'Driving Lesson';
        $instructorName = $booking->instructor?->name ?? 'Accredited Instructor';
        $frontendUrl = rtrim(config('app.frontend_url') ?: env('FRONTEND_URL', 'http://localhost:5173'), '/');

        $sessionExpiresAt = Carbon::now('Australia/Adelaide')->addMinutes(30)->timestamp;
        $idempotencyKey = 'stripe_resume_' . $booking->id . '_' . time();

        $session = $client->checkout->sessions->create([
            'mode' => 'payment',
            'client_reference_id' => $booking->booking_reference,
            'customer_email' => $booking->customer?->email,
            'line_items' => $this->checkoutLineItems($booking, $serviceName, $instructorName),
            'metadata' => [
                'booking_id' => (string) $booking->id,
                'booking_reference' => $booking->booking_reference,
                'customer_id' => (string) $booking->customer_id,
                'amount_cents' => (string) $amountInCents,
                'currency' => 'AUD',
            ],
            'expires_at' => $sessionExpiresAt,
            'success_url' => "{$frontendUrl}/booking/confirmed?session_id={CHECKOUT_SESSION_ID}&reference={$booking->booking_reference}",
            'cancel_url' => $this->checkoutCancelUrl($frontendUrl, $booking),
        ], [
            'idempotency_key' => $idempotencyKey,
        ]);

        $booking->updateCheckoutHold([
            'expires_at' => Carbon::createFromTimestamp($session->expires_at, 'Australia/Adelaide'),
        ]);

        Payment::create([
            'booking_id' => $booking->id,
            'payment_reference' => 'PAY-' . date('Ymd') . '-' . strtoupper(Str::random(5)),
            'gateway' => 'stripe',
            'transaction_id' => $session->id,
            'stripe_session_id' => $session->id,
            'idempotency_key' => $idempotencyKey,
            'amount' => $booking->price_snapshot,
            'currency' => 'AUD',
            'payment_status' => 'pending',
            'payment_method' => 'card',
            'gateway_response' => [
                'checkout_url' => $session->url,
                'session_id' => $session->id,
                'expires_at' => $session->expires_at,
            ],
        ]);

        return [
            'status' => 'success',
            'checkout_url' => $session->url,
            'session_id' => $session->id,
            'booking_reference' => $booking->booking_reference,
            'expires_at' => $booking->expires_at?->toIso8601String(),
        ];
    }

    /**
     * Handle incoming Stripe webhook with signature verification and atomic confirmation.
     */
    public function handleWebhook(string $payload, ?string $sigHeader): JsonResponse
    {
        if (empty($this->webhookSecret)) {
            Log::error('Stripe webhook received but STRIPE_WEBHOOK_SECRET is not configured in backend.');
            return response()->json(['error' => 'Webhook secret not configured on server'], 500);
        }

        if (empty($sigHeader)) {
            return response()->json(['error' => 'Missing Stripe-Signature header'], 400);
        }

        try {
            $event = Webhook::constructEvent($payload, $sigHeader, $this->webhookSecret);
        } catch (Exception $e) {
            Log::warning('Stripe webhook signature verification failed: ' . $e->getMessage());
            return response()->json(['error' => 'Invalid webhook signature'], 400);
        }

        // Log received event
        AuditLog::create([
            'action' => 'stripe_webhook_received',
            'entity_type' => 'StripeWebhook',
            'new_values' => [
                'event_type' => $event->type,
                'event_id' => $event->id,
            ],
            'ip_address' => request()->ip(),
            'user_agent' => request()->userAgent(),
        ]);

        // Process supported events
        switch ($event->type) {
            case 'checkout.session.completed':
                return $this->handleCheckoutSessionCompleted($event->data->object);

            case 'checkout.session.expired':
                return $this->handleCheckoutSessionExpired($event->data->object);

            default:
                return response()->json(['status' => 'ignored', 'event' => $event->type]);
        }
    }

    protected function resolveClient(): ?StripeClient
    {
        if ($this->stripe) {
            return $this->stripe;
        }

        $secret = config('services.stripe.secret') ?: env('STRIPE_SECRET');
        if (!empty($secret)) {
            $this->secretKey = $secret;
            $this->stripe = new StripeClient($secret);
        }

        return $this->stripe;
    }

    /**
     * Retrieve a Stripe Checkout Session directly from Stripe's API.
     */
    protected function retrieveCheckoutSession(StripeClient $client, string $sessionId): object
    {
        return $client->checkout->sessions->retrieve($sessionId);
    }

    /**
     * Fallback check against Stripe's Checkout Session API when returning from checkout
     * before a webhook has updated the local database.
     */
    public function syncCheckoutSessionStatus(Booking $booking, ?string $sessionId = null): bool
    {
        if ($booking->payment_status === 'paid' && $booking->booking_status === 'confirmed') {
            return false;
        }

        $client = $this->resolveClient();
        if (!$client) {
            return false;
        }

        $paymentQuery = Payment::where('booking_id', $booking->id)
            ->whereNotNull('stripe_session_id');

        if (!empty($sessionId)) {
            $paymentQuery->where(function ($q) use ($sessionId) {
                $q->where('stripe_session_id', $sessionId)
                  ->orWhere('transaction_id', $sessionId);
            });
        }

        $payment = $paymentQuery->latest('id')->first();
        if (!$payment || empty($payment->stripe_session_id)) {
            return false;
        }

        try {
            $session = $this->retrieveCheckoutSession($client, $payment->stripe_session_id);
        } catch (Exception $e) {
            Log::warning("Stripe direct session sync failed for booking {$booking->booking_reference}: " . $e->getMessage());
            return false;
        }

        $validationError = $this->validatePaidSession($session, $payment);
        if ($validationError !== null) {
            return false;
        }

        $result = $this->confirmCheckoutSessionPayment(
            $payment,
            $session,
            $session->id ?? $payment->stripe_session_id,
            'stripe_session_verified'
        );

        return in_array($result['status'] ?? '', ['confirmed', 'already_confirmed'], true);
    }

    /**
     * Confirm booking on verified checkout.session.completed event.
     */
    protected function handleCheckoutSessionCompleted(object $session): JsonResponse
    {
        $sessionId = $session->id ?? null;
        if (!$sessionId) {
            return response()->json(['error' => 'Session ID missing in payload'], 400);
        }

        // Locate payment attempt by saved stripe_session_id
        $payment = Payment::where('stripe_session_id', $sessionId)
            ->orWhere('transaction_id', $sessionId)
            ->first();

        if (!$payment) {
            Log::warning("Stripe webhook: No local payment attempt found for session ID: {$sessionId}");
            return response()->json(['error' => 'Payment attempt not found'], 404);
        }

        $validationError = $this->validatePaidSession($session, $payment, true);
        if ($validationError !== null) {
            return $validationError;
        }

        $result = $this->confirmCheckoutSessionPayment($payment, $session, $sessionId);

        return response()->json($result);
    }

    /**
     * Validate currency, payment status, and amount on a Stripe Checkout Session.
     */
    protected function validatePaidSession(object $session, Payment $payment, bool $logFailures = false): ?JsonResponse
    {
        $sessionId = $session->id ?? $payment->stripe_session_id ?? 'unknown';
        $stripeCurrency = strtolower($session->currency ?? '');
        $stripePaymentStatus = $session->payment_status ?? '';
        $stripeAmountTotal = (int) ($session->amount_total ?? 0);
        $expectedAmountInCents = (int) round($payment->amount * 100);

        if ($stripeCurrency !== 'aud') {
            if ($logFailures) {
                Log::error("Stripe payment mismatch: Currency {$stripeCurrency} does not match expected AUD for session {$sessionId}");
            }
            return response()->json(['error' => 'Currency mismatch'], 422);
        }

        if ($stripePaymentStatus !== 'paid') {
            if ($logFailures) {
                Log::info("Stripe payment: Session {$sessionId} payment_status is '{$stripePaymentStatus}', not paid yet.");
            }
            return response()->json(['status' => 'pending_payment']);
        }

        if ($stripeAmountTotal !== $expectedAmountInCents) {
            if ($logFailures) {
                Log::error("Stripe payment mismatch: Amount {$stripeAmountTotal} cents does not match expected {$expectedAmountInCents} cents for session {$sessionId}");
            }
            return response()->json(['error' => 'Amount mismatch'], 422);
        }

        return null;
    }

    /**
     * Execute atomic payment & booking confirmation in a single transaction.
     */
    protected function confirmCheckoutSessionPayment(
        Payment $payment,
        object $session,
        string $sessionId,
        string $auditAction = 'stripe_payment_confirmed'
    ): array {
        $txResult = DB::transaction(function () use ($payment, $session, $sessionId, $auditAction) {
            $booking = Booking::where('id', $payment->booking_id)->lockForUpdate()->first();
            if (!$booking) {
                return ['status' => 'error', 'message' => 'Associated booking not found'];
            }

            // Check if already paid (idempotency: avoid duplicate confirmations or reverting)
            if ($booking->payment_status === 'paid' && $booking->booking_status === 'confirmed') {
                return ['status' => 'already_confirmed'];
            }

            // Revalidate against other confirmed bookings before confirming
            $overlappingConfirmed = null;
            if ($booking->instructor_id !== null) {
                $overlappingConfirmed = Booking::where('instructor_id', $booking->instructor_id)
                    ->where('id', '!=', $booking->id)
                    ->whereIn('booking_status', ['confirmed', 'in_progress'])
                    ->where('start_time', '<', $booking->end_time)
                    ->where('end_time', '>', $booking->start_time)
                    ->lockForUpdate()
                    ->first();
            }

            $txId = $session->payment_intent ?: $sessionId;

            // Update payment record
            $payment->update([
                'payment_status' => 'succeeded',
                'transaction_id' => $txId,
                'paid_at' => now(),
                'gateway_response' => array_merge($payment->gateway_response ?: [], [
                    'stripe_payment_intent' => $session->payment_intent ?? null,
                    'payment_status' => 'paid',
                    'customer_details' => (array) ($session->customer_details ?? []),
                    'amount_received_cents' => $session->amount_total ?? null,
                ]),
            ]);

            // Confirm booking and release hold expiry
            $booking->update([
                'booking_status' => 'confirmed',
                'payment_status' => 'paid',
                'expires_at' => null, // Slot permanently locked
            ]);

            // Reserve credits for each lesson in the paid package.
            if (!empty($booking->package_id)) {
                $credits = app(PackageCreditService::class);
                $lessons = $booking->checkoutLessons()->lockForUpdate()->get();
                $package = $credits->activatePackageFromPurchase(
                    $booking,
                    $payment,
                    $booking->lesson_duration_minutes,
                    $lessons->isNotEmpty() ? $booking->durationMinutes() + $lessons->sum('lesson_duration_minutes') : null
                );
                foreach ($lessons as $lesson) {
                    $credits->reserveCreditsForBooking($package, $lesson, $lesson->durationMinutes());
                    $lesson->update(['booking_status' => 'confirmed', 'payment_status' => 'paid', 'expires_at' => null]);
                }
            }

            // In-app customer notification
            Notification::create([
                'user_id' => $booking->customer_id,
                'title' => "Booking Confirmed ({$booking->booking_reference})",
                'message' => "Payment verified. Your booking for " . ($booking->serviceType?->name ?? 'Driving Lesson') . " on " . $booking->start_time->format('l jS F @ g:i A') . " is confirmed with " . ($booking->instructor?->name ?? 'your instructor') . ".",
                'type' => 'booking_confirmation',
            ]);

            // Audit log
            AuditLog::create([
                'user_id' => $booking->customer_id,
                'action' => $auditAction,
                'entity_type' => 'Booking',
                'entity_id' => (string) $booking->id,
                'new_values' => [
                    'reference' => $booking->booking_reference,
                    'transaction_id' => $txId,
                    'amount' => $payment->amount,
                ],
                'ip_address' => request()->ip(),
                'user_agent' => request()->userAgent(),
            ]);

            return [
                'status' => 'confirmed',
                'booking_id' => $booking->id,
                'overlapping_db_conflict' => (bool) $overlappingConfirmed,
            ];
        });

        if (($txResult['status'] ?? '') === 'confirmed' && !empty($txResult['booking_id'])) {
            $confirmedBooking = Booking::with(['instructor', 'serviceType', 'location'])->find($txResult['booking_id']);
            if ($confirmedBooking) {
                $sync = app(CalendarSyncService::class);
                if (!empty($txResult['overlapping_db_conflict'])) {
                    $sync->recordPostPaymentConflict(
                        $confirmedBooking,
                        'Another confirmed booking overlapped this slot before payment completed. Admin review required.'
                    );
                } elseif ($confirmedBooking->instructor?->hasGoogleCalendarConnected()) {
                    $tz = config('google_calendar.timezone', 'Australia/Adelaide');
                    $check = app(CalendarAvailabilityService::class)->isSlotAvailableForBooking(
                        $confirmedBooking->instructor,
                        Carbon::parse($confirmedBooking->getRawOriginal('start_time') ?: $confirmedBooking->start_time, $tz),
                        Carbon::parse($confirmedBooking->getRawOriginal('end_time') ?: $confirmedBooking->end_time, $tz),
                        $confirmedBooking->id,
                        false
                    );

                    if (!$check['available'] && $check['reason'] === 'google_calendar_busy') {
                        $sync->recordPostPaymentConflict(
                            $confirmedBooking,
                            'A personal Google Calendar event was added during checkout. Paid booking preserved; coordinator review required.'
                        );
                    } else {
                        $sync->syncConfirmedBooking($confirmedBooking);
                        if ($confirmedBooking->fresh()?->google_sync_status === 'failed') {
                            \App\Jobs\SyncBookingToGoogleCalendarJob::dispatch($confirmedBooking->id);
                        }
                    }
                }

                // Send Customer Booking Confirmation, Instructor New Booking, and New Customer Welcome Setup emails
                // Idempotent via email_logs.idempotency_key and safe on Hostinger shared hosting.
                app(BookingEmailService::class)->sendConfirmedBookingEmails($confirmedBooking);
                foreach ($confirmedBooking->checkoutLessons()->get() as $lesson) {
                    if ($confirmedBooking->instructor?->hasGoogleCalendarConnected()) {
                        $sync->syncConfirmedBooking($lesson);
                        if ($lesson->fresh()?->google_sync_status === 'failed') {
                            \App\Jobs\SyncBookingToGoogleCalendarJob::dispatch($lesson->id);
                        }
                    }
                    app(BookingEmailService::class)->sendConfirmedBookingEmails($lesson);
                }
            }
        }

        return ['status' => $txResult['status'], ...(!empty($txResult['message']) ? ['message' => $txResult['message']] : [])];
    }

    /**
     * Handle checkout.session.expired: release slot if unpaid.
     */
    protected function handleCheckoutSessionExpired(object $session): JsonResponse
    {
        $sessionId = $session->id ?? null;
        if (!$sessionId) {
            return response()->json(['error' => 'Missing session id'], 400);
        }

        $payment = Payment::where('stripe_session_id', $sessionId)
            ->orWhere('transaction_id', $sessionId)
            ->first();

        if ($payment) {
            DB::transaction(function () use ($payment) {
                $booking = Booking::where('id', $payment->booking_id)->lockForUpdate()->first();
                if ($booking && $booking->payment_status !== 'paid') {
                    $booking->updateCheckoutHold([
                        'booking_status' => 'cancelled',
                        'payment_status' => 'failed',
                        'cancellation_reason' => 'Stripe Checkout Session expired unpaid.',
                    ]);
                    $payment->update([
                        'payment_status' => 'expired',
                    ]);
                }
            });
        }

        return response()->json(['status' => 'session_expired_handled']);
    }
}
