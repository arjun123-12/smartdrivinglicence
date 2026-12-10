<?php

namespace App\Jobs;

use App\Models\Booking;
use App\Services\CalendarSyncService;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Bus\Dispatchable;
use Illuminate\Queue\InteractsWithQueue;
use Illuminate\Queue\SerializesModels;

class DeleteBookingFromGoogleCalendarJob implements ShouldQueue
{
    use Dispatchable, InteractsWithQueue, Queueable, SerializesModels;

    public int $tries = 3;

    public array $backoff = [30, 120, 300];

    public function __construct(
        public int $bookingId
    ) {
    }

    public function handle(CalendarSyncService $sync): void
    {
        $booking = Booking::with('instructor')->find($this->bookingId);
        if (!$booking) {
            return;
        }

        $sync->cancelBookingEvent($booking);
    }
}
