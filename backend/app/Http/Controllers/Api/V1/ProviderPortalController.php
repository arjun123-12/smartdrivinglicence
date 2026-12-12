<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\Booking;
use App\Models\Instructor;
use App\Models\User;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class ProviderPortalController extends Controller
{
    public function overview(Request $request): JsonResponse
    {
        $provider = $this->provider($request);
        $bookings = $this->assignedBookings($provider);
        $upcoming = (clone $bookings)->whereIn('booking_status', ['confirmed', 'in_progress'])
            ->where('end_time', '>=', now('Australia/Adelaide')->toDateTimeString());
        $payouts = DB::table('provider_payouts')->where('instructor_id', $provider->id);

        return response()->json([
            'upcoming_count' => (clone $upcoming)->count(),
            'student_count' => $bookings->whereNotNull('customer_id')->distinct()->count('customer_id'),
            'total_paid' => (clone $payouts)->sum('amount'),
            'upcoming' => $upcoming->with(['customer:id,name', 'serviceType:id,name', 'location:id,name'])
                ->orderBy('start_time')->orderBy('id')->limit(5)->get()
                ->map(fn (Booking $booking) => [
                    'reference' => $booking->booking_reference,
                    'customer' => $booking->customer?->name,
                    'service' => $booking->serviceType?->name,
                    'location' => $booking->location?->name,
                    'starts_at' => $booking->getRawOriginal('start_time'),
                    'status' => $booking->booking_status,
                ]),
            'recent_payouts' => $payouts->orderByDesc('paid_on')->orderByDesc('id')
                ->limit(3)->get(['id', 'amount', 'paid_on', 'reference']),
        ]);
    }

    private function assignedBookings(Instructor $provider): \Illuminate\Database\Eloquent\Builder
    {
        return Booking::query()
            ->where('instructor_id', $provider->id)
            ->whereNull('admin_deleted_at')
            ->whereIn('booking_status', ['confirmed', 'in_progress', 'completed'])
            ->whereHas('serviceType', fn ($query) => $query->where('is_test', (bool) $provider->is_examiner));
    }

    public function students(Request $request): JsonResponse
    {
        $provider = $this->provider($request);
        $appointments = $this->assignedBookings($provider)
            ->selectRaw('customer_id, COUNT(*) AS booking_count, MAX(start_time) AS latest_appointment')
            ->groupBy('customer_id');

        return response()->json(User::query()
            ->joinSub($appointments, 'appointments', 'users.id', '=', 'appointments.customer_id')
            ->select('users.id', 'users.name', 'appointments.booking_count', 'appointments.latest_appointment')
            ->orderByDesc('appointments.latest_appointment')
            ->orderBy('users.id')
            ->paginate(20));
    }

    public function payouts(Request $request): JsonResponse
    {
        return response()->json(DB::table('provider_payouts')
            ->where('instructor_id', $this->provider($request)->id)
            ->orderByDesc('paid_on')->orderByDesc('id')
            ->paginate(20, ['id', 'amount', 'paid_on', 'reference']));
    }

    public function recordPayout(Request $request): JsonResponse
    {
        $data = $request->validate([
            'instructor_id' => ['required', 'integer', 'exists:instructors,id'],
            'amount' => ['required', 'numeric', 'decimal:0,2', 'min:0.01', 'max:99999999.99'],
            'paid_on' => ['required', 'date_format:Y-m-d', 'before_or_equal:' . now('Australia/Adelaide')->toDateString()],
            'reference' => ['required', 'string', 'max:100', 'unique:provider_payouts,reference'],
        ]);

        try {
            $id = DB::table('provider_payouts')->insertGetId([
                ...$data,
                'recorded_by' => $request->user()->id,
                'created_at' => now(),
                'updated_at' => now(),
            ]);
        } catch (UniqueConstraintViolationException) {
            throw ValidationException::withMessages(['reference' => 'This payout reference is already recorded.']);
        }

        return response()->json(['id' => $id, 'message' => 'Payout recorded.'], 201);
    }

    private function provider(Request $request): Instructor
    {
        $provider = $request->user()->instructor;
        abort_unless($provider?->isApproved() && $provider->is_active, 403, 'An active, approved provider account is required.');

        return $provider;
    }
}
