<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Controller;
use App\Models\AuditLog;
use App\Models\Booking;
use App\Models\Instructor;
use App\Models\Location;
use App\Services\CalendarAvailabilityService;
use App\Services\CalendarSyncService;
use App\Services\PackageCreditService;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class AdminBookingController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $request->validate([
            'type' => 'nullable|in:lesson,vort',
            'location_id' => 'nullable|integer|exists:locations,id',
            'tab' => 'nullable|in:upcoming,pending,history,all',
            'per_page' => 'nullable|integer|min:5|max:100',
            'start_from' => 'nullable|date',
            'start_to' => 'nullable|date',
        ]);

        $baseQuery = Booking::whereNull('admin_deleted_at');

        if ($request->filled('type')) {
            $baseQuery->whereHas('serviceType', fn ($service) => $service->where('is_test', $request->input('type') === 'vort'));
        }

        if ($request->filled('location_id')) {
            $baseQuery->where('location_id', $request->input('location_id'));
        }

        if ($request->filled('instructor_id')) {
            $baseQuery->where('instructor_id', $request->input('instructor_id'));
        }

        if ($request->filled('search')) {
            $search = $request->input('search');
            $baseQuery->where(function ($q) use ($search) {
                $q->where('booking_reference', 'like', "%{$search}%")
                  ->orWhere('pickup_address', 'like', "%{$search}%")
                  ->orWhereHas('customer', function ($cq) use ($search) {
                      $cq->where('name', 'like', "%{$search}%")
                         ->orWhere('email', 'like', "%{$search}%")
                         ->orWhere('phone', 'like', "%{$search}%");
                  });
            });
        }

        $now = now();
        $tabCounts = [
            'upcoming' => (clone $baseQuery)
                ->where('start_time', '>=', $now)
                ->whereNotIn('booking_status', ['cancelled', 'completed', 'pending'])
                ->count(),
            'pending' => (clone $baseQuery)
                ->where('booking_status', 'pending')
                ->count(),
            'history' => (clone $baseQuery)
                ->where(function ($q) use ($now) {
                    $q->whereIn('booking_status', ['completed', 'cancelled'])
                      ->orWhere(function ($past) use ($now) {
                          $past->where('start_time', '<', $now)
                               ->where('booking_status', '!=', 'pending');
                      });
                })
                ->count(),
            'total' => (clone $baseQuery)->count(),
        ];

        $query = (clone $baseQuery)->with([
            'customer.customerPackages',
            'instructor',
            'serviceType',
            'package',
            'customerPackage',
            'location',
            'latestPayment',
            'emailLogs',
        ]);

        if ($request->filled('status')) {
            $query->where('booking_status', $request->input('status'));
        }

        $tab = $request->input('tab', 'all');
        if ($tab === 'upcoming') {
            $query->where('start_time', '>=', $now)
                ->whereNotIn('booking_status', ['cancelled', 'completed', 'pending'])
                ->orderBy('start_time')
                ->orderBy('id');
        } elseif ($tab === 'pending') {
            $query->where('booking_status', 'pending')
                ->orderByDesc('created_at')
                ->orderByDesc('id');
        } elseif ($tab === 'history') {
            $query->where(function ($q) use ($now) {
                $q->whereIn('booking_status', ['completed', 'cancelled'])
                  ->orWhere(function ($past) use ($now) {
                      $past->where('start_time', '<', $now)
                           ->where('booking_status', '!=', 'pending');
                  });
            })->orderByDesc('start_time')->orderByDesc('id');
        } else {
            $query->orderByDesc('start_time')->orderByDesc('id');
        }

        if ($request->filled('start_from')) {
            $query->where('start_time', '>=', Carbon::parse($request->input('start_from'))->startOfDay());
        }
        if ($request->filled('start_to')) {
            $query->where('start_time', '<=', Carbon::parse($request->input('start_to'))->endOfDay());
        }

        $perPage = (int) $request->input('per_page', 15);
        $bookings = $query->paginate($perPage);

        // Batch compute learner stats for crisp LicenceMate badges
        $customerIds = $bookings->getCollection()
            ->pluck('customer_id')
            ->filter()
            ->unique()
            ->values();

        if ($customerIds->isNotEmpty()) {
            $upcomingMap = Booking::whereNull('admin_deleted_at')
                ->whereIn('customer_id', $customerIds)
                ->where('start_time', '>=', $now)
                ->whereNotIn('booking_status', ['cancelled', 'completed'])
                ->selectRaw('customer_id, COUNT(*) as cnt')
                ->groupBy('customer_id')
                ->pluck('cnt', 'customer_id');

            $totalMap = Booking::whereNull('admin_deleted_at')
                ->whereIn('customer_id', $customerIds)
                ->where('booking_status', '!=', 'cancelled')
                ->selectRaw('customer_id, COUNT(*) as cnt')
                ->groupBy('customer_id')
                ->pluck('cnt', 'customer_id');

            $bookings->getCollection()->transform(function (Booking $b) use ($upcomingMap, $totalMap) {
                $cid = $b->customer_id;
                $pkgs = $b->customer?->customerPackages ?? collect();
                $remainingMins = (int) $pkgs->sum(fn ($p) => $p->remainingMinutes());
                $totalBookings = (int) ($totalMap[$cid] ?? 0);

                $b->setAttribute('learner_meta', [
                    'upcoming_bookings_count' => (int) ($upcomingMap[$cid] ?? 0),
                    'total_bookings_count' => $totalBookings,
                    'remaining_hours' => round($remainingMins / 60, 1),
                    'is_first_lesson' => $totalBookings <= 1,
                ]);
                return $b;
            });
        }

        return response()->json([
            'status' => 'success',
            'data' => $bookings,
            'tab_counts' => $tabCounts,
        ]);
    }

    public function show(int $id): JsonResponse
    {
        $booking = Booking::with([
            'customer.customerProfile',
            'instructor',
            'serviceType',
            'package',
            'customerPackage.transactions.actor',
            'location',
            'items',
            'payments.refunds',
            'emailLogs',
        ])->findOrFail($id);

        return response()->json([
            'status' => 'success',
            'data' => $booking,
        ]);
    }

    public function destroySelected(Request $request): JsonResponse
    {
        $ids = $request->validate([
            'booking_ids' => 'required|array|min:1|max:15',
            'booking_ids.*' => 'required|integer|distinct',
        ])['booking_ids'];

        $deleted = DB::transaction(function () use ($request, $ids) {
            $bookings = Booking::whereKey($ids)->orderBy('id')->lockForUpdate()->get();
            abort_if($bookings->count() !== count($ids), 409, 'The selected bookings changed. Refresh the list and select them again.');

            foreach ($bookings as $booking) {
                if ($booking->admin_deleted_at !== null) {
                    continue;
                }

                AuditLog::create([
                    'user_id' => $request->user()->id,
                    'action' => 'admin_archived_booking',
                    'entity_type' => 'Booking',
                    'entity_id' => (string) $booking->id,
                    'old_values' => $booking->only(['booking_reference', 'booking_status', 'payment_status']),
                    'ip_address' => $request->ip(),
                    'user_agent' => $request->userAgent(),
                ]);
                $booking->admin_deleted_at = now();
                $booking->save();
            }

            return $bookings->count();
        });

        return response()->json(['status' => 'success', 'deleted_count' => $deleted]);
    }

    public function updateLocation(Request $request, int $id): JsonResponse
    {
        $validated = $request->validate([
            'location_id' => 'required_without:new_location|prohibits:new_location|nullable|integer|exists:locations,id',
            'new_location' => 'required_without:location_id|array:name,postcode,state,is_test_centre,test_centre_name',
            'new_location.name' => 'required_with:new_location|string|max:255',
            'new_location.postcode' => 'required_with:new_location|string|max:10',
            'new_location.state' => 'required_with:new_location|string|max:10',
            'new_location.is_test_centre' => 'required_with:new_location|boolean',
            'new_location.test_centre_name' => 'nullable|string|max:255',
            'pickup_address' => 'nullable|string|max:500',
        ]);

        DB::transaction(function () use ($request, $id, $validated) {
            $booking = Booking::whereKey($id)->lockForUpdate()->firstOrFail();
            $old = $booking->only(['location_id', 'pickup_address']);
            $locationId = $validated['location_id'] ?? Location::firstOrCreate($validated['new_location'], ['is_active' => true])->id;

            $booking->update(['location_id' => $locationId] + array_intersect_key($validated, ['pickup_address' => true]));

            AuditLog::create([
                'user_id' => $request->user()->id,
                'action' => 'admin_updated_booking_location',
                'entity_type' => 'Booking',
                'entity_id' => (string) $booking->id,
                'old_values' => $old,
                'new_values' => $booking->only(['location_id', 'pickup_address']),
                'ip_address' => $request->ip(),
                'user_agent' => $request->userAgent(),
            ]);
        });

        return response()->json(['status' => 'success', 'message' => 'Booking location updated.']);
    }

    public function updateStatus(Request $request, int $id): JsonResponse
    {
        $validated = $request->validate([
            'booking_status' => 'required|in:pending,confirmed,in_progress,completed,cancelled',
            'notes' => 'nullable|string',
            'cancellation_reason' => 'nullable|string',
        ]);

        $instructorId = Booking::findOrFail($id)->instructor_id;
        [$booking, $oldStatus] = DB::transaction(function () use ($request, $id, $validated, $instructorId) {
            // The public checkout and reschedule flows acquire the same provider lock.
            $instructor = $instructorId === null ? null : Instructor::whereKey($instructorId)->lockForUpdate()->first();
            $booking = Booking::whereKey($id)->lockForUpdate()->firstOrFail();
            abort_if($booking->instructor_id !== $instructorId, 409, 'The assigned provider changed. Reload the booking and try again.');

            $oldStatus = $booking->booking_status;
            $newStatus = $validated['booking_status'];
            if ($oldStatus !== $newStatus && in_array($newStatus, ['pending', 'confirmed', 'in_progress'], true)) {
                abort_if(!$instructor, 422, 'Assign an instructor or examiner before reserving this booking.');
                $tz = $booking->timezone ?: config('google_calendar.timezone', 'Australia/Adelaide');
                $start = Carbon::parse($booking->getRawOriginal('start_time'), $tz);
                $end = Carbon::parse($booking->getRawOriginal('end_time'), $tz);
                $availability = app(CalendarAvailabilityService::class)->isSlotAvailableForBooking(
                    $instructor, $start, $end, $booking->id, false
                );
                abort_unless($availability['available'], $availability['http_status'] ?? 422,
                    $availability['message'] ?: 'The selected time conflicts with another booking.');
            }

            $booking->booking_status = $newStatus;
            if ($newStatus === 'cancelled' && empty($booking->cancelled_at)) {
                $booking->cancelled_at = now();
                $booking->cancellation_reason = $validated['cancellation_reason'] ?? 'Cancelled by administrator.';
            }
            if (!empty($validated['notes'])) {
                $booking->notes = $validated['notes'];
            }
            $booking->save();

            AuditLog::create([
                'user_id' => $request->user()->id,
                'action' => 'admin_updated_booking_status',
                'entity_type' => 'Booking',
                'entity_id' => (string) $booking->id,
                'old_values' => ['status' => $oldStatus],
                'new_values' => ['status' => $booking->booking_status],
                'ip_address' => $request->ip(),
                'user_agent' => $request->userAgent(),
            ]);

            return [$booking, $oldStatus];
        });

        if ($booking->booking_status === 'completed' && !empty($booking->customer_package_id)) {
            app(PackageCreditService::class)->consumeCreditsForCompletedBooking($booking, $request->user()->id);
        } elseif ($booking->booking_status === 'cancelled') {
            if (!empty($booking->customer_package_id)) {
                app(PackageCreditService::class)->releaseCreditsForCancelledBooking(
                    $booking,
                    true,
                    $request->user()->id,
                    $booking->cancellation_reason ?? 'Cancelled by administrator.'
                );
            }
            app(CalendarSyncService::class)->cancelBookingEvent($booking->fresh());
        } elseif ($oldStatus !== 'confirmed' && $booking->booking_status === 'confirmed' && $booking->payment_status === 'paid') {
            app(CalendarSyncService::class)->syncConfirmedBooking($booking->fresh());
        }

        return response()->json([
            'status' => 'success',
            'message' => 'Booking status updated successfully.',
            'booking' => $booking->load(['latestPayment', 'customer', 'customerPackage']),
        ]);
    }

    public function reschedule(Request $request, int $id): JsonResponse
    {
        $booking = Booking::findOrFail($id);

        $validated = $request->validate([
            'start_time' => 'required|date',
            'end_time' => 'required|date|after:start_time',
            'instructor_id' => 'nullable|exists:instructors,id',
        ]);

        $tz = config('google_calendar.timezone', 'Australia/Adelaide');
        $startTime = Carbon::parse($validated['start_time'], $tz);
        $endTime = Carbon::parse($validated['end_time'], $tz);
        abort_if($startTime->lte(Carbon::now($tz)), 422, 'Rescheduled start time must be in the future.');

        $previousInstructorId = $booking->instructor_id ? (int) $booking->instructor_id : null;
        $instructorId = $validated['instructor_id'] ?? $booking->instructor_id;
        abort_if($instructorId === null, 422, 'Select an instructor or examiner before rescheduling this booking.');

        DB::transaction(function () use ($booking, $instructorId, $startTime, $endTime) {
            $instructor = Instructor::whereKey($instructorId)->lockForUpdate()->firstOrFail();

            $availabilityCheck = app(CalendarAvailabilityService::class)->isSlotAvailableForBooking(
                $instructor,
                $startTime,
                $endTime,
                $booking->id,
                false
            );
            abort_if(!$availabilityCheck['available'], $availabilityCheck['http_status'] ?? 422, $availabilityCheck['message'] ?: 'Cannot reschedule: selected slot conflicts.');

            // Check conflicts
            $conflict = Booking::where('instructor_id', $instructorId)
                ->where('id', '!=', $booking->id)
                ->whereIn('booking_status', ['confirmed', 'pending', 'in_progress'])
                ->where(function ($q) use ($startTime, $endTime) {
                    $q->where('start_time', '<', $endTime)
                      ->where('end_time', '>', $startTime);
                })
                ->lockForUpdate()
                ->first();

            if ($conflict) {
                abort(422, 'Cannot reschedule: selected slot conflicts with another booking.');
            }

            $booking->update([
                'instructor_id' => $instructorId,
                'start_time' => $startTime,
                'end_time' => $endTime,
            ]);
        });

        app(CalendarSyncService::class)->updateBookingEvent($booking->fresh(), $previousInstructorId);

        return response()->json([
            'status' => 'success',
            'message' => 'Booking rescheduled successfully.',
            'booking' => $booking->load(['instructor', 'customer']),
        ]);
    }
}

