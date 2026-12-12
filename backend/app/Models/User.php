<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;
use Laravel\Sanctum\HasApiTokens;

class User extends Authenticatable
{
    use HasApiTokens, HasFactory, Notifiable;

    protected $fillable = [
        'name',
        'email',
        'phone',
        'phone_verified_at',
        'role',
        'is_active',
        'password',
    ];

    protected $hidden = [
        'password',
        'remember_token',
    ];

    protected function casts(): array
    {
        return [
            'email_verified_at' => 'datetime',
            'phone_verified_at' => 'datetime',
            'password' => 'hashed',
            'is_active' => 'boolean',
        ];
    }

    public function isAdmin(): bool
    {
        return $this->role === 'admin';
    }

    public function isCustomer(): bool
    {
        return $this->role === 'customer';
    }

    public function isInstructor(): bool
    {
        return $this->role === 'instructor';
    }

    public function isAuthorizedTester(): bool
    {
        if ($this->role === 'tester') {
            return true;
        }

        $testerEmails = config('services.site.tester_emails', []);
        return in_array(strtolower($this->email), array_map('strtolower', (array) $testerEmails));
    }

    public function canAccessDevelopmentPreview(): bool
    {
        return $this->isAdmin() || $this->isAuthorizedTester();
    }

    public function firstName(): string
    {
        $parts = preg_split('/\s+/', trim((string) $this->name)) ?: [];
        return $parts[0] ?? 'there';
    }

    public function customerProfile()
    {
        return $this->hasOne(CustomerProfile::class);
    }

    public function customerPackages()
    {
        return $this->hasMany(CustomerPackage::class, 'customer_id')->orderByDesc('id');
    }

    public function setupTokens()
    {
        return $this->hasMany(CustomerSetupToken::class);
    }

    public function instructor()
    {
        return $this->hasOne(Instructor::class);
    }

    public function bookings()
    {
        return $this->hasMany(Booking::class, 'customer_id');
    }

    public function notifications()
    {
        return $this->hasMany(Notification::class);
    }
}
