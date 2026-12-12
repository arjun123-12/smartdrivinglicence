<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Controller;
use App\Models\AuditLog;
use App\Models\Payment;
use App\Models\Refund;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class AdminPaymentController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $query = Payment::with(['booking.customer', 'booking.serviceType', 'refunds'])->whereNull('admin_deleted_at');

        if ($request->filled('status')) {
            $query->where('payment_status', $request->input('status'));
        }

        $tz = config('google_calendar.timezone', 'Australia/Adelaide');
        $now = Carbon::now($tz);
        $monthStart = $now->copy()->startOfMonth()->utc();
        $fyStartYear = $now->month >= 7 ? $now->year : $now->year - 1;
        $fyStart = Carbon::create($fyStartYear, 7, 1, 0, 0, 0, $tz)->utc();

        $succeededBase = Payment::whereNull('admin_deleted_at')
            ->where('payment_status', 'succeeded');

        $allTimeEarnings = (float) (clone $succeededBase)->sum('amount');
        $thisMonthTotal = (float) (clone $succeededBase)->where('paid_at', '>=', $monthStart)->sum('amount');
        $paidThisFy = (float) (clone $succeededBase)->where('paid_at', '>=', $fyStart)->sum('amount');
        $latestPayment = (clone $succeededBase)->orderByDesc('paid_at')->orderByDesc('id')->first(['amount', 'paid_at', 'payment_reference']);

        // Build 12-month monthly earnings chart series
        $seriesStart = $now->copy()->subMonths(11)->startOfMonth()->utc();
        $recentRows = (clone $succeededBase)
            ->where('paid_at', '>=', $seriesStart)
            ->get(['amount', 'paid_at']);

        $buckets = [];
        for ($i = 11; $i >= 0; $i--) {
            $m = $now->copy()->subMonths($i);
            $buckets[$m->format('Y-m')] = [
                'month' => $m->format('M Y'),
                'short' => $m->format('M'),
                'total' => 0.0,
            ];
        }
        foreach ($recentRows as $row) {
            if ($row->paid_at) {
                $key = Carbon::parse($row->paid_at)->timezone($tz)->format('Y-m');
                if (isset($buckets[$key])) {
                    $buckets[$key]['total'] = round($buckets[$key]['total'] + (float) $row->amount, 2);
                }
            }
        }

        $payments = $query->orderBy('created_at', 'desc')->paginate(15);

        return response()->json([
            'status' => 'success',
            'data' => $payments,
            'summary' => [
                'this_month' => round($thisMonthTotal, 2),
                'latest_payment' => $latestPayment ? [
                    'amount' => round((float) $latestPayment->amount, 2),
                    'paid_at' => optional($latestPayment->paid_at)->toIso8601String(),
                    'reference' => $latestPayment->payment_reference,
                ] : null,
                'paid_this_fy' => round($paidThisFy, 2),
                'fy_label' => 'FY ' . $fyStartYear . '/' . substr((string) ($fyStartYear + 1), -2),
                'all_time_earnings' => round($allTimeEarnings, 2),
                'monthly_series' => array_values($buckets),
            ],
        ]);
    }

    public function destroy(Request $request, int $id): JsonResponse
    {
        DB::transaction(function () use ($request, $id) {
            $payment = Payment::lockForUpdate()->findOrFail($id);
            if ($payment->admin_deleted_at !== null) {
                return;
            }

            AuditLog::create([
                'user_id' => $request->user()->id,
                'action' => 'admin_archived_payment',
                'entity_type' => 'Payment',
                'entity_id' => (string) $payment->id,
                'old_values' => $payment->only(['payment_reference', 'booking_id']),
                'ip_address' => $request->ip(),
                'user_agent' => $request->userAgent(),
            ]);
            $payment->admin_deleted_at = now();
            $payment->save();
        });

        return response()->json(['status' => 'success']);
    }

    public function refund(Request $request, int $id): JsonResponse
    {
        $payment = Payment::with('booking')->findOrFail($id);

        $validated = $request->validate([
            'amount' => 'required|numeric|min:1|max:' . $payment->amount,
            'reason' => 'required|string|max:255',
        ]);

        $refundRef = 'REF-' . date('Ymd') . '-' . strtoupper(Str::random(5));

        $refund = Refund::create([
            'payment_id' => $payment->id,
            'booking_id' => $payment->booking_id,
            'refund_reference' => $refundRef,
            'amount' => $validated['amount'],
            'currency' => $payment->currency,
            'reason' => $validated['reason'],
            'refund_status' => 'processed',
            'gateway_refund_id' => 're_' . strtolower(Str::random(24)),
            'processed_at' => now(),
            'processed_by' => $request->user()->id,
        ]);

        if ((float) $validated['amount'] >= (float) $payment->amount) {
            $payment->update(['payment_status' => 'refunded']);
            $payment->booking?->update(['payment_status' => 'refunded', 'booking_status' => 'cancelled']);
        } else {
            $payment->update(['payment_status' => 'partially_refunded']);
        }

        AuditLog::create([
            'user_id' => $request->user()->id,
            'action' => 'admin_processed_refund',
            'entity_type' => 'Refund',
            'entity_id' => (string) $refund->id,
            'new_values' => ['amount' => $validated['amount'], 'reason' => $validated['reason']],
            'ip_address' => $request->ip(),
            'user_agent' => $request->userAgent(),
        ]);

        return response()->json([
            'status' => 'success',
            'message' => 'Refund processed successfully.',
            'data' => $refund,
        ]);
    }
}

