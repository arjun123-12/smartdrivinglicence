<?php

return [
    /*
    |--------------------------------------------------------------------------
    | Google Calendar OAuth & Synchronisation Configuration
    |--------------------------------------------------------------------------
    */
    'enabled' => (bool) env('GOOGLE_CALENDAR_ENABLED', false),

    'client_id' => env('GOOGLE_CLIENT_ID', env('GOOGLE_CALENDAR_CLIENT_ID')),

    'client_secret' => env('GOOGLE_CLIENT_SECRET', env('GOOGLE_CALENDAR_CLIENT_SECRET')),

    'redirect_uri' => env(
        'GOOGLE_REDIRECT_URI',
        env('GOOGLE_CALENDAR_REDIRECT_URI', 'https://a1smartdriving.com.au/api/v1/google-calendar/callback')
    ),

    'timezone' => env('GOOGLE_CALENDAR_TIMEZONE', 'Australia/Adelaide'),

    'sync_interval' => (int) env('GOOGLE_CALENDAR_SYNC_INTERVAL', 5),

    /*
    |--------------------------------------------------------------------------
    | Minimum Required OAuth Scopes
    |--------------------------------------------------------------------------
    | - calendar.freebusy: read busy intervals only (never private descriptions)
    | - calendar.calendarlist.readonly: list calendars for selection & primary email
    | - calendar.app.created: create & manage A1 Smart Driving's dedicated booking calendar
    */
    'scopes' => [
        'https://www.googleapis.com/auth/calendar.freebusy',
        'https://www.googleapis.com/auth/calendar.calendarlist.readonly',
        'https://www.googleapis.com/auth/calendar.app.created',
    ],

    'booking_calendar_names' => [
        'lesson' => 'A1 Smart Driving - Driving Lessons',
        'vort' => 'A1 Smart Driving - VORT Tests',
    ],

    'availability_calendar_name' => 'A1 Smart Driving - Availability',
];
