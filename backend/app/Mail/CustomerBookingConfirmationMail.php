<?php

namespace App\Mail;

use Illuminate\Mail\Mailable;
use Illuminate\Mail\Mailables\Content;
use Illuminate\Mail\Mailables\Envelope;
use Illuminate\Queue\SerializesModels;

class CustomerBookingConfirmationMail extends Mailable
{
    use SerializesModels;

    public function __construct(public array $details)
    {
    }

    public function envelope(): Envelope
    {
        $ref = $this->details['booking_reference'] ?? '';
        return new Envelope(
            subject: "Booking Confirmed ({$ref}) — A1 Smart Driving",
        );
    }

    public function content(): Content
    {
        return new Content(
            view: 'emails.customer-booking-confirmation',
        );
    }
}
