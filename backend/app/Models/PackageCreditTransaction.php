<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class PackageCreditTransaction extends Model
{
    protected $fillable = [
        'customer_package_id',
        'booking_id',
        'actor_user_id',
        'type',
        'minutes_delta',
        'reserved_delta',
        'consumed_delta',
        'released_delta',
        'balance_after_minutes',
        'reserved_after_minutes',
        'consumed_after_minutes',
        'idempotency_key',
        'reason',
        'metadata',
    ];

    protected $casts = [
        'minutes_delta' => 'integer',
        'reserved_delta' => 'integer',
        'consumed_delta' => 'integer',
        'released_delta' => 'integer',
        'balance_after_minutes' => 'integer',
        'reserved_after_minutes' => 'integer',
        'consumed_after_minutes' => 'integer',
        'metadata' => 'array',
    ];

    public function customerPackage()
    {
        return $this->belongsTo(CustomerPackage::class, 'customer_package_id');
    }

    public function booking()
    {
        return $this->belongsTo(Booking::class, 'booking_id');
    }

    public function actor()
    {
        return $this->belongsTo(User::class, 'actor_user_id');
    }
}
