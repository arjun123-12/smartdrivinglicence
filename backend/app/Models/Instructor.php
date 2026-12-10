<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class Instructor extends Model
{
    protected $fillable = [
        'user_id',
        'name',
        'email',
        'phone',
        'phone_verified_at',
        'profile_image',
        'vehicle_photo_url',
        'booking_gallery',
        'bio',
        'experience_years',
        'qualifications',
        'verification_status',
        'wwcc_verified',
        'admin_feedback',
        'is_examiner',
        'examiner_accreditation_no',
        'car_transmission',
        'car_make',
        'car_model',
        'car_year',
        'car_rego',
        'car_dual_controls',
        'doc_wwcc_path',
        'doc_licence_path',
        'doc_licence_back_path',
        'doc_permit_path',
        'base_hourly_rate',
        'vort_test_rate',
        'languages',
        'is_active',
        'display_order',
        'google_account_email',
        'google_booking_calendar_id',
        'google_booking_calendar_name',
        'google_selected_calendars',
        'google_calendar_list_cache',
        'google_busy_cache',
        'google_availability_cache',
        'google_connection_status',
        'google_availability_mode',
        'google_availability_calendar_id',
        'google_availability_calendar_name',
        'google_last_synced_at',
        'google_sync_error',
        'travel_buffer_minutes',
        'min_booking_notice_hours',
    ];

    /**
     * Fields hidden from public serialization to protect identity documents and private tokens.
     */
    protected $hidden = [
        'google_access_token',
        'google_calendar_refresh_token',
        'google_channel_id',
        'google_channel_resource_id',
        'doc_wwcc_path',
        'doc_licence_path',
        'doc_licence_back_path',
        'doc_permit_path',
        'car_rego',
    ];

    protected $casts = [
        'google_access_token' => 'encrypted',
        'google_calendar_refresh_token' => 'encrypted',
        'google_token_expires_at' => 'datetime',
        'google_selected_calendars' => 'array',
        'google_calendar_list_cache' => 'array',
        'google_busy_cache' => 'array',
        'google_availability_cache' => 'array',
        'google_last_synced_at' => 'datetime',
        'google_channel_expires_at' => 'datetime',
        'travel_buffer_minutes' => 'integer',
        'min_booking_notice_hours' => 'integer',
        'is_examiner' => 'boolean',
        'wwcc_verified' => 'boolean',
        'car_dual_controls' => 'boolean',
        'is_active' => 'boolean',
        'experience_years' => 'integer',
        'phone_verified_at' => 'datetime',
        'base_hourly_rate' => 'decimal:2',
        'vort_test_rate' => 'decimal:2',
        'languages' => 'array',
        'booking_gallery' => 'array',
        'display_order' => 'integer',
    ];

    public function isApproved(): bool
    {
        return in_array($this->verification_status, ['approved', 'verified']) && $this->is_active;
    }

    public function isPendingReview(): bool
    {
        return $this->verification_status === 'pending_review';
    }

    public function isChangesRequested(): bool
    {
        return $this->verification_status === 'changes_requested';
    }

    public function user()
    {
        return $this->belongsTo(User::class);
    }

    public function examinerCredentials()
    {
        return $this->hasMany(ExaminerCredential::class);
    }

    public function locations()
    {
        return $this->belongsToMany(Location::class, 'instructor_locations');
    }

    public function availabilities()
    {
        return $this->hasMany(InstructorAvailability::class);
    }

    public function exceptions()
    {
        return $this->hasMany(AvailabilityException::class);
    }

    public function bookings()
    {
        return $this->hasMany(Booking::class);
    }

    public function calendarConflicts()
    {
        return $this->hasMany(GoogleCalendarConflict::class);
    }

    public function hasGoogleCalendarConnected(): bool
    {
        return filled($this->google_calendar_refresh_token)
            && $this->google_connection_status !== 'disconnected';
    }

    public function bookingCalendarTitle(): string
    {
        return $this->is_examiner
            ? config('google_calendar.booking_calendar_names.vort', 'A1 Smart Driving - VORT Tests')
            : config('google_calendar.booking_calendar_names.lesson', 'A1 Smart Driving - Driving Lessons');
    }

    public function availabilityCalendarTitle(): string
    {
        return config('google_calendar.availability_calendar_name', 'A1 Smart Driving - Availability');
    }

    public function usesGoogleAvailabilityCalendar(): bool
    {
        return $this->hasGoogleCalendarConnected()
            && $this->google_availability_mode === 'google_calendar'
            && filled($this->google_availability_calendar_id);
    }
}

