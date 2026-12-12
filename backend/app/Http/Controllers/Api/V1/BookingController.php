<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\AuditLog;
use App\Models\Booking;
use App\Models\BookingItem;
use App\Models\CustomerPackage;
use App\Models\CustomerProfile;
use App\Models\Instructor;
use App\Models\LessonPackage;
use App\Models\Location;
use App\Models\Notification;
use App\Models\Payment;
use App\Models\ServiceType;
use App\Models\Setting;
use App\Models\User;
use App\Services\BookingEmailService;
use App\Services\CalendarAvailabilityService;
use App\Services\CalendarSyncService;
use App\Services\GoogleCalendarService;
use App\Services\PackageCreditService;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;

class BookingController extends Controller
{
    /**
     * Calculate server-side subtotal, discounts, package credits, and total payable.
     */
    public function calculatePrice(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'service_type_id' => 'required|exists:service_types,id',
            'instructor_id' => 'required|exists:instructors,id',
            'package_id' => ['nullable', 'bail', 'integer', LessonPackage::bookableRule()],
            'customer_package_id' => 'nullable|integer|exists:customer_packages,id',
            'duration_minutes' => 'nullable|integer|min:15|max:360',
            'vort_add_ons' => 'sometimes|array|list|max:3',
            'vort_add_ons.*' => ['required', 'string', 'distinct', \Illuminate\Validation\Rule::in(array_keys(config('booking.vort_add_ons', [])))],
        ]);

        $service = ServiceType::findOrFail($validated['service_type_id']);
        $instructor = Instructor::findOrFail($validated['instructor_id']);
        $package = !empty($validated['package_id']) ? LessonPackage::find($validated['package_id']) : null;
        $user = $request->user('sanctum') ?? $request->user();
        $customerPackage = null;
        if (!empty($validated['customer_package_id'])) {
            abort_unless($user && $user->isCustomer(), 403, 'Sign in to use your package credits.');
            $customerPackage = CustomerPackage::where('customer_id', $user->id)->findOrFail($validated['customer_package_id']);
        }

        $items = [];
        $subtotal = 0.0;
        $discount = 0.0;
        $total = 0.0;
        $paymentMode = 'stripe';
        $creditsUsedMinutes = 0;

        if ($customerPackage) {
            $lessonMinutes = max(60, (int) ($validated['duration_minutes'] ?? $customerPackage->default_lesson_minutes ?? 60));
            abort_unless($customerPackage->isUsable($lessonMinutes), 422, 'Insufficient credits remaining on the selected package.');
            $paymentMode = 'package_credit';
            $creditsUsedMinutes = $lessonMinutes;
            $subtotal = 0.0;
            $total = 0.0;
            $items[] = [
                'type' => 'package_credit',
                'description' => "{$customerPackage->package_name} — Credit Booking (" . round($lessonMinutes / 60, 2) . ' hrs)',
                'quantity' => 1,
                'unit_price' => '0.00',
                'total_price' => '0.00',
            ];
        } elseif ($package) {
            $original = (float) ($package->original_price ?: $package->current_price);
            $current = (float) $package->current_price;
            $subtotal = max($original, $current);
            $discount = max(0.0, round($subtotal - $current, 2));
            $total = $current;
            $firstMins = (int) ($validated['duration_minutes'] ?? 60);
            $items[] = [
                'type' => 'package',
                'description' => "{$package->name} ({$package->lesson_hours} hrs total; first lesson " . round($firstMins / 60, 2) . ' hrs)',
                'quantity' => 1,
                'unit_price' => number_format($subtotal, 2, '.', ''),
                'total_price' => number_format($current, 2, '.', ''),
            ];
        } else {
            $unitPrice = (float) $service->default_price;
            $subtotal = $unitPrice;
            $total = $unitPrice;
            $items[] = [
                'type' => 'service',
                'description' => $service->name . ' with ' . $instructor->name,
                'quantity' => 1,
                'unit_price' => number_format($unitPrice, 2, '.', ''),
                'total_price' => number_format($unitPrice, 2, '.', ''),
            ];
        }

        if ($paymentMode === 'stripe' && !$service->is_test && !empty($validated['vort_add_ons'])) {
            $catalog = config('booking.vort_add_ons', []);
            foreach ($validated['vort_add_ons'] as $key) {
                if (isset($catalog[$key])) {
                    $addOnPrice = round(((int) $catalog[$key]['price_cents']) / 100, 2);
                    $subtotal += $addOnPrice;
                    $total += $addOnPrice;
                    $items[] = [
                        'type' => 'add_on',
                        'description' => $catalog[$key]['name'],
                        'quantity' => 1,
                        'unit_price' => number_format($addOnPrice, 2, '.', ''),
                        'total_price' => number_format($addOnPrice, 2, '.', ''),
                    ];
                }
            }
        }

        return response()->json([
            'status' => 'success',
            'currency' => 'AUD',
            'payment_mode' => $paymentMode,
            'credits_to_reserve_minutes' => $creditsUsedMinutes,
            'subtotal' => number_format($subtotal, 2, '.', ''),
            'discount_amount' => number_format($discount, 2, '.', ''),
            'total_amount' => number_format($total, 2, '.', ''),
            'items' => $items,
        ]);
    }

    /**
     * Book and immediately confirm an additional lesson using an existing CustomerPackage credit balance.
     */
    public function bookWithPackageCredits(
        Request $request,
        PackageCreditService $creditService,
        CalendarAvailabilityService $availability,
        CalendarSyncService $sync,
        BookingEmailService $emailService
    ): JsonResponse {
        $user = $request->user();
        abort_unless($user && $user->isCustomer(), 403, 'Only authenticated customers can book with package credits.');

        $validated = $request->validate([
            'customer_package_id' => 'required|integer|exists:customer_packages,id',
            'service_type_id' => 'required|exists:service_types,id',
            'instructor_id' => 'required|exists:instructors,id',
            'location_id' => ['required', 'bail', 'integer', Location::activeRule()],
            'start_time' => 'required|date',
            'duration_minutes' => 'required|integer|min:30|max:240',
            'pickup_address' => 'required|string|max:255',
            'pickup_suburb' => 'nullable|string|max:120',
            'pickup_postcode' => 'nullable|string|max:16',
            'pickup_latitude' => 'nullable|numeric',
            'pickup_longitude' => 'nullable|numeric',
            'notes' => 'nullable|string|max:1000',
        ]);

        $tz = config('google_calendar.timezone', 'Australia/Adelaide');
        $startTime = Carbon::parse($validated['start_time'], $tz);
        $durationMinutes = (int) $validated['duration_minutes'];
        $endTime = $startTime->copy()->addMinutes($durationMinutes);

        abort_if($startTime->lte(Carbon::now($tz)), 422, 'Appointment start time must be in the future.');

        $booking = DB::transaction(function () use ($user, $validated, $startTime, $endTime, $durationMinutes, $tz, $creditService, $availability, $request) {
            $instructor = Instructor::whereNull('admin_deleted_at')->whereKey($validated['instructor_id'])->lockForUpdate()->firstOrFail();
            abort_unless($instructor->isApproved(), 422, 'The selected instructor or examiner is currently unavailable.');

            $service = ServiceType::whereNull('admin_deleted_at')->where('is_active', true)->findOrFail($validated['service_type_id']);
            abort_if((bool) $instructor->is_examiner !== (bool) $service->is_test, 422, 'Selected provider does not conduct this service type.');
            abort_unless($instructor->locations()->where('locations.id', $validated['location_id'])->exists(), 422, 'Selected instructor does not service this location.');

            $customerPkg = CustomerPackage::whereKey($validated['customer_package_id'])->lockForUpdate()->firstOrFail();
            abort_unless((int) $customerPkg->customer_id === (int) $user->id, 403, 'You do not own this package.');
            abort_unless($customerPkg->isUsable($durationMinutes), 422, 'Insufficient package credits remaining for this lesson duration.');

            $availabilityCheck = $availability->isSlotAvailableForBooking($instructor, $startTime, $endTime, null, true);
            abort_unless($availabilityCheck['available'], $availabilityCheck['http_status'] ?? 422, $availabilityCheck['message'] ?: 'The selected slot is no longer available.');

            $conflictingBooking = Booking::where('instructor_id', $instructor->id)
                ->where(function ($q) use ($tz) {
                    $q->whereIn('booking_status', ['confirmed', 'in_progress'])
                      ->orWhere(function ($pendingQ) use ($tz) {
                          $pendingQ->where('booking_status', 'pending')
                                   ->where(fn ($expQ) => $expQ->whereNull('expires_at')->orWhere('expires_at', '>', Carbon::now($tz)));
                      });
                })
                ->where('start_time', '<', $endTime)
                ->where('end_time', '>', $startTime)
                ->lockForUpdate()
                ->first();

            abort_if($conflictingBooking !== null, 422, 'The selected appointment slot has just been reserved. Please choose another time.');

            $reference = 'SMD-' . date('Ymd') . '-' . strtoupper(Str::random(4));

            $created = Booking::create([
                'booking_reference' => $reference,
                'customer_id' => $user->id,
                'instructor_id' => $instructor->id,
                'service_type_id' => $service->id,
                'package_id' => $customerPkg->package_id,
                'customer_package_id' => $customerPkg->id,
                'location_id' => $validated['location_id'],
                'start_time' => $startTime,
                'end_time' => $endTime,
                'lesson_duration_minutes' => $durationMinutes,
                'package_credits_used_minutes' => 0,
                'timezone' => 'Australia/Adelaide',
                'booking_status' => 'confirmed',
                'price_snapshot' => 0.00,
                'currency' => 'AUD',
                'payment_status' => 'paid',
                'booking_payment_type' => 'package_credit',
                'expires_at' => null,
                'pickup_address' => $validated['pickup_address'],
                'pickup_suburb' => $validated['pickup_suburb'] ?? null,
                'pickup_postcode' => $validated['pickup_postcode'] ?? null,
                'pickup_latitude' => $validated['pickup_latitude'] ?? null,
                'pickup_longitude' => $validated['pickup_longitude'] ?? null,
                'notes' => $validated['notes'] ?? null,
            ]);

            BookingItem::create([
                'booking_id' => $created->id,
                'item_type' => 'package_credit',
                'description' => "{$customerPkg->package_name} — Lesson (" . round($durationMinutes / 60, 2) . ' hrs credit)',
                'quantity' => 1,
                'unit_price' => 0.00,
                'total_price' => 0.00,
            ]);

            $creditService->reserveCreditsForBooking($customerPkg, $created, $durationMinutes, $user->id);

            Notification::create([
                'user_id' => $user->id,
                'title' => "Lesson Confirmed ({$reference})",
                'message' => "Your {$durationMinutes}-minute lesson on " . $startTime->format('l jS F @ g:i A') . " with {$instructor->name} is confirmed using your package credits.",
                'type' => 'booking_confirmation',
            ]);

            AuditLog::create([
                'user_id' => $user->id,
                'action' => 'booking_confirmed_with_package_credits',
                'entity_type' => 'Booking',
                'entity_id' => (string) $created->id,
                'new_values' => [
                    'reference' => $reference,
                    'customer_package_id' => $customerPkg->id,
                    'credits_reserved_minutes' => $durationMinutes,
                ],
                'ip_address' => $request->ip(),
                'user_agent' => $request->userAgent(),
            ]);

            return $created;
        });

        // Fault-isolated Google Calendar sync & idempotent transactional emails
        if ($booking->instructor?->hasGoogleCalendarConnected()) {
            $sync->syncConfirmedBooking($booking);
            if ($booking->fresh()?->google_sync_status === 'failed') {
                \App\Jobs\SyncBookingToGoogleCalendarJob::dispatch($booking->id);
            }
        }

        $emailService->sendConfirmedBookingEmails($booking);

        $booking->load(['customer', 'instructor', 'serviceType', 'package', 'customerPackage', 'location']);

        return response()->json([
            'status' => 'success',
            'message' => 'Your lesson has been booked and confirmed using your package credits.',
            'booking_reference' => $booking->booking_reference,
            'booking' => $booking,
        ], 201);
    }

    /**
     * Create a booking with atomic double-booking prevention.
     */
    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'service_type_id' => 'required|exists:service_types,id',
            'instructor_id' => 'required|exists:instructors,id',
            'location_id' => ['required', 'bail', 'integer', Location::activeRule()],
            'package_id' => ['nullable', 'bail', 'integer', LessonPackage::bookableRule()],
            'start_time' => 'required|date',
            'end_time' => 'required|date|after:start_time',
            'pickup_address' => 'nullable|string|max:255',
            'notes' => 'nullable|string|max:1000',
            // Customer details (for guest or update)
            'customer_name' => 'required|string|max:255',
            'customer_email' => 'required|email|max:255',
            'customer_phone' => 'required|string|max:25',
            'licence_number' => 'nullable|string|max:50',
            'licence_type' => 'nullable|string|in:learner,provisional_1,provisional_2,full,international',
        ]);

        $tz = config('google_calendar.timezone', 'Australia/Adelaide');
        $startTime = Carbon::parse($validated['start_time'], $tz);
        $endTime = Carbon::parse($validated['end_time'], $tz);

        abort_if($startTime->lte(Carbon::now($tz)), 422, 'Appointment start time must be in the future.');

        // Execute in database transaction with row locking
        $booking = DB::transaction(function () use ($request, $validated, $startTime, $endTime, $tz) {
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

            $requiredMinutes = max(15, (int) ($service->default_duration_minutes ?? 60));
            abort_if(
                $startTime->diffInMinutes($endTime) < $requiredMinutes,
                422,
                "Selected slot duration must be at least {$requiredMinutes} minutes."
            );

            $availabilityCheck = app(CalendarAvailabilityService::class)->isSlotAvailableForBooking($instructor, $startTime, $endTime);
            if (!$availabilityCheck['available']) {
                abort($availabilityCheck['http_status'] ?? 422, $availabilityCheck['message'] ?: 'The selected appointment slot is no longer available.');
            }

            // 1. Double booking lock & verification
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
                    $query->where(function ($q) use ($startTime, $endTime) {
                        $q->where('start_time', '<', $endTime)
                          ->where('end_time', '>', $startTime);
                    });
                })
                ->lockForUpdate()
                ->first();

            if ($conflictingBooking) {
                abort(422, 'The selected appointment slot has just been reserved by another customer. Please choose another time slot.');
            }

            // 2. Resolve customer user
            $user = $request->user();
            if (!$user) {
                // Find or create customer
                $user = User::firstOrCreate(
                    ['email' => $validated['customer_email']],
                    [
                        'name' => $validated['customer_name'],
                        'phone' => $validated['customer_phone'],
                        'password' => Hash::make(Str::random(16)),
                        'role' => 'customer',
                        'is_active' => true,
                    ]
                );

                CustomerProfile::firstOrCreate(
                    ['user_id' => $user->id],
                    [
                        'licence_number' => $validated['licence_number'] ?? null,
                        'licence_type' => $validated['licence_type'] ?? 'learner',
                        'licence_state' => 'SA',
                        'address' => $validated['pickup_address'] ?? null,
                    ]
                );
            }

            // 3. Compute price snapshot
            $package = !empty($validated['package_id']) ? LessonPackage::find($validated['package_id']) : null;

            if ($package) {
                $finalPrice = (float) $package->current_price;
                $itemDesc = $package->name . ' (' . $package->lesson_hours . ' Hours)';
                $itemType = 'package';
            } else {
                $durationHours = $startTime->diffInMinutes($endTime) / 60;
                $finalPrice = (float) $service->default_price;
                $itemDesc = $service->name . ' (' . round($durationHours, 1) . ' hrs)';
                $itemType = 'lesson';
            }

            // 4. Generate reference & record booking
            $reference = 'SMD-' . date('Ymd') . '-' . strtoupper(Str::random(4));

            $booking = Booking::create([
                'booking_reference' => $reference,
                'customer_id' => $user->id,
                'instructor_id' => $instructor->id,
                'service_type_id' => $service->id,
                'package_id' => $package?->id,
                'location_id' => $validated['location_id'],
                'start_time' => $startTime,
                'end_time' => $endTime,
                'timezone' => 'Australia/Adelaide',
                'booking_status' => 'pending',
                'price_snapshot' => $finalPrice,
                'currency' => 'AUD',
                'payment_status' => 'pending',
                'pickup_address' => $validated['pickup_address'] ?? Location::findOrFail($validated['location_id'])->name,
                'notes' => $validated['notes'] ?? null,
            ]);

            // 5. Booking items
            BookingItem::create([
                'booking_id' => $booking->id,
                'item_type' => $itemType,
                'description' => $itemDesc,
                'quantity' => 1,
                'unit_price' => $finalPrice,
                'total_price' => $finalPrice,
            ]);

            // 6. Payment record in pending state
            $paymentRef = 'PAY-' . date('Ymd') . '-' . strtoupper(Str::random(5));
            Payment::create([
                'booking_id' => $booking->id,
                'payment_reference' => $paymentRef,
                'gateway' => 'stripe_simulation',
                'amount' => $finalPrice,
                'currency' => 'AUD',
                'payment_status' => 'pending',
                'payment_method' => 'card',
            ]);

            // 7. Audit log
            AuditLog::create([
                'user_id' => $user->id,
                'action' => 'booking_created',
                'entity_type' => 'Booking',
                'entity_id' => (string) $booking->id,
                'new_values' => [
                    'reference' => $reference,
                    'amount' => $finalPrice,
                    'instructor' => $instructor->name,
                    'service' => $service->name,
                ],
                'ip_address' => $request->ip(),
                'user_agent' => $request->userAgent(),
            ]);

            return $booking;
        });

        $booking->load(['customer', 'instructor', 'serviceType', 'package', 'location', 'latestPayment']);

        return response()->json([
            'status' => 'success',
            'message' => 'Slot held successfully. Proceed to payment.',
            'booking' => $booking,
        ], 201);
    }

    /**
     * Show booking details by reference.
     */
    public function show(string $reference): JsonResponse
    {
        $booking = Booking::where('booking_reference', $reference)
            ->with(['customer', 'instructor', 'serviceType', 'package', 'location', 'items', 'payments'])
            ->firstOrFail();

        return response()->json([
            'status' => 'success',
            'booking' => $booking,
        ]);
    }

    /**
     * Customer bookings list.
     */
    public function customerBookings(Request $request): JsonResponse
    {
        $user = $request->user();
        $query = Booking::where('customer_id', $user->id)
            ->with(['instructor', 'serviceType', 'package', 'location', 'latestPayment']);

        if ($request->input('tab') === 'upcoming') {
            $query->where('start_time', '>=', now())
                  ->whereIn('booking_status', ['confirmed', 'pending']);
        } elseif ($request->input('tab') === 'past') {
            $query->where(function ($q) {
                $q->where('start_time', '<', now())
                  ->orWhereIn('booking_status', ['completed', 'cancelled']);
            });
        }

        $bookings = $query->orderBy('start_time', 'desc')
            ->paginate(10);

        return response()->json([
            'status' => 'success',
            'data' => $bookings,
        ]);
    }

    /**
     * Cancel booking and release eligible package credits under the cancellation policy.
     */
    public function cancel(Request $request, int $id, PackageCreditService $creditService): JsonResponse
    {
        $user = $request->user();
        $booking = Booking::findOrFail($id);

        if (!$user->isAdmin() && $booking->customer_id !== $user->id) {
            return response()->json(['status' => 'error', 'message' => 'Unauthorized'], 403);
        }

        if ($booking->booking_status === 'cancelled') {
            return response()->json([
                'status' => 'success',
                'message' => 'Booking is already cancelled.',
                'booking' => $booking,
            ]);
        }

        $validated = $request->validate([
            'reason' => 'required|string|max:500',
        ]);

        $eligibleForRelease = $user->isAdmin() ? true : $creditService->isEligibleForCreditRelease($booking);

        DB::transaction(function () use ($booking, $validated, $user, $request, $creditService, $eligibleForRelease) {
            $locked = Booking::whereKey($booking->id)->lockForUpdate()->firstOrFail();

            $locked->update([
                'booking_status' => 'cancelled',
                'cancelled_at' => now(),
                'cancellation_reason' => $validated['reason'],
            ]);

            if (!empty($locked->customer_package_id) && (int) $locked->package_credits_used_minutes > 0) {
                $creditService->releaseCreditsForCancelledBooking($locked, $eligibleForRelease, $user->id, $validated['reason']);
            }

            AuditLog::create([
                'user_id' => $user->id,
                'action' => 'booking_cancelled',
                'entity_type' => 'Booking',
                'entity_id' => (string) $locked->id,
                'new_values' => [
                    'reason' => $validated['reason'],
                    'credits_released' => $eligibleForRelease && (int) $locked->package_credits_used_minutes > 0,
                ],
                'ip_address' => $request->ip(),
                'user_agent' => $request->userAgent(),
            ]);
        });

        app(CalendarSyncService::class)->cancelBookingEvent($booking->fresh());

        return response()->json([
            'status' => 'success',
            'message' => $booking->customer_package_id
                ? ($eligibleForRelease
                    ? 'Booking cancelled and reserved package credits have been restored.'
                    : 'Booking cancelled. Under the notice policy, late-cancellation credits were not refunded.')
                : 'Booking has been cancelled.',
            'booking' => $booking->fresh('customerPackage'),
        ]);
    }
}

