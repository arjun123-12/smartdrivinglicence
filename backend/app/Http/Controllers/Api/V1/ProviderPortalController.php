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
    public function students(Request $request): JsonResponse
    {
        $provider = $this->provider($request);
        $appointments = Booking::query()
            ->where('instructor_id', $provider->id)
            ->whereNull('admin_deleted_at')
            ->whereIn('booking_status', ['confirmed', 'in_progress', 'completed'])
            ->whereHas('serviceType', fn ($query) => $query->where('is_test', (bool) $provider->is_examiner))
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
