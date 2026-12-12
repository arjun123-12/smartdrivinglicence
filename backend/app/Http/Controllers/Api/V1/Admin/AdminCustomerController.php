<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Controller;
use App\Models\Booking;
use App\Models\CustomerPackage;
use App\Models\EmailLog;
use App\Models\User;
use App\Services\BookingEmailService;
use App\Services\PackageCreditService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class AdminCustomerController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $query = User::where('role', 'customer')->whereNull('admin_deleted_at')
            ->with(['customerProfile', 'customerPackages'])
            ->withCount('bookings');

        if ($request->filled('search')) {
            $s = $request->input('search');
            $query->where(function ($q) use ($s) {
                $q->where('name', 'like', "%{$s}%")
                  ->orWhere('email', 'like', "%{$s}%")
                  ->orWhere('phone', 'like', "%{$s}%");
            });
        }

        $customers = $query->orderBy('created_at', 'desc')->paginate(20);
        $now = now();

        $customerIds = $customers->getCollection()->pluck('id')->all();
        $bookingStats = [];
        if (!empty($customerIds)) {
            $relevantBookings = Booking::with('serviceType:id,is_test,name')
                ->whereNull('admin_deleted_at')
                ->whereIn('customer_id', $customerIds)
                ->where('booking_status', '!=', 'cancelled')
                ->get(['id', 'customer_id', 'service_type_id', 'start_time', 'end_time', 'booking_status']);

            foreach ($relevantBookings->groupBy('customer_id') as $cid => $rows) {
                $upcoming = $rows->filter(fn ($r) => $r->start_time && $r->start_time >= $now && $r->booking_status !== 'completed')
                    ->sortBy('start_time');
                $completed = $rows->filter(fn ($r) => $r->booking_status === 'completed' || ($r->end_time && $r->end_time < $now));
                $completedMins = (int) $completed->sum(function ($r) {
                    return ($r->start_time && $r->end_time)
                        ? max(0, $r->start_time->diffInMinutes($r->end_time))
                        : 60;
                });

                $bookingStats[$cid] = [
                    'upcoming_count' => $upcoming->count(),
                    'next_lesson_at' => optional($upcoming->first()?->start_time)->toIso8601String(),
                    'completed_hours' => round($completedMins / 60, 1),
                    'has_vort_test' => $rows->contains(fn ($r) => (bool) ($r->serviceType?->is_test)),
                ];
            }
        }

        $customers->getCollection()->transform(function (User $customer) use ($bookingStats) {
            $pkgs = $customer->customerPackages;
            $purchasedMins = (int) $pkgs->sum('purchased_minutes');
            $consumedMins = (int) $pkgs->sum('consumed_minutes');
            $reservedMins = (int) $pkgs->sum('reserved_minutes');
            $remainingMins = (int) $pkgs->sum(fn (CustomerPackage $p) => $p->remainingMinutes());
            $bStat = $bookingStats[$customer->id] ?? [
                'upcoming_count' => 0,
                'next_lesson_at' => null,
                'completed_hours' => 0,
                'has_vort_test' => false,
            ];

            $customer->setAttribute('package_summary', [
                'packages_count' => $pkgs->count(),
                'purchased_hours' => round($purchasedMins / 60, 2),
                'used_hours' => round($consumedMins / 60, 2),
                'reserved_hours' => round($reservedMins / 60, 2),
                'remaining_hours' => round($remainingMins / 60, 2),
            ]);
            $customer->setAttribute('upcoming_bookings_count', $bStat['upcoming_count']);
            $customer->setAttribute('next_lesson_at', $bStat['next_lesson_at']);
            $customer->setAttribute('completed_hours', max($bStat['completed_hours'], round($consumedMins / 60, 1)));
            $customer->setAttribute('has_vort_test', $bStat['has_vort_test']);

            return $customer;
        });

        $totalStudents = User::where('role', 'customer')->whereNull('admin_deleted_at')->count();
        $totalRemainingMins = CustomerPackage::where('status', 'active')
            ->get(['purchased_minutes', 'consumed_minutes', 'reserved_minutes', 'released_minutes'])
            ->sum(fn (CustomerPackage $p) => $p->remainingMinutes());

        return response()->json([
            'status' => 'success',
            'data' => $customers,
            'totals' => [
                'total_students' => $totalStudents,
                'total_hours_left' => round($totalRemainingMins / 60, 1),
            ],
        ]);
    }

    public function show(int $id): JsonResponse
    {
        $customer = User::where('role', 'customer')
            ->with([
                'customerProfile',
                'customerPackages.package',
                'customerPackages.transactions.actor',
                'bookings.serviceType',
                'bookings.package',
                'bookings.instructor',
                'bookings.location',
                'bookings.latestPayment',
                'bookings.emailLogs',
            ])
            ->findOrFail($id);

        $packages = $customer->customerPackages->map(fn (CustomerPackage $pkg) => $pkg->toSummaryArray())->values();
        $emailLogs = EmailLog::where('user_id', $customer->id)
            ->orWhere('recipient_email', strtolower($customer->email))
            ->orderByDesc('id')
            ->limit(30)
            ->get();

        return response()->json([
            'status' => 'success',
            'data' => $customer,
            'packages' => $packages,
            'email_logs' => $emailLogs,
        ]);
    }

    public function adjustPackageCredits(Request $request, int $customerPackageId, PackageCreditService $creditService): JsonResponse
    {
        $validated = $request->validate([
            'delta_minutes' => 'required|integer|min:-6000|max:6000',
            'reason' => 'required|string|min:3|max:500',
            'status' => 'nullable|in:active,suspended,expired,completed',
        ]);

        $pkg = CustomerPackage::findOrFail($customerPackageId);
        $updated = $creditService->adjustCreditsByAdmin(
            $pkg,
            (int) $validated['delta_minutes'],
            $request->user()->id,
            $validated['reason'],
            $validated['status'] ?? null,
            $request->ip(),
            $request->userAgent()
        );

        return response()->json([
            'status' => 'success',
            'message' => 'Package credit balance adjusted.',
            'package' => $updated->load('transactions.actor')->toSummaryArray(),
        ]);
    }

    public function emailLogs(Request $request): JsonResponse
    {
        $query = EmailLog::with(['booking:id,booking_reference', 'user:id,name,email'])
            ->orderByDesc('id');

        if ($request->filled('status')) {
            $query->where('status', $request->input('status'));
        }

        if ($request->filled('search')) {
            $s = $request->input('search');
            $query->where(function ($q) use ($s) {
                $q->where('recipient_email', 'like', "%{$s}%")
                  ->orWhere('subject', 'like', "%{$s}%")
                  ->orWhere('template_key', 'like', "%{$s}%");
            });
        }

        return response()->json([
            'status' => 'success',
            'data' => $query->paginate(25),
        ]);
    }

    public function retryEmail(int $emailLogId, BookingEmailService $emailService): JsonResponse
    {
        $log = EmailLog::findOrFail($emailLogId);
        $updated = $emailService->retryEmailLog($log);

        return response()->json([
            'status' => $updated->status === 'sent' ? 'success' : 'error',
            'message' => $updated->status === 'sent'
                ? 'Email sent successfully.'
                : ('Retry failed: ' . ($updated->error_message ?: 'SMTP error')),
            'email_log' => $updated,
        ], $updated->status === 'sent' ? 200 : 500);
    }

    public function destroy(int $id): JsonResponse
    {
        DB::transaction(function () use ($id) {
            $customer = User::where('role', 'customer')->lockForUpdate()->findOrFail($id);
            $customer->tokens()->delete();
            $customer->forceFill(['admin_deleted_at' => $customer->admin_deleted_at ?? now(), 'is_active' => false])->save();
        });

        return response()->json(['status' => 'success']);
    }

    public function toggleStatus(int $id): JsonResponse
    {
        $customer = User::where('role', 'customer')->whereNull('admin_deleted_at')->findOrFail($id);
        $customer->is_active = !$customer->is_active;
        $customer->save();

        return response()->json([
            'status' => 'success',
            'message' => 'Customer status changed.',
            'is_active' => $customer->is_active,
        ]);
    }
}

