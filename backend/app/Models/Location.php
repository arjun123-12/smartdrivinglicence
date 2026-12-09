<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Rules\Exists;

class Location extends Model
{
    protected $fillable = [
        'name',
        'postcode',
        'state',
        'city',
        'street_address',
        'test_centre_name',
        'is_test_centre',
        'is_active',
    ];

    protected $casts = [
        'is_test_centre' => 'boolean',
        'is_active' => 'boolean',
    ];

    protected $hidden = ['street_address'];

    public function scopePubliclyAvailable(Builder $query): Builder
    {
        return $query->whereNull('locations.admin_deleted_at')->where('locations.is_active', true);
    }

    public static function activeRule(): Exists
    {
        return Rule::exists('locations', 'id')->where('is_active', true)->whereNull('admin_deleted_at');
    }

    public function instructors()
    {
        return $this->belongsToMany(Instructor::class, 'instructor_locations');
    }

    public function bookings()
    {
        return $this->hasMany(Booking::class);
    }
}

