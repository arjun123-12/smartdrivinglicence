<?php

namespace App\Mail;

use Illuminate\Mail\Mailable;
use Illuminate\Mail\Mailables\Content;
use Illuminate\Mail\Mailables\Envelope;
use Illuminate\Queue\SerializesModels;

class CustomerAccountSetupMail extends Mailable
{
    use SerializesModels;

    public function __construct(public array $details)
    {
    }

    public function envelope(): Envelope
    {
        $isReset = !empty($this->details['is_reset']);
        return new Envelope(
            subject: $isReset
                ? 'Reset Your A1 Smart Driving Password'
                : 'Welcome to A1 Smart Driving — Set Up Your Account',
        );
    }

    public function content(): Content
    {
        return new Content(
            view: 'emails.customer-account-setup',
        );
    }
}
