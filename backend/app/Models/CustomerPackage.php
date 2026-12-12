<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class CustomerPackage extends Model
{
    protected $fillable = [
        'customer_id',
        'package_id',
        'booking_id',
        'payment_id',
        'package_name',
        'purchased_minutes',
        'reserved_minutes',
        'consumed_minutes',
        'released_minutes',
        'default_lesson_minutes',
        'includes_vort',
        'status',
        'purchased_at',
        'expires_at',
        'notes',
    ];

    protected $casts = [
        'purchased_minutes' => 'integer',
        'reserved_minutes' => 'integer',
        'consumed_minutes' => 'integer',
        'released_minutes' => 'integer',
        'default_lesson_minutes' => 'integer',
        'includes_vort' => 'boolean',
        'purchased_at' => 'datetime',
        'expires_at' => 'datetime',
    ];

    public function remainingMinutes(): int
    {
        return max(0, (int) $this->purchased_minutes - (int) $this->reserved_minutes - (int) $this->consumed_minutes);
    }

    public function isUsable(?int $requiredMinutes = null): bool
    {
        if ($this->status !== 'active') {
            return false;
        }
        if ($this->expires_at && $this->expires_at->isPast()) {
            return false;
        }
        if ($requiredMinutes !== null) {
            return $this->remainingMinutes() >= $requiredMinutes;
        }

        return $this->remainingMinutes() > 0;
    }

    public function customer()
    {
        return $this->belongsTo(User::class, 'customer_id');
    }

    public function package()
    {
        return $this->belongsTo(LessonPackage::class, 'package_id');
    }

    public function initialBooking()
    {
        return $this->belongsTo(Booking::class, 'booking_id');
    }

    public function payment()
    {
        return $this->belongsTo(Payment::class, 'payment_id');
    }

    public function bookings()
    {
        return $this->hasMany(Booking::class, 'customer_package_id');
    }

    public function transactions()
    {
        return $this->hasMany(PackageCreditTransaction::class, 'customer_package_id')->orderByDesc('id');
    }

    public function toSummaryArray(): array
    {
        $purchased = (int) $this->purchased_minutes;
        $reserved = (int) $this->reserved_minutes;
        $consumed = (int) $this->consumed_minutes;
        $remaining = $this->remainingMinutes();
        $completedOrReserved = min($purchased, $consumed + $reserved);
        $progress = $purchased > 0 ? round(($consumed / $purchased) * 100, 1) : 0;

        $effectiveStatus = $this->status;
        if ($effectiveStatus === 'active' && $this->expires_at && $this->expires_at->isPast()) {
            $effectiveStatus = 'expired';
        } elseif ($effectiveStatus === 'active' && $remaining === 0 && $reserved === 0 && $purchased > 0) {
            $effectiveStatus = 'completed';
        }

        return [
            'id' => $this->id,
            'customer_id' => $this->customer_id,
            'package_id' => $this->package_id,
            'booking_id' => $this->booking_id,
            'package_name' => $this->package_name,
            'purchased_minutes' => $purchased,
            'reserved_minutes' => $reserved,
            'consumed_minutes' => $consumed,
            'released_minutes' => (int) $this->released_minutes,
            'remaining_minutes' => $remaining,
            'total_hours' => round($purchased / 60, 2),
            'completed_hours' => round($consumed / 60, 2),
            'reserved_hours' => round($reserved / 60, 2),
            'remaining_hours' => round($remaining / 60, 2),
            'committed_hours' => round($completedOrReserved / 60, 2),
            'progress_percent' => $progress,
            'default_lesson_minutes' => (int) ($this->default_lesson_minutes ?: 60),
            'includes_vort' => (bool) $this->includes_vort,
            'status' => $effectiveStatus,
            'can_book_lesson' => $effectiveStatus === 'active' && $remaining >= 60,
            'purchased_at' => $this->purchased_at?->toIso8601String(),
            'expires_at' => $this->expires_at?->toIso8601String(),
            'package' => $this->relationLoaded('package') ? $this->package : null,
            'transactions' => $this->relationLoaded('transactions') ? $this->transactions : null,
        ];
    }
}
