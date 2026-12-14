<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\Booking;
use App\Models\CustomerPackage;
use App\Models\Instructor;
use App\Models\User;
use Carbon\Carbon;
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
            'upcoming' => $upcoming->with(['customer:id,name,phone', 'serviceType:id,name,is_test', 'location:id,name,postcode,state'])
                ->orderBy('start_time')->orderBy('id')->limit(6)->get()
                ->map(fn (Booking $booking) => [
                    'id' => $booking->id,
                    'reference' => $booking->booking_reference,
                    'customer' => $booking->customer?->name,
                    'phone' => $booking->customer?->phone,
                    'service' => $booking->serviceType?->name,
                    'location' => $booking->pickup_address ?: $booking->location?->name,
                    'starts_at' => $booking->getRawOriginal('start_time'),
                    'ends_at' => $booking->getRawOriginal('end_time'),
                    'status' => $booking->booking_status,
                ]),
            'recent_payouts' => $payouts->orderByDesc('paid_on')->orderByDesc('id')
                ->limit(4)->get(['id', 'amount', 'paid_on', 'reference']),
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

    public function bookings(Request $request): JsonResponse
    {
        $request->validate([
            'tab' => 'nullable|in:upcoming,pending,history,all',
            'search' => 'nullable|string|max:120',
            'per_page' => 'nullable|integer|min:5|max:100',
        ]);

        $provider = $this->provider($request);
        $tz = config('google_calendar.timezone', 'Australia/Adelaide');
        $nowStr = Carbon::now($tz)->toDateTimeString();

        $base = Booking::query()
            ->where('instructor_id', $provider->id)
            ->whereNull('admin_deleted_at')
            ->whereHas('serviceType', fn ($q) => $q->where('is_test', (bool) $provider->is_examiner));

        if ($request->filled('search')) {
            $s = $request->input('search');
            $base->where(function ($q) use ($s) {
                $q->where('booking_reference', 'like', "%{$s}%")
                  ->orWhere('pickup_address', 'like', "%{$s}%")
                  ->orWhereHas('customer', function ($cq) use ($s) {
                      $cq->where('name', 'like', "%{$s}%")
                         ->orWhere('phone', 'like', "%{$s}%");
                  });
            });
        }

        $tabCounts = [
            'upcoming' => (clone $base)
                ->where('start_time', '>=', $nowStr)
                ->whereIn('booking_status', ['confirmed', 'in_progress'])
                ->count(),
            'pending' => (clone $base)
                ->where('booking_status', 'pending')
                ->count(),
            'history' => (clone $base)
                ->where(function ($q) use ($nowStr) {
                    $q->whereIn('booking_status', ['completed', 'cancelled'])
                      ->orWhere(function ($past) use ($nowStr) {
                          $past->where('start_time', '<', $nowStr)
                               ->whereIn('booking_status', ['confirmed', 'in_progress']);
                      });
                })
                ->count(),
            'total' => (clone $base)->count(),
        ];

        $query = (clone $base)->with([
            'customer:id,name,phone,email',
            'customer.customerPackages',
            'serviceType:id,name,is_test,default_duration_minutes',
            'package:id,name',
            'location:id,name,postcode,state,test_centre_name',
        ]);

        $tab = $request->input('tab', 'upcoming');
        if ($tab === 'upcoming') {
            $query->where('start_time', '>=', $nowStr)
                ->whereIn('booking_status', ['confirmed', 'in_progress'])
                ->orderBy('start_time')
                ->orderBy('id');
        } elseif ($tab === 'pending') {
            $query->where('booking_status', 'pending')
                ->orderByDesc('created_at');
        } elseif ($tab === 'history') {
            $query->where(function ($q) use ($nowStr) {
                $q->whereIn('booking_status', ['completed', 'cancelled'])
                  ->orWhere(function ($past) use ($nowStr) {
                      $past->where('start_time', '<', $nowStr)
                           ->whereIn('booking_status', ['confirmed', 'in_progress']);
                  });
            })->orderByDesc('start_time')->orderByDesc('id');
        } else {
            $query->whereIn('booking_status', ['confirmed', 'in_progress', 'completed'])
                ->orderByDesc('start_time')->orderByDesc('id');
        }

        $bookings = $query->paginate((int) $request->input('per_page', 15));

        $customerIds = $bookings->getCollection()->pluck('customer_id')->filter()->unique()->values();
        if ($customerIds->isNotEmpty()) {
            $upcomingMap = (clone $base)
                ->whereIn('customer_id', $customerIds)
                ->where('start_time', '>=', $nowStr)
                ->whereIn('booking_status', ['confirmed', 'in_progress'])
                ->selectRaw('customer_id, COUNT(*) as cnt')
                ->groupBy('customer_id')
                ->pluck('cnt', 'customer_id');

            $totalMap = (clone $base)
                ->whereIn('customer_id', $customerIds)
                ->where('booking_status', '!=', 'cancelled')
                ->selectRaw('customer_id, COUNT(*) as cnt')
                ->groupBy('customer_id')
                ->pluck('cnt', 'customer_id');

            $bookings->getCollection()->transform(function (Booking $b) use ($upcomingMap, $totalMap) {
                $cid = $b->customer_id;
                $pkgs = $b->customer?->customerPackages ?? collect();
                $remainingMins = (int) $pkgs->sum(fn (CustomerPackage $p) => $p->remainingMinutes());
                $totalBookings = (int) ($totalMap[$cid] ?? 0);

                $b->setAttribute('starts_at_raw', $b->getRawOriginal('start_time'));
                $b->setAttribute('ends_at_raw', $b->getRawOriginal('end_time'));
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
            'data' => $bookings->items(),
            'current_page' => $bookings->currentPage(),
            'last_page' => $bookings->lastPage(),
            'total' => $bookings->total(),
            'tab_counts' => $tabCounts,
        ]);
    }

    public function students(Request $request): JsonResponse
    {
        $provider = $this->provider($request);
        $tz = config('google_calendar.timezone', 'Australia/Adelaide');
        $nowStr = Carbon::now($tz)->toDateTimeString();

        $appointments = $this->assignedBookings($provider)
            ->selectRaw('customer_id, COUNT(*) AS booking_count, MAX(start_time) AS latest_appointment')
            ->groupBy('customer_id');

        $usersQuery = User::query()
            ->joinSub($appointments, 'appointments', 'users.id', '=', 'appointments.customer_id')
            ->select('users.id', 'users.name', 'users.phone', 'users.email', 'appointments.booking_count', 'appointments.latest_appointment');

        if ($request->filled('search')) {
            $s = $request->input('search');
            $usersQuery->where(function ($q) use ($s) {
                $q->where('users.name', 'like', "%{$s}%")
                  ->orWhere('users.phone', 'like', "%{$s}%")
                  ->orWhere('users.email', 'like', "%{$s}%");
            });
        }

        $paginator = $usersQuery
            ->orderByDesc('appointments.latest_appointment')
            ->orderBy('users.id')
            ->paginate(20);

        $customerIds = $paginator->getCollection()->pluck('id')->all();
        $bookingByCustomer = !empty($customerIds)
            ? $this->assignedBookings($provider)
                ->with('serviceType:id,is_test,name')
                ->whereIn('customer_id', $customerIds)
                ->get(['id', 'customer_id', 'service_type_id', 'start_time', 'end_time', 'booking_status'])
                ->groupBy('customer_id')
            : collect();

        $packagesByCustomer = !empty($customerIds)
            ? CustomerPackage::whereIn('user_id', $customerIds)
                ->get(['id', 'user_id', 'purchased_minutes', 'consumed_minutes', 'reserved_minutes', 'released_minutes', 'status'])
                ->groupBy('user_id')
            : collect();

        $paginator->getCollection()->transform(function (User $u) use ($bookingByCustomer, $packagesByCustomer, $nowStr) {
            $rows = $bookingByCustomer->get($u->id, collect());
            $pkgs = $packagesByCustomer->get($u->id, collect());

            $upcoming = $rows->filter(function ($b) use ($nowStr) {
                $rawStart = $b->getRawOriginal('start_time');
                return $rawStart >= $nowStr && in_array($b->booking_status, ['confirmed', 'in_progress'], true);
            })->sortBy(fn ($b) => $b->getRawOriginal('start_time'));

            $completed = $rows->filter(function ($b) use ($nowStr) {
                $rawEnd = $b->getRawOriginal('end_time');
                return $b->booking_status === 'completed' || ($rawEnd && $rawEnd < $nowStr);
            });

            $completedMins = (int) $completed->sum(function ($b) {
                $s = $b->start_time;
                $e = $b->end_time;
                return ($s && $e) ? max(0, $s->diffInMinutes($e)) : 60;
            });

            $remainingMins = (int) $pkgs->sum(fn (CustomerPackage $p) => $p->remainingMinutes());
            $nextRaw = optional($upcoming->first())->getRawOriginal('start_time');

            $u->setAttribute('upcoming_bookings_count', $upcoming->count());
            $u->setAttribute('completed_hours', round($completedMins / 60, 1));
            $u->setAttribute('remaining_hours', round($remainingMins / 60, 1));
            $u->setAttribute('next_lesson_at', $nextRaw);
            $u->setAttribute('has_vort_test', $rows->contains(fn ($r) => (bool) ($r->serviceType?->is_test)));

            return $u;
        });

        // Compute totals across all assigned students
        $allStudentIds = $this->assignedBookings($provider)
            ->whereNotNull('customer_id')
            ->distinct()
            ->pluck('customer_id');
        $totalRemainingMins = $allStudentIds->isNotEmpty()
            ? CustomerPackage::whereIn('user_id', $allStudentIds)->where('status', 'active')
                ->get(['purchased_minutes', 'consumed_minutes', 'reserved_minutes', 'released_minutes'])
                ->sum(fn (CustomerPackage $p) => $p->remainingMinutes())
            : 0;

        $payload = $paginator->toArray();
        $payload['totals'] = [
            'total_students' => $allStudentIds->count(),
            'total_hours_left' => round($totalRemainingMins / 60, 1),
        ];

        return response()->json($payload);
    }

    public function payouts(Request $request): JsonResponse
    {
        $provider = $this->provider($request);
        $tz = config('google_calendar.timezone', 'Australia/Adelaide');
        $now = Carbon::now($tz);

        $base = DB::table('provider_payouts')->where('instructor_id', $provider->id);
        $allTime = (float) (clone $base)->sum('amount');

        $fyStartYear = $now->month >= 7 ? $now->year : $now->year - 1;
        $fyStartDate = Carbon::create($fyStartYear, 7, 1)->toDateString();
        $paidThisFy = (float) (clone $base)->where('paid_on', '>=', $fyStartDate)->sum('amount');

        $monthStart = $now->copy()->startOfMonth()->toDateString();
        $thisMonth = (float) (clone $base)->where('paid_on', '>=', $monthStart)->sum('amount');
        $previous = (clone $base)->orderByDesc('paid_on')->orderByDesc('id')->first(['amount', 'paid_on', 'reference']);

        $seriesStart = $now->copy()->subMonths(11)->startOfMonth()->toDateString();
        $rows = (clone $base)->where('paid_on', '>=', $seriesStart)->get(['amount', 'paid_on']);

        $buckets = [];
        for ($i = 11; $i >= 0; $i--) {
            $m = $now->copy()->subMonths($i);
            $buckets[$m->format('Y-m')] = [
                'month' => $m->format('M Y'),
                'short' => $m->format('M'),
                'total' => 0.0,
            ];
        }
        foreach ($rows as $row) {
            if (!empty($row->paid_on)) {
                $key = substr((string) $row->paid_on, 0, 7);
                if (isset($buckets[$key])) {
                    $buckets[$key]['total'] = round($buckets[$key]['total'] + (float) $row->amount, 2);
                }
            }
        }

        $paginated = (clone $base)
            ->orderByDesc('paid_on')->orderByDesc('id')
            ->paginate(20, ['id', 'amount', 'paid_on', 'reference']);

        $payload = $paginated->toArray();
        $payload['summary'] = [
            'this_month' => round($thisMonth, 2),
            'previous_payout' => $previous ? [
                'amount' => round((float) $previous->amount, 2),
                'paid_on' => $previous->paid_on,
                'reference' => $previous->reference,
            ] : null,
            'paid_this_fy' => round($paidThisFy, 2),
            'fy_label' => 'FY ' . $fyStartYear . '/' . substr((string) ($fyStartYear + 1), -2),
            'all_time_earnings' => round($allTime, 2),
            'monthly_series' => array_values($buckets),
        ];

        return response()->json($payload);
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
