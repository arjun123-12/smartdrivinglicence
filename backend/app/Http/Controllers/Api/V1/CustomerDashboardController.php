<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\Booking;
use App\Models\CustomerPackage;
use App\Models\Payment;
use App\Models\Setting;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class CustomerDashboardController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $user = $request->user();
        $user->load('customerProfile');
        $tz = config('google_calendar.timezone', 'Australia/Adelaide');
        $now = Carbon::now($tz);
        $policyHours = max(0, (int) Setting::get('cancellation_hours', 24));

        // 1. Purchased Packages & Credit Ledgers
        $packages = CustomerPackage::where('customer_id', $user->id)
            ->with(['package', 'transactions' => fn ($q) => $q->limit(10)])
            ->orderByDesc('id')
            ->get()
            ->map(fn (CustomerPackage $pkg) => $pkg->toSummaryArray())
            ->values();

        $totalPurchasedMins = (int) $packages->sum('purchased_minutes');
        $totalCompletedPkgMins = (int) $packages->sum('consumed_minutes');
        $totalReservedPkgMins = (int) $packages->sum('reserved_minutes');
        $totalRemainingPkgMins = (int) $packages->sum('remaining_minutes');

        // 2. Customer Bookings (upcoming vs history)
        $allBookings = Booking::where('customer_id', $user->id)
            ->whereNull('admin_deleted_at')
            ->with(['instructor', 'serviceType', 'package', 'customerPackage', 'location', 'latestPayment'])
            ->orderByDesc('start_time')
            ->get();

        $mapBooking = function (Booking $booking) use ($tz, $now, $policyHours) {
            $rawStart = $booking->getRawOriginal('start_time') ?: $booking->start_time;
            $rawEnd = $booking->getRawOriginal('end_time') ?: $booking->end_time;
            $start = $rawStart ? Carbon::parse($rawStart, $tz) : null;
            $end = $rawEnd ? Carbon::parse($rawEnd, $tz) : null;
            $durationMins = $booking->durationMinutes();
            $canCancel = $start && $start->gt($now) && in_array($booking->booking_status, ['confirmed', 'pending'], true);
            $eligibleCreditRelease = $start ? $now->lte($start->copy()->subHours($policyHours)) : true;

            return [
                'id' => $booking->id,
                'booking_reference' => $booking->booking_reference,
                'booking_status' => $booking->booking_status,
                'payment_status' => $booking->payment_status,
                'booking_payment_type' => $booking->booking_payment_type ?: 'stripe',
                'start_time' => $start?->toIso8601String(),
                'end_time' => $end?->toIso8601String(),
                'display_date' => $start ? $start->format('D, j M Y') : null,
                'display_time' => ($start && $end) ? ($start->format('g:i A') . ' - ' . $end->format('g:i A')) : null,
                'duration_minutes' => $durationMins,
                'duration_hours' => round($durationMins / 60, 2),
                'pickup_address' => $booking->pickup_address,
                'pickup_suburb' => $booking->pickup_suburb,
                'location_name' => $booking->location?->name,
                'service_type' => $booking->serviceType ? [
                    'id' => $booking->serviceType->id,
                    'name' => $booking->serviceType->name,
                    'is_test' => (bool) $booking->serviceType->is_test,
                ] : null,
                'package_name' => $booking->package?->name ?? $booking->customerPackage?->package_name,
                'customer_package_id' => $booking->customer_package_id,
                'package_credits_used_minutes' => (int) $booking->package_credits_used_minutes,
                'instructor' => $booking->instructor ? [
                    'id' => $booking->instructor->id,
                    'name' => $booking->instructor->name,
                    'profile_image' => $booking->instructor->profile_image,
                    'car_model' => $booking->instructor->car_model,
                    'car_transmission' => $booking->instructor->car_transmission,
                    'is_examiner' => (bool) $booking->instructor->is_examiner,
                ] : ($booking->instructor_name_snapshot ? ['name' => $booking->instructor_name_snapshot] : null),
                'price_snapshot' => number_format((float) $booking->price_snapshot, 2, '.', ''),
                'currency' => $booking->currency ?: 'AUD',
                'cancellation_reason' => $booking->cancellation_reason,
                'can_cancel' => $canCancel,
                'eligible_for_credit_release' => $eligibleCreditRelease,
                'latest_payment' => $booking->latestPayment ? [
                    'payment_reference' => $booking->latestPayment->payment_reference,
                    'payment_status' => $booking->latestPayment->payment_status,
                    'amount' => number_format((float) $booking->latestPayment->amount, 2, '.', ''),
                    'currency' => $booking->latestPayment->currency ?: 'AUD',
                    'payment_method' => $booking->latestPayment->payment_method,
                    'paid_at' => $booking->latestPayment->paid_at?->toIso8601String(),
                ] : null,
            ];
        };

        $upcoming = $allBookings
            ->filter(function (Booking $b) use ($tz, $now) {
                $rawStart = $b->getRawOriginal('start_time') ?: $b->start_time;
                $start = $rawStart ? Carbon::parse($rawStart, $tz) : null;
                return $start && $start->gte($now) && in_array($b->booking_status, ['confirmed', 'pending', 'in_progress'], true);
            })
            ->sortBy(fn (Booking $b) => $b->getRawOriginal('start_time') ?: $b->start_time)
            ->map($mapBooking)
            ->values();

        $history = $allBookings
            ->filter(function (Booking $b) use ($tz, $now) {
                $rawStart = $b->getRawOriginal('start_time') ?: $b->start_time;
                $start = $rawStart ? Carbon::parse($rawStart, $tz) : null;
                return ($start && $start->lt($now)) || in_array($b->booking_status, ['completed', 'cancelled'], true);
            })
            ->map($mapBooking)
            ->values();

        // 3. Payments & Receipts
        $bookingIds = $allBookings->pluck('id');
        $payments = Payment::whereIn('booking_id', $bookingIds)
            ->where('payment_status', 'succeeded')
            ->with(['booking.serviceType', 'booking.package', 'booking.instructor'])
            ->orderByDesc('paid_at')
            ->orderByDesc('id')
            ->get()
            ->map(function (Payment $p) {
                return [
                    'id' => $p->id,
                    'payment_reference' => $p->payment_reference,
                    'booking_reference' => $p->booking?->booking_reference,
                    'item_name' => $p->booking?->package?->name ?? $p->booking?->serviceType?->name ?? 'Driving Lesson',
                    'instructor_name' => $p->booking?->instructor?->name ?? $p->booking?->instructor_name_snapshot ?? 'Assigned Instructor',
                    'amount' => number_format((float) $p->amount, 2, '.', ''),
                    'currency' => $p->currency ?: 'AUD',
                    'payment_status' => $p->payment_status,
                    'payment_method' => $p->payment_method ?: 'card',
                    'paid_at' => $p->paid_at?->toIso8601String(),
                    'paid_at_display' => $p->paid_at?->setTimezone('Australia/Adelaide')->format('j M Y, g:i A'),
                ];
            })
            ->values();

        $standaloneCompletedMins = (int) $allBookings
            ->filter(fn (Booking $b) => $b->booking_status === 'completed' && empty($b->customer_package_id))
            ->sum(fn (Booking $b) => $b->durationMinutes());

        return response()->json([
            'status' => 'success',
            'customer' => [
                'id' => $user->id,
                'first_name' => $user->firstName(),
                'name' => $user->name,
                'email' => $user->email,
                'phone' => $user->phone,
                'profile' => $user->customerProfile,
            ],
            'packages' => $packages,
            'hour_stats' => [
                'purchased_hours' => round($totalPurchasedMins / 60, 2),
                'completed_hours' => round(($totalCompletedPkgMins + $standaloneCompletedMins) / 60, 2),
                'package_completed_hours' => round($totalCompletedPkgMins / 60, 2),
                'reserved_hours' => round($totalReservedPkgMins / 60, 2),
                'remaining_hours' => round($totalRemainingPkgMins / 60, 2),
                'upcoming_count' => $upcoming->count(),
                'completed_count' => $allBookings->where('booking_status', 'completed')->count(),
                'cancelled_count' => $allBookings->where('booking_status', 'cancelled')->count(),
            ],
            'upcoming_lessons' => $upcoming,
            'booking_history' => $history,
            'payments' => $payments,
            'cancellation_hours' => $policyHours,
        ]);
    }
}
