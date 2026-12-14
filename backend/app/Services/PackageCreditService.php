<?php

namespace App\Services;

use App\Models\AuditLog;
use App\Models\Booking;
use App\Models\CustomerPackage;
use App\Models\PackageCreditTransaction;
use App\Models\Payment;
use App\Models\Setting;
use Carbon\Carbon;
use Illuminate\Support\Facades\DB;

class PackageCreditService
{
    /**
     * Activate a purchased multi-hour package and reserve ONLY the first scheduled lesson's duration.
     * Fully idempotent per booking purchase.
     */
    public function activatePackageFromPurchase(Booking $booking, ?Payment $payment = null, ?int $firstLessonMinutes = null, ?int $purchaseMinutes = null): ?CustomerPackage
    {
        if (empty($booking->package_id)) {
            return null;
        }

        return DB::transaction(function () use ($booking, $payment, $firstLessonMinutes, $purchaseMinutes) {
            $lockedBooking = Booking::whereKey($booking->id)->with('package')->lockForUpdate()->firstOrFail();

            if (!empty($lockedBooking->customer_package_id)) {
                return CustomerPackage::find($lockedBooking->customer_package_id);
            }

            $existingLedger = PackageCreditTransaction::where('idempotency_key', "pkg_purchase_booking_{$lockedBooking->id}")->first();
            if ($existingLedger) {
                return CustomerPackage::find($existingLedger->customer_package_id);
            }

            $package = $lockedBooking->package;
            if (!$package) {
                return null;
            }

            $tz = config('google_calendar.timezone', 'Australia/Adelaide');
            $purchasedMinutes = $purchaseMinutes ?? max(60, (int) round((float) $package->lesson_hours * 60));
            $requestedFirstMins = $firstLessonMinutes ?: $lockedBooking->durationMinutes();
            $reservedFirstMins = min($purchasedMinutes, max(15, (int) $requestedFirstMins));

            $expiresAt = !empty($package->duration_weeks) && (int) $package->duration_weeks > 0
                ? Carbon::now($tz)->addWeeks((int) $package->duration_weeks)
                : null;

            $customerPackage = CustomerPackage::create([
                'customer_id' => $lockedBooking->customer_id,
                'package_id' => $package->id,
                'booking_id' => $lockedBooking->id,
                'payment_id' => $payment?->id,
                'package_name' => $package->name,
                'purchased_minutes' => $purchasedMinutes,
                'reserved_minutes' => $reservedFirstMins,
                'consumed_minutes' => 0,
                'released_minutes' => 0,
                'default_lesson_minutes' => $reservedFirstMins,
                'includes_vort' => (bool) $package->includes_vort,
                'status' => 'active',
                'purchased_at' => Carbon::now($tz),
                'expires_at' => $expiresAt,
            ]);

            $remainingAfterActivation = $purchasedMinutes;
            PackageCreditTransaction::create([
                'customer_package_id' => $customerPackage->id,
                'booking_id' => $lockedBooking->id,
                'actor_user_id' => $lockedBooking->customer_id,
                'type' => 'purchase_activated',
                'minutes_delta' => $purchasedMinutes,
                'reserved_delta' => 0,
                'consumed_delta' => 0,
                'released_delta' => 0,
                'balance_after_minutes' => $remainingAfterActivation,
                'reserved_after_minutes' => 0,
                'consumed_after_minutes' => 0,
                'idempotency_key' => "pkg_purchase_booking_{$lockedBooking->id}",
                'reason' => "Purchased {$package->name} (" . round($purchasedMinutes / 60, 2) . " hrs)",
            ]);

            $remainingAfterReserve = max(0, $purchasedMinutes - $reservedFirstMins);
            PackageCreditTransaction::create([
                'customer_package_id' => $customerPackage->id,
                'booking_id' => $lockedBooking->id,
                'actor_user_id' => $lockedBooking->customer_id,
                'type' => 'credit_reserved',
                'minutes_delta' => -$reservedFirstMins,
                'reserved_delta' => $reservedFirstMins,
                'consumed_delta' => 0,
                'released_delta' => 0,
                'balance_after_minutes' => $remainingAfterReserve,
                'reserved_after_minutes' => $reservedFirstMins,
                'consumed_after_minutes' => 0,
                'idempotency_key' => "reserve_booking_{$lockedBooking->id}",
                'reason' => "Reserved first scheduled lesson ({$reservedFirstMins} mins) for {$lockedBooking->booking_reference}",
            ]);

            $lockedBooking->update([
                'customer_package_id' => $customerPackage->id,
                'lesson_duration_minutes' => $reservedFirstMins,
                'package_credits_used_minutes' => $reservedFirstMins,
            ]);

            return $customerPackage;
        });
    }

    /**
     * Reserve credits from an existing active CustomerPackage for an additional lesson booking.
     */
    public function reserveCreditsForBooking(CustomerPackage $package, Booking $booking, int $minutes, ?int $actorId = null): CustomerPackage
    {
        return DB::transaction(function () use ($package, $booking, $minutes, $actorId) {
            $lockedPkg = CustomerPackage::whereKey($package->id)->lockForUpdate()->firstOrFail();

            $existing = PackageCreditTransaction::where('idempotency_key', "reserve_booking_{$booking->id}")->first();
            if ($existing) {
                return $lockedPkg;
            }

            abort_if((int) $lockedPkg->customer_id !== (int) $booking->customer_id, 403, 'You are not authorized to use this package.');
            abort_if($lockedPkg->status !== 'active', 422, 'This package is not active.');
            abort_if($lockedPkg->expires_at && $lockedPkg->expires_at->isPast(), 422, 'This package has expired.');
            abort_if($minutes < 15, 422, 'Lesson duration must be at least 15 minutes.');

            $available = $lockedPkg->remainingMinutes();
            abort_if(
                $available < $minutes,
                422,
                'Insufficient package credits remaining (' . round($available / 60, 2) . ' hrs available, ' . round($minutes / 60, 2) . ' hrs required).'
            );

            $lockedPkg->reserved_minutes += $minutes;
            $lockedPkg->save();

            $afterRemaining = $lockedPkg->remainingMinutes();

            PackageCreditTransaction::create([
                'customer_package_id' => $lockedPkg->id,
                'booking_id' => $booking->id,
                'actor_user_id' => $actorId ?? $booking->customer_id,
                'type' => 'credit_reserved',
                'minutes_delta' => -$minutes,
                'reserved_delta' => $minutes,
                'consumed_delta' => 0,
                'released_delta' => 0,
                'balance_after_minutes' => $afterRemaining,
                'reserved_after_minutes' => $lockedPkg->reserved_minutes,
                'consumed_after_minutes' => $lockedPkg->consumed_minutes,
                'idempotency_key' => "reserve_booking_{$booking->id}",
                'reason' => "Reserved {$minutes} mins for booking {$booking->booking_reference}",
            ]);

            $booking->update([
                'customer_package_id' => $lockedPkg->id,
                'lesson_duration_minutes' => $minutes,
                'package_credits_used_minutes' => $minutes,
                'booking_payment_type' => 'package_credit',
            ]);

            return $lockedPkg->fresh();
        });
    }

    /**
     * Move reserved credits into consumed credits when a booking is marked completed.
     */
    public function consumeCreditsForCompletedBooking(Booking $booking, ?int $actorId = null): ?CustomerPackage
    {
        if (empty($booking->customer_package_id) || (int) $booking->package_credits_used_minutes <= 0) {
            return null;
        }

        return DB::transaction(function () use ($booking, $actorId) {
            $lockedPkg = CustomerPackage::whereKey($booking->customer_package_id)->lockForUpdate()->first();
            if (!$lockedPkg) {
                return null;
            }

            $existing = PackageCreditTransaction::where('idempotency_key', "consume_booking_{$booking->id}")->first();
            if ($existing) {
                return $lockedPkg;
            }

            $mins = min((int) $lockedPkg->reserved_minutes, (int) $booking->package_credits_used_minutes);
            if ($mins <= 0) {
                return $lockedPkg;
            }

            $lockedPkg->reserved_minutes -= $mins;
            $lockedPkg->consumed_minutes += $mins;

            if ($lockedPkg->remainingMinutes() === 0 && $lockedPkg->reserved_minutes === 0) {
                $lockedPkg->status = 'completed';
            }
            $lockedPkg->save();

            PackageCreditTransaction::create([
                'customer_package_id' => $lockedPkg->id,
                'booking_id' => $booking->id,
                'actor_user_id' => $actorId,
                'type' => 'credit_consumed',
                'minutes_delta' => 0,
                'reserved_delta' => -$mins,
                'consumed_delta' => $mins,
                'released_delta' => 0,
                'balance_after_minutes' => $lockedPkg->remainingMinutes(),
                'reserved_after_minutes' => $lockedPkg->reserved_minutes,
                'consumed_after_minutes' => $lockedPkg->consumed_minutes,
                'idempotency_key' => "consume_booking_{$booking->id}",
                'reason' => "Lesson completed ({$mins} mins) for {$booking->booking_reference}",
            ]);

            return $lockedPkg;
        });
    }

    /**
     * Check whether a customer booking cancellation qualifies for credit release under policy.
     */
    public function isEligibleForCreditRelease(Booking $booking): bool
    {
        $policyHours = max(0, (int) Setting::get('cancellation_hours', 24));
        $tz = $booking->timezone ?: config('google_calendar.timezone', 'Australia/Adelaide');
        $rawStart = $booking->getRawOriginal('start_time') ?: $booking->start_time;
        if (!$rawStart) {
            return true;
        }

        $startTime = Carbon::parse($rawStart, $tz);
        return Carbon::now($tz)->lte($startTime->copy()->subHours($policyHours));
    }

    /**
     * Release or forfeit reserved credits when a package-backed booking is cancelled.
     */
    public function releaseCreditsForCancelledBooking(
        Booking $booking,
        ?bool $eligibleOverride = null,
        ?int $actorId = null,
        string $reason = ''
    ): ?CustomerPackage {
        if (empty($booking->customer_package_id) || (int) $booking->package_credits_used_minutes <= 0) {
            return null;
        }

        return DB::transaction(function () use ($booking, $eligibleOverride, $actorId, $reason) {
            $lockedPkg = CustomerPackage::whereKey($booking->customer_package_id)->lockForUpdate()->first();
            if (!$lockedPkg) {
                return null;
            }

            $existing = PackageCreditTransaction::where('idempotency_key', "settle_cancel_booking_{$booking->id}")->first();
            if ($existing) {
                return $lockedPkg;
            }

            // Never double-settle a booking already consumed as completed
            $alreadyConsumed = PackageCreditTransaction::where('idempotency_key', "consume_booking_{$booking->id}")->exists();
            if ($alreadyConsumed) {
                return $lockedPkg;
            }

            $mins = min((int) $lockedPkg->reserved_minutes, (int) $booking->package_credits_used_minutes);
            if ($mins <= 0) {
                return $lockedPkg;
            }

            $eligible = $eligibleOverride ?? $this->isEligibleForCreditRelease($booking);

            if ($eligible) {
                $lockedPkg->reserved_minutes -= $mins;
                $lockedPkg->released_minutes += $mins;
                if ($lockedPkg->status === 'completed' && (!$lockedPkg->expires_at || $lockedPkg->expires_at->isFuture())) {
                    $lockedPkg->status = 'active';
                }
                $lockedPkg->save();

                PackageCreditTransaction::create([
                    'customer_package_id' => $lockedPkg->id,
                    'booking_id' => $booking->id,
                    'actor_user_id' => $actorId,
                    'type' => 'credit_released',
                    'minutes_delta' => $mins,
                    'reserved_delta' => -$mins,
                    'consumed_delta' => 0,
                    'released_delta' => $mins,
                    'balance_after_minutes' => $lockedPkg->remainingMinutes(),
                    'reserved_after_minutes' => $lockedPkg->reserved_minutes,
                    'consumed_after_minutes' => $lockedPkg->consumed_minutes,
                    'idempotency_key' => "settle_cancel_booking_{$booking->id}",
                    'reason' => $reason ?: "Released {$mins} mins back to package on eligible cancellation of {$booking->booking_reference}",
                ]);
            } else {
                // Late cancellation: forfeit reserved credits into consumed
                $lockedPkg->reserved_minutes -= $mins;
                $lockedPkg->consumed_minutes += $mins;
                if ($lockedPkg->remainingMinutes() === 0 && $lockedPkg->reserved_minutes === 0) {
                    $lockedPkg->status = 'completed';
                }
                $lockedPkg->save();

                PackageCreditTransaction::create([
                    'customer_package_id' => $lockedPkg->id,
                    'booking_id' => $booking->id,
                    'actor_user_id' => $actorId,
                    'type' => 'credit_consumed',
                    'minutes_delta' => 0,
                    'reserved_delta' => -$mins,
                    'consumed_delta' => $mins,
                    'released_delta' => 0,
                    'balance_after_minutes' => $lockedPkg->remainingMinutes(),
                    'reserved_after_minutes' => $lockedPkg->reserved_minutes,
                    'consumed_after_minutes' => $lockedPkg->consumed_minutes,
                    'idempotency_key' => "settle_cancel_booking_{$booking->id}",
                    'reason' => $reason ?: "Late cancellation forfeiture ({$mins} mins) for {$booking->booking_reference}",
                ]);
            }

            return $lockedPkg;
        });
    }

    /**
     * Admin manual package credit adjustment with immutable ledger + audit log.
     */
    public function adjustCreditsByAdmin(
        CustomerPackage $package,
        int $deltaMinutes,
        int $adminUserId,
        string $reason,
        ?string $newStatus = null,
        ?string $ip = null,
        ?string $userAgent = null
    ): CustomerPackage {
        return DB::transaction(function () use ($package, $deltaMinutes, $adminUserId, $reason, $newStatus, $ip, $userAgent) {
            $lockedPkg = CustomerPackage::whereKey($package->id)->lockForUpdate()->firstOrFail();

            $oldSnapshot = [
                'purchased_minutes' => $lockedPkg->purchased_minutes,
                'reserved_minutes' => $lockedPkg->reserved_minutes,
                'consumed_minutes' => $lockedPkg->consumed_minutes,
                'status' => $lockedPkg->status,
            ];

            $newPurchased = $lockedPkg->purchased_minutes + $deltaMinutes;
            $minimumAllowed = $lockedPkg->reserved_minutes + $lockedPkg->consumed_minutes;
            abort_if(
                $newPurchased < $minimumAllowed,
                422,
                'Adjustment would result in negative remaining package credits.'
            );

            $lockedPkg->purchased_minutes = $newPurchased;
            if ($newStatus !== null) {
                $lockedPkg->status = $newStatus;
            } elseif ($lockedPkg->status === 'completed' && $lockedPkg->remainingMinutes() > 0) {
                $lockedPkg->status = 'active';
            }
            $lockedPkg->save();

            PackageCreditTransaction::create([
                'customer_package_id' => $lockedPkg->id,
                'actor_user_id' => $adminUserId,
                'type' => 'admin_adjustment',
                'minutes_delta' => $deltaMinutes,
                'reserved_delta' => 0,
                'consumed_delta' => 0,
                'released_delta' => 0,
                'balance_after_minutes' => $lockedPkg->remainingMinutes(),
                'reserved_after_minutes' => $lockedPkg->reserved_minutes,
                'consumed_after_minutes' => $lockedPkg->consumed_minutes,
                'reason' => $reason,
                'metadata' => ['new_status' => $lockedPkg->status],
            ]);

            AuditLog::create([
                'user_id' => $adminUserId,
                'action' => 'admin_adjusted_package_credits',
                'entity_type' => 'CustomerPackage',
                'entity_id' => (string) $lockedPkg->id,
                'old_values' => $oldSnapshot,
                'new_values' => [
                    'purchased_minutes' => $lockedPkg->purchased_minutes,
                    'delta_minutes' => $deltaMinutes,
                    'status' => $lockedPkg->status,
                    'reason' => $reason,
                ],
                'ip_address' => $ip,
                'user_agent' => $userAgent,
            ]);

            return $lockedPkg->fresh('transactions');
        });
    }
}
