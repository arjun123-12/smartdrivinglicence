<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Facades\DB;

class Booking extends Model
{
    protected $fillable = [
        'booking_reference',
        'customer_id',
        'instructor_id',
        'service_type_id',
        'package_id',
        'customer_package_id',
        'location_id',
        'start_time',
        'end_time',
        'lesson_duration_minutes',
        'package_credits_used_minutes',
        'timezone',
        'booking_status',
        'price_snapshot',
        'vort_add_ons',
        'currency',
        'payment_status',
        'booking_payment_type',
        'expires_at',
        'pickup_address',
        'pickup_suburb',
        'pickup_postcode',
        'pickup_latitude',
        'pickup_longitude',
        'notes',
        'was_newly_registered',
        'cancellation_reason',
        'cancelled_at',
        'rescheduled_from_id',
        'google_event_id',
        'google_calendar_id',
        'google_sync_status',
        'google_synced_at',
        'google_sync_error',
        'google_sync_attempts',
    ];

    protected $casts = [
        'start_time' => 'datetime',
        'end_time' => 'datetime',
        'cancelled_at' => 'datetime',
        'expires_at' => 'datetime',
        'google_synced_at' => 'datetime',
        'google_sync_attempts' => 'integer',
        'lesson_duration_minutes' => 'integer',
        'package_credits_used_minutes' => 'integer',
        'was_newly_registered' => 'boolean',
        'pickup_latitude' => 'float',
        'pickup_longitude' => 'float',
        'price_snapshot' => 'decimal:2',
        'vort_add_ons' => 'array',
    ];

    public function durationMinutes(): int
    {
        if ($this->lesson_duration_minutes && $this->lesson_duration_minutes > 0) {
            return (int) $this->lesson_duration_minutes;
        }
        if ($this->start_time && $this->end_time) {
            return max(15, (int) $this->start_time->diffInMinutes($this->end_time));
        }
        return max(15, (int) ($this->serviceType?->default_duration_minutes ?? 60));
    }

    public function customer()
    {
        return $this->belongsTo(User::class, 'customer_id');
    }

    public function checkoutLessons()
    {
        return $this->hasMany(self::class, 'checkout_booking_id');
    }

    public function updateCheckoutHold(array $attributes): void
    {
        DB::transaction(function () use ($attributes) {
            $current = self::whereKey($this->id)->lockForUpdate()->firstOrFail();
            if ($current->payment_status === 'paid') {
                return;
            }
            $this->update($attributes);
            $this->checkoutLessons()->where('booking_status', 'pending')->update($attributes);
        });
    }

    public function instructor()
    {
        return $this->belongsTo(Instructor::class);
    }

    public function serviceType()
    {
        return $this->belongsTo(ServiceType::class);
    }

    public function package()
    {
        return $this->belongsTo(LessonPackage::class, 'package_id');
    }

    public function customerPackage()
    {
        return $this->belongsTo(CustomerPackage::class, 'customer_package_id');
    }

    public function emailLogs()
    {
        return $this->hasMany(EmailLog::class);
    }

    public function creditTransactions()
    {
        return $this->hasMany(PackageCreditTransaction::class);
    }

    public function location()
    {
        return $this->belongsTo(Location::class);
    }

    public function items()
    {
        return $this->hasMany(BookingItem::class);
    }

    public function payments()
    {
        return $this->hasMany(Payment::class);
    }

    public function latestPayment()
    {
        return $this->hasOne(Payment::class)->latestOfMany();
    }
}

