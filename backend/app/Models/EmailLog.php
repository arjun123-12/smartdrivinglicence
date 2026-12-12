<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class EmailLog extends Model
{
    protected $fillable = [
        'booking_id',
        'user_id',
        'recipient_email',
        'recipient_role',
        'template_key',
        'idempotency_key',
        'subject',
        'status',
        'attempts',
        'error_message',
        'sent_at',
        'payload',
    ];

    protected $casts = [
        'attempts' => 'integer',
        'sent_at' => 'datetime',
        'payload' => 'array',
    ];

    public function booking()
    {
        return $this->belongsTo(Booking::class);
    }

    public function user()
    {
        return $this->belongsTo(User::class);
    }
}
