<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class Booking extends Model
{
    protected $fillable = [
        'booking_reference',
        'customer_id',
        'instructor_id',
        'service_type_id',
        'package_id',
        'location_id',
        'start_time',
        'end_time',
        'timezone',
        'booking_status',
        'price_snapshot',
        'vort_add_ons',
        'currency',
        'payment_status',
        'expires_at',
        'pickup_address',
        'notes',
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
        'price_snapshot' => 'decimal:2',
        'vort_add_ons' => 'array',
    ];

    public function customer()
    {
        return $this->belongsTo(User::class, 'customer_id');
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

