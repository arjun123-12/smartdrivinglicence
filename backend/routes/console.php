<?php

use Illuminate\Foundation\Inspiring;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Schedule;

Artisan::command('inspire', function () {
    $this->comment(Inspiring::quote());
})->purpose('Display an inspiring quote');

// Synchronise connected Google Calendars, retry failed event syncs, and check health without workers
Schedule::command('google-calendar:sync')
    ->everyFiveMinutes()
    ->withoutOverlapping()
    ->runInBackground();

Schedule::command('emails:retry-failed')
    ->everyFiveMinutes()
    ->withoutOverlapping();
