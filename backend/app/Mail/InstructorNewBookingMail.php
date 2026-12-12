<?php

namespace App\Mail;

use Illuminate\Mail\Mailable;
use Illuminate\Mail\Mailables\Content;
use Illuminate\Mail\Mailables\Envelope;
use Illuminate\Queue\SerializesModels;

class InstructorNewBookingMail extends Mailable
{
    use SerializesModels;

    public function __construct(public array $details)
    {
    }

    public function envelope(): Envelope
    {
        $ref = $this->details['booking_reference'] ?? '';
        $service = $this->details['lesson_type'] ?? 'New Booking';
        return new Envelope(
            subject: "New Booking Assigned ({$ref}) — {$service}",
        );
    }

    public function content(): Content
    {
        return new Content(
            view: 'emails.instructor-new-booking',
        );
    }
}
