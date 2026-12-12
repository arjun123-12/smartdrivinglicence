<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class CustomerSetupToken extends Model
{
    protected $fillable = [
        'user_id',
        'token_hash',
        'purpose',
        'expires_at',
        'used_at',
        'created_ip',
    ];

    protected $hidden = [
        'token_hash',
    ];

    protected $casts = [
        'expires_at' => 'datetime',
        'used_at' => 'datetime',
    ];

    public function user()
    {
        return $this->belongsTo(User::class);
    }

    public function isValid(): bool
    {
        return $this->used_at === null && $this->expires_at !== null && $this->expires_at->isFuture();
    }
}
