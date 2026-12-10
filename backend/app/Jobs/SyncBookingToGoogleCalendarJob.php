<?php

namespace App\Jobs;

use App\Models\Booking;
use App\Services\CalendarSyncService;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Bus\Dispatchable;
use Illuminate\Queue\InteractsWithQueue;
use Illuminate\Queue\SerializesModels;

class SyncBookingToGoogleCalendarJob implements ShouldQueue
{
    use Dispatchable, InteractsWithQueue, Queueable, SerializesModels;

    public int $tries = 3;

    public array $backoff = [30, 120, 300];

    public function __construct(
        public int $bookingId,
        public ?int $previousInstructorId = null
    ) {
    }

    public function handle(CalendarSyncService $sync): void
    {
        $booking = Booking::with(['instructor', 'serviceType', 'location'])->find($this->bookingId);
        if (!$booking) {
            return;
        }

        if ($booking->booking_status === 'cancelled') {
            $sync->cancelBookingEvent($booking);
            return;
        }

        if ($this->previousInstructorId !== null) {
            $sync->updateBookingEvent($booking, $this->previousInstructorId);
            return;
        }

        $sync->syncConfirmedBooking($booking);
    }
}
