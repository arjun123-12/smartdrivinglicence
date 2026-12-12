<?php

namespace App\Models;

use Closure;
use Illuminate\Database\Eloquent\Model;

class LessonPackage extends Model
{
    protected $fillable = [
        'name',
        'slug',
        'short_description',
        'lesson_hours',
        'lesson_count',
        'duration_weeks',
        'original_price',
        'current_price',
        'currency',
        'includes_vort',
        'includes_pickup',
        'is_featured',
        'is_active',
        'display_order',
        'terms',
    ];

    protected $casts = [
        'lesson_hours' => 'decimal:2',
        'lesson_count' => 'integer',
        'duration_weeks' => 'integer',
        'original_price' => 'decimal:2',
        'current_price' => 'decimal:2',
        'includes_vort' => 'boolean',
        'includes_pickup' => 'boolean',
        'is_featured' => 'boolean',
        'is_active' => 'boolean',
        'display_order' => 'integer',
    ];

    public function requiresConfirmation(): bool
    {
        $isKickstarter = $this->slug === 'kickstarter-5h' || preg_match('/^kickstarter\s+5[\s-]*hours?\b/i', trim($this->name));
        if ($isKickstarter && (float) $this->current_price === 1.0) {
            return true;
        }

        return preg_match('/\b(\d+(?:\.\d+)?)[\s-]*hours?\b/i', $this->name, $matches)
            && (float) $matches[1] !== (float) $this->lesson_hours;
    }

    public static function bookableRule(): Closure
    {
        return function (string $attribute, mixed $value, Closure $fail): void {
            $package = static::whereNull('admin_deleted_at')->where('is_active', true)->find($value);
            if (!$package || $package->requiresConfirmation()) {
                $fail('This package is unavailable for online booking. Contact us to confirm the details.');
            }
        };
    }

    public function features()
    {
        return $this->hasMany(PackageFeature::class, 'package_id')->orderBy('display_order');
    }

    public function bookings()
    {
        return $this->hasMany(Booking::class, 'package_id');
    }

    public function customerPackages()
    {
        return $this->hasMany(CustomerPackage::class, 'package_id');
    }
}

