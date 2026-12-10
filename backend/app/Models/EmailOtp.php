<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class EmailOtp extends Model
{
    protected $fillable = [
        'email',
        'otp_code',
        'purpose',
        'expires_at',
        'attempts',
        'resend_after',
        'is_used',
    ];

    protected $casts = [
        'expires_at' => 'datetime',
        'resend_after' => 'datetime',
        'attempts' => 'integer',
        'is_used' => 'boolean',
    ];
}
