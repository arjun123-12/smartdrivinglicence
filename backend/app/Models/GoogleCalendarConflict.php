<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class GoogleCalendarConflict extends Model
{
    protected $fillable = [
        'instructor_id',
        'booking_id',
        'conflict_type',
        'severity',
        'title',
        'details',
        'event_start',
        'event_end',
        'google_event_id',
        'status',
        'detected_at',
        'resolved_at',
        'resolved_by',
        'resolution_note',
    ];

    protected $casts = [
        'event_start' => 'datetime',
        'event_end' => 'datetime',
        'detected_at' => 'datetime',
        'resolved_at' => 'datetime',
    ];

    public function instructor()
    {
        return $this->belongsTo(Instructor::class);
    }

    public function booking()
    {
        return $this->belongsTo(Booking::class);
    }

    public function resolver()
    {
        return $this->belongsTo(User::class, 'resolved_by');
    }
}
