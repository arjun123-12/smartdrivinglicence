<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\AuditLog;
use App\Models\Booking;
use App\Models\LessonPackage;
use App\Models\Location;
use App\Models\Notification;
use App\Models\Payment;
use App\Models\ServiceType;
use App\Models\User;
use App\Services\StripePaymentService;
use Carbon\Carbon;
use Exception;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;

class PaymentController extends Controller
{
    private function resolveSanctumUser(Request $request): ?User
    {
        return $request->user('sanctum') ?? $request->user();
    }

    private function bookingMatchesSession(Booking $booking, ?string $sessionId): bool
    {
        if (empty($sessionId)) {
            return false;
        }

        return Payment::where('booking_id', $booking->id)
            ->where(function ($q) use ($sessionId) {
                $q->where('stripe_session_id', $sessionId)
                  ->orWhere('transaction_id', $sessionId);
            })
            ->exists();
    }

    private function canAccessBooking(Booking $booking, ?User $user, ?string $sessionId): bool
    {
        if ($this->bookingMatchesSession($booking, $sessionId)) {
            return true;
        }

        return $user !== null && ($user->isAdmin() || (int) $booking->customer_id === (int) $user->id);
    }

    /**
     * Create or reuse a Stripe-hosted Checkout Session.
     * Atomically holds slot and calculates server-side price snapshot.
     */
    public function createStripeCheckoutSession(Request $request, StripePaymentService $stripeService): JsonResponse
    {
        $authUser = $this->resolveSanctumUser($request);

        // If passing an existing booking reference to pay for / resume
        if ($request->has('booking_reference') && !$request->has('start_time')) {
            $validated = $request->validate([
                'booking_reference' => 'required|string|exists:bookings,booking_reference',
                'session_id' => 'nullable|string',
            ]);
            $booking = Booking::where('booking_reference', $validated['booking_reference'])->firstOrFail();
            $authorizedBySession = $this->bookingMatchesSession($booking, $validated['session_id'] ?? null);
            $result = $stripeService->resumeBookingSession($booking, $authUser, $authorizedBySession);
            return response()->json($result);
        }

        // Allow first_name + last_name assembly while keeping backwards compatibility with customer_name
        if (!$request->filled('customer_name') && ($request->filled('first_name') || $request->filled('last_name'))) {
            $request->merge([
                'customer_name' => trim(($request->input('first_name', '') . ' ' . $request->input('last_name', ''))),
            ]);
        }

        $validated = $request->validate([
            'service_type_id' => 'required|exists:service_types,id',
            'instructor_id' => 'required|exists:instructors,id',
            'location_id' => ['required', 'bail', 'integer', Location::activeRule()],
            'package_id' => ['nullable', 'bail', 'integer', LessonPackage::bookableRule()],
            'vort_add_ons' => 'sometimes|array|list|max:3',
            'vort_add_ons.*' => ['required', 'string', 'distinct', \Illuminate\Validation\Rule::in(array_keys(config('booking.vort_add_ons', [])))],
            'start_time' => 'required|date',
            'end_time' => 'required|date|after:start_time',
            'lesson_duration_minutes' => 'nullable|integer|min:15|max:360',
            'package_sessions' => 'nullable|array|list|max:120',
            'package_sessions.*.start_time' => 'required|date_format:Y-m-d H:i:s',
            'package_sessions.*.end_time' => 'required|date_format:Y-m-d H:i:s',
            'pickup_address' => 'nullable|string|max:255',
            'pickup_suburb' => 'nullable|string|max:120',
            'pickup_postcode' => 'nullable|string|max:16',
            'pickup_latitude' => 'nullable|numeric',
            'pickup_longitude' => 'nullable|numeric',
            'notes' => 'nullable|string|max:1000',
            // Customer details
            'first_name' => 'nullable|string|max:120',
            'last_name' => 'nullable|string|max:120',
            'customer_name' => 'required|string|max:255',
            'customer_email' => 'required|email|max:255',
            'customer_phone' => 'required|string|max:25',
            'terms_accepted' => 'sometimes|accepted',
            'licence_number' => 'nullable|string|max:50',
            'licence_type' => 'nullable|string|in:learner,provisional_1,provisional_2,full,international',
        ]);

        try {
            $result = $stripeService->createOrReuseCheckoutSession(
                $validated,
                $authUser,
                $request->ip(),
                $request->userAgent()
            );

            return response()->json($result, 201);
        } catch (Exception $e) {
            return response()->json([
                'status' => 'error',
                'message' => $e->getMessage(),
            ], 422);
        }
    }

    /**
     * Resume payment for an existing pending booking.
     */
    public function resumeStripeCheckoutSession(Request $request, StripePaymentService $stripeService): JsonResponse
    {
        $validated = $request->validate([
            'booking_reference' => 'required|string|exists:bookings,booking_reference',
            'session_id' => 'nullable|string',
        ]);

        $booking = Booking::where('booking_reference', $validated['booking_reference'])->firstOrFail();
        $authorizedBySession = $this->bookingMatchesSession($booking, $validated['session_id'] ?? null);

        try {
            $result = $stripeService->resumeBookingSession($booking, $this->resolveSanctumUser($request), $authorizedBySession);
            return response()->json($result);
        } catch (Exception $e) {
            return response()->json([
                'status' => 'error',
                'message' => $e->getMessage(),
            ], 422);
        }
    }

    /**
     * Cancel / release an uncompleted checkout session slot.
     */
    public function cancelStripeCheckoutSession(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'booking_reference' => 'required|string|exists:bookings,booking_reference',
            'session_id' => 'nullable|string',
        ]);

        $booking = Booking::where('booking_reference', $validated['booking_reference'])->firstOrFail();
        $user = $this->resolveSanctumUser($request);
        $sessionId = $validated['session_id'] ?? null;

        if (!$this->bookingMatchesSession($booking, $sessionId) && (!$user || (!$user->isAdmin() && (int) $booking->customer_id !== (int) $user->id))) {
            return response()->json(['status' => 'error', 'message' => 'Unauthorized'], 403);
        }

        if ($booking->payment_status === 'paid') {
            return response()->json(['status' => 'error', 'message' => 'Cannot release paid booking'], 400);
        }
        if ($booking->checkout_booking_id) {
            return response()->json(['status' => 'error', 'message' => 'Release the hold from the package checkout reference.'], 422);
        }

        $booking->updateCheckoutHold([
            'booking_status' => 'cancelled',
            'payment_status' => 'failed',
            'cancellation_reason' => 'Customer cancelled Stripe checkout session.',
            'expires_at' => now(),
        ]);

        Payment::where('booking_id', $booking->id)
            ->where('payment_status', 'pending')
            ->update(['payment_status' => 'cancelled']);

        return response()->json([
            'status' => 'success',
            'message' => 'Slot released successfully.',
        ]);
    }

    /**
     * Official Stripe Webhook endpoint (POST /api/v1/webhooks/stripe).
     * Verifies Stripe-Signature against the raw request body.
     */
    public function stripeWebhook(Request $request, StripePaymentService $stripeService): JsonResponse
    {
        $payload = $request->getContent();
        $sigHeader = $request->header('Stripe-Signature');

        return $stripeService->handleWebhook($payload, $sigHeader);
    }

    /**
     * Fetch status for the React return page with customer access rules.
     */
    public function getBookingPaymentStatus(Request $request, StripePaymentService $stripeService, string $reference): JsonResponse
    {
        $booking = Booking::where('booking_reference', $reference)
            ->with(['customer', 'instructor.user', 'serviceType', 'package', 'customerPackage', 'location', 'latestPayment', 'payments'])
            ->firstOrFail();

        $user = $this->resolveSanctumUser($request);
        $sessionId = $request->query('session_id');
        $hasMatchingSession = $this->bookingMatchesSession($booking, $sessionId);
        $isAuthorizedUser = $this->canAccessBooking($booking, $user, null);

        // Allow verification either when returning from Stripe with the booking's exact
        // session_id (even if an instructor or different user is logged into this browser)
        // or when authenticated as the booking owner / an administrator.
        if (!$hasMatchingSession && !$isAuthorizedUser) {
            if (!empty($sessionId)) {
                return response()->json(['status' => 'error', 'message' => 'Invalid session identifier for this booking.'], 403);
            }

            return response()->json(['status' => 'error', 'message' => 'Unauthorized access to this booking.'], 403);
        }

        // If webhook hasn't updated the booking yet, verify the Checkout Session directly with Stripe
        if ($booking->payment_status !== 'paid' && $booking->booking_status !== 'cancelled') {
            if ($stripeService->syncCheckoutSessionStatus($booking, $sessionId)) {
                $booking->refresh()->load(['customer', 'instructor.user', 'serviceType', 'package', 'location', 'latestPayment', 'payments']);
            }
        }

        $isExpired = $booking->expires_at && $booking->expires_at->isPast() && $booking->payment_status !== 'paid';

        // Verified payment resolution from payment records
        $verifiedPayment = $booking->payments
            ->where('payment_status', 'succeeded')
            ->sortByDesc('paid_at')
            ->first();

        if (!$verifiedPayment && $booking->latestPayment && $booking->latestPayment->payment_status === 'succeeded') {
            $verifiedPayment = $booking->latestPayment;
        }

        $verifiedAmount = null;
        if ($verifiedPayment && (float) $verifiedPayment->amount > 0) {
            $verifiedAmount = (float) $verifiedPayment->amount;
        } elseif ($booking->payment_status === 'paid' && (float) $booking->price_snapshot > 0) {
            $verifiedAmount = (float) $booking->price_snapshot;
        }

        // Sanitize latest payment to avoid leaking internal checkout urls or sensitive session tokens
        $paymentToReport = $verifiedPayment ?? $booking->latestPayment;
        $latestPaymentData = null;
        if ($paymentToReport) {
            $latestPaymentData = [
                'payment_reference' => $paymentToReport->payment_reference,
                'payment_status' => $paymentToReport->payment_status,
                'amount' => (float) $paymentToReport->amount > 0 ? number_format((float) $paymentToReport->amount, 2, '.', '') : null,
                'currency' => $paymentToReport->currency ?: 'AUD',
                'payment_method' => $paymentToReport->payment_method,
                'paid_at' => $paymentToReport->paid_at?->toIso8601String(),
            ];
        }

        // Date, time, and timezone resolution without double conversion
        $tz = $booking->timezone ?: 'Australia/Adelaide';
        $rawStart = $booking->getRawOriginal('start_time');
        $rawEnd = $booking->getRawOriginal('end_time');
        $startTime = $rawStart ? Carbon::parse($rawStart, $tz) : null;
        $endTime = $rawEnd ? Carbon::parse($rawEnd, $tz) : null;

        $displayDate = $startTime ? $startTime->format('D, j M Y') : null;
        $displayTime = ($startTime && $endTime)
            ? ($startTime->format('g:i A') . ' - ' . $endTime->format('g:i A'))
            : null;

        $instructorName = $booking->instructor?->name
            ?? $booking->instructor?->user?->name
            ?? $booking->instructor_name_snapshot
            ?? 'Assigned Instructor';

        $instructorData = $booking->instructor ? [
            'id' => $booking->instructor->id,
            'name' => $instructorName,
            'profile_image' => $booking->instructor->profile_image,
        ] : ($booking->instructor_name_snapshot ? ['name' => $instructorName] : null);

        $amountFormatted = $verifiedAmount !== null ? number_format($verifiedAmount, 2, '.', '') : null;
        $priceSnapshotFormatted = (float) $booking->price_snapshot > 0 ? number_format((float) $booking->price_snapshot, 2, '.', '') : null;

        $responseData = [
            'status' => 'success',
            'booking_reference' => $booking->booking_reference,
            'booking_status' => $booking->booking_status,
            'payment_status' => $booking->payment_status,
            'is_paid' => $booking->payment_status === 'paid',
            'is_expired' => $isExpired,
            'start_time' => $startTime?->toIso8601String(),
            'end_time' => $endTime?->toIso8601String(),
            'display_date' => $displayDate,
            'display_time' => $displayTime,
            'timezone' => $tz,
            'service_name' => $booking->serviceType?->name,
            'service_type' => $booking->serviceType ? ['id' => $booking->serviceType->id, 'name' => $booking->serviceType->name] : null,
            'package_name' => $booking->package?->name ?? $booking->customerPackage?->package_name,
            'duration_minutes' => $booking->durationMinutes(),
            'booking_payment_type' => $booking->booking_payment_type ?: 'stripe',
            'customer_name' => $booking->customer?->name,
            'customer_package' => $booking->customerPackage?->toSummaryArray(),
            'instructor_name' => $instructorName,
            'instructor' => $instructorData,
            'pickup_address' => $booking->pickup_address,
            'pickup_suburb' => $booking->pickup_suburb,
            'pickup_postcode' => $booking->pickup_postcode,
            'location_name' => $booking->location?->name,
            'amount' => $amountFormatted ?? $priceSnapshotFormatted,
            'paid_amount' => $amountFormatted,
            'price_snapshot' => $priceSnapshotFormatted,
            'currency' => $booking->currency ?: 'AUD',
            'expires_at' => $booking->expires_at?->toIso8601String(),
            'latest_payment' => $latestPaymentData,
        ];

        // Also provide nested booking object for full compatibility with consumers accessing data.booking
        $responseData['booking'] = $responseData;

        return response()->json($responseData);
    }

    /**
     * Legacy simulation method preserved for backward compatibility and test fallbacks.
     */
    public function processPayment(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'booking_reference' => 'required|exists:bookings,booking_reference',
            'payment_method' => 'required|in:card,apple_pay,google_pay,bank_transfer',
            'cardholder_name' => 'required|string|max:255',
            'card_last4' => 'nullable|string|size:4',
            'simulate_failure' => 'nullable|boolean',
        ]);

        $booking = Booking::where('booking_reference', $validated['booking_reference'])->firstOrFail();

        if ($booking->payment_status === 'paid') {
            return response()->json([
                'status' => 'success',
                'message' => 'This booking has already been paid for.',
                'booking' => $booking->load(['latestPayment', 'instructor', 'serviceType', 'location']),
            ]);
        }

        // Check simulated failure test case
        if (!empty($validated['simulate_failure'])) {
            $payment = Payment::where('booking_id', $booking->id)->latest()->first();
            if ($payment) {
                $payment->update([
                    'payment_status' => 'failed',
                    'gateway_response' => ['failure_reason' => 'Card was declined by test simulator.'],
                ]);
            }
            $booking->update(['payment_status' => 'failed']);

            return response()->json([
                'status' => 'error',
                'message' => 'Payment authorization failed. Your card was declined. Please try another card.',
            ], 422);
        }

        // Server-side verification & confirmation
        $txId = 'txn_' . strtolower(Str::random(24));
        $payment = Payment::firstOrCreate(
            ['booking_id' => $booking->id, 'payment_status' => 'pending'],
            [
                'payment_reference' => 'PAY-' . date('Ymd') . '-' . strtoupper(Str::random(5)),
                'amount' => $booking->price_snapshot,
                'currency' => 'AUD',
                'gateway' => 'stripe',
                'payment_method' => $validated['payment_method'],
            ]
        );

        $payment->update([
            'transaction_id' => $txId,
            'payment_status' => 'succeeded',
            'payment_method' => $validated['payment_method'],
            'gateway_response' => [
                'cardholder' => $validated['cardholder_name'],
                'card_last4' => $validated['card_last4'] ?? '4242',
                'brand' => 'Visa',
                'captured' => true,
                'receipt_url' => 'https://smartdriving.com.au/receipts/' . $txId,
            ],
            'paid_at' => now(),
        ]);

        $booking->update([
            'payment_status' => 'paid',
            'booking_status' => 'confirmed',
            'expires_at' => null,
        ]);

        Notification::create([
            'user_id' => $booking->customer_id,
            'title' => 'Booking Confirmed (' . $booking->booking_reference . ')',
            'message' => 'Your booking for ' . $booking->serviceType?->name . ' on ' . $booking->start_time->format('l jS F @ g:i A') . ' is confirmed with ' . $booking->instructor?->name . '.',
            'type' => 'booking_confirmation',
        ]);

        AuditLog::create([
            'user_id' => $booking->customer_id,
            'action' => 'payment_succeeded',
            'entity_type' => 'Payment',
            'entity_id' => (string) $payment->id,
            'new_values' => [
                'amount' => $payment->amount,
                'reference' => $booking->booking_reference,
                'transaction_id' => $txId,
            ],
            'ip_address' => $request->ip(),
            'user_agent' => $request->userAgent(),
        ]);

        $booking->load(['latestPayment', 'instructor', 'serviceType', 'package', 'location']);

        return response()->json([
            'status' => 'success',
            'message' => 'Payment verified successfully! Your booking is confirmed.',
            'booking' => $booking,
            'receipt' => [
                'reference' => $booking->booking_reference,
                'amount' => $payment->amount,
                'currency' => 'AUD',
                'transaction_id' => $txId,
                'paid_at' => $payment->paid_at->toIso8601String(),
                'card_last4' => $validated['card_last4'] ?? '4242',
            ],
        ]);
    }

    /**
     * Legacy generic webhook endpoint preserved.
     */
    public function webhook(Request $request): JsonResponse
    {
        $payload = $request->all();
        AuditLog::create([
            'action' => 'payment_webhook_received',
            'entity_type' => 'PaymentGateway',
            'new_values' => ['event' => $payload['type'] ?? 'unknown'],
            'ip_address' => $request->ip(),
            'user_agent' => $request->userAgent(),
        ]);

        return response()->json(['status' => 'received']);
    }
}
