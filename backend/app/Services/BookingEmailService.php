<?php

namespace App\Services;

use App\Mail\CustomerAccountSetupMail;
use App\Mail\CustomerBookingConfirmationMail;
use App\Mail\InstructorNewBookingMail;
use App\Models\Booking;
use App\Models\EmailLog;
use App\Models\Setting;
use App\Models\User;
use Carbon\Carbon;
use Illuminate\Mail\Mailable;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Mail;

class BookingEmailService
{
    public function __construct(
        protected CustomerAuthSetupService $setupService
    ) {
    }

    private function frontendBaseUrl(): string
    {
        return rtrim((string) (config('app.frontend_url') ?: env('FRONTEND_URL', 'https://a1smartdriving.com.au')), '/');
    }

    private function formatDurationLabel(int $minutes): string
    {
        if ($minutes < 60) {
            return "{$minutes} minutes";
        }
        $hours = $minutes / 60;
        $label = fmod($minutes, 60) === 0.0
            ? (string) (int) $hours
            : number_format($hours, 1);

        return "{$label} hour" . ((float) $label === 1.0 ? '' : 's') . " ({$minutes} mins)";
    }

    private function buildBookingTemplateDetails(Booking $booking): array
    {
        $booking->loadMissing(['customer', 'instructor.user', 'serviceType', 'package', 'location', 'latestPayment']);
        $tz = $booking->timezone ?: config('google_calendar.timezone', 'Australia/Adelaide');
        $rawStart = $booking->getRawOriginal('start_time') ?: $booking->start_time;
        $rawEnd = $booking->getRawOriginal('end_time') ?: $booking->end_time;
        $start = Carbon::parse($rawStart, $tz);
        $end = Carbon::parse($rawEnd, $tz);

        $durationMins = $booking->durationMinutes();
        $lessonOrPackage = $booking->package
            ? "{$booking->package->name} (" . rtrim(rtrim(number_format((float) $booking->package->lesson_hours, 2, '.', ''), '0'), '.') . ' hrs total)'
            : ($booking->serviceType?->name ?? 'Driving Lesson');

        $isCreditBooking = $booking->booking_payment_type === 'package_credit';
        $amountDisplay = $isCreditBooking
            ? 'Package Credits Applied'
            : '$' . number_format((float) $booking->price_snapshot, 2) . ' ' . ($booking->currency ?: 'AUD');
        $paymentStatusLabel = $isCreditBooking
            ? 'Confirmed via Package Credit'
            : ($booking->payment_status === 'paid' ? 'Paid & Verified' : ucfirst((string) $booking->payment_status));

        $frontendUrl = $this->frontendBaseUrl();

        return [
            'booking_reference' => $booking->booking_reference,
            'customer_name' => $booking->customer?->name ?? 'Valued Customer',
            'customer_email' => $booking->customer?->email ?? '',
            'customer_phone' => $booking->customer?->phone ?? '',
            'instructor_name' => $booking->instructor?->name ?? $booking->instructor_name_snapshot ?? 'Assigned Instructor',
            'lesson_or_package_name' => $lessonOrPackage,
            'lesson_type' => $booking->serviceType?->name ?? $lessonOrPackage,
            'duration_label' => $this->formatDurationLabel($durationMins),
            'booking_address' => $booking->pickup_address ?: ($booking->location?->name ? "{$booking->location->name}, SA" : 'Adelaide, SA'),
            'display_date' => $start->format('l, j F Y'),
            'display_time' => $start->format('g:i A') . ' - ' . $end->format('g:i A'),
            'payment_amount_display' => $amountDisplay,
            'payment_status_label' => $paymentStatusLabel,
            'dashboard_url' => "{$frontendUrl}/dashboard",
            'instructor_dashboard_url' => "{$frontendUrl}/instructor/status",
            'cancellation_hours' => max(0, (int) Setting::get('cancellation_hours', 24)),
        ];
    }

    /**
     * Send customer booking confirmation email idempotently.
     */
    public function sendCustomerBookingConfirmation(Booking $booking): ?EmailLog
    {
        $booking->loadMissing('customer');
        $email = strtolower(trim((string) $booking->customer?->email));
        if ($email === '' || !filter_var($email, FILTER_VALIDATE_EMAIL)) {
            return null;
        }

        $details = $this->buildBookingTemplateDetails($booking);
        $idempotencyKey = "customer_confirm_booking_{$booking->id}";
        $subject = "Booking Confirmed ({$booking->booking_reference}) — A1 Smart Driving";

        return $this->deliverIdempotent(
            idempotencyKey: $idempotencyKey,
            recipientEmail: $email,
            recipientRole: 'customer',
            templateKey: 'customer_booking_confirmation',
            subject: $subject,
            bookingId: $booking->id,
            userId: $booking->customer_id,
            payload: $details,
            mailableFactory: fn () => new CustomerBookingConfirmationMail($details)
        );
    }

    /**
     * Send new booking alert ONLY to the assigned instructor or examiner.
     */
    public function sendInstructorNewBooking(Booking $booking): ?EmailLog
    {
        $booking->loadMissing(['instructor.user', 'serviceType', 'location', 'customer']);
        $instructor = $booking->instructor;
        if (!$instructor) {
            return null;
        }

        $email = strtolower(trim((string) ($instructor->email ?: $instructor->user?->email)));
        if ($email === '' || !filter_var($email, FILTER_VALIDATE_EMAIL)) {
            return null;
        }

        $details = $this->buildBookingTemplateDetails($booking);
        $idempotencyKey = "instructor_confirm_booking_{$booking->id}";
        $subject = "New Booking Assigned ({$booking->booking_reference}) — {$details['lesson_type']}";

        return $this->deliverIdempotent(
            idempotencyKey: $idempotencyKey,
            recipientEmail: $email,
            recipientRole: 'instructor',
            templateKey: 'instructor_new_booking',
            subject: $subject,
            bookingId: $booking->id,
            userId: $instructor->user_id,
            payload: $details,
            mailableFactory: fn () => new InstructorNewBookingMail($details)
        );
    }

    /**
     * Send welcome & signed password-setup link ONLY to newly created customer accounts.
     */
    public function sendCustomerAccountSetup(User $user, bool $isReset = false, ?Booking $booking = null): ?EmailLog
    {
        $email = strtolower(trim((string) $user->email));
        if ($email === '' || !filter_var($email, FILTER_VALIDATE_EMAIL)) {
            return null;
        }

        $purpose = $isReset ? 'password_reset' : 'account_setup';
        $expiryMinutes = $isReset ? 60 : 1440;
        $idempotencyKey = $isReset
            ? "customer_pwd_reset_{$user->id}_" . bin2hex(random_bytes(6))
            : "customer_welcome_setup_{$user->id}";

        if (!$isReset) {
            $alreadySent = EmailLog::where('idempotency_key', $idempotencyKey)
                ->where('status', 'sent')
                ->first();
            if ($alreadySent) {
                return $alreadySent;
            }
        }

        $tokenBundle = $this->setupService->issueSetupToken($user, $purpose, $expiryMinutes, request()?->ip());
        $frontendUrl = $this->frontendBaseUrl();

        $details = [
            'first_name' => $user->firstName(),
            'email' => $email,
            'setup_url' => $tokenBundle['url'],
            'expires_hours' => $tokenBundle['expires_hours'],
            'dashboard_url' => "{$frontendUrl}/dashboard",
            'is_reset' => $isReset,
        ];

        $subject = $isReset
            ? 'Reset Your A1 Smart Driving Password'
            : 'Welcome to A1 Smart Driving — Set Up Your Account';

        return $this->deliverIdempotent(
            idempotencyKey: $idempotencyKey,
            recipientEmail: $email,
            recipientRole: 'customer',
            templateKey: $isReset ? 'customer_password_reset' : 'customer_account_setup',
            subject: $subject,
            bookingId: $booking?->id,
            userId: $user->id,
            payload: ['user_id' => $user->id, 'is_reset' => $isReset],
            mailableFactory: fn () => new CustomerAccountSetupMail($details)
        );
    }

    /**
     * Dispatch all post-confirmation emails safely and idempotently.
     */
    public function sendConfirmedBookingEmails(Booking $booking, ?User $newlyCreatedCustomer = null): void
    {
        $this->sendCustomerBookingConfirmation($booking);
        $this->sendInstructorNewBooking($booking);

        if ($newlyCreatedCustomer || $booking->was_newly_registered) {
            $customer = $newlyCreatedCustomer ?? $booking->customer;
            if ($customer && $customer->isCustomer()) {
                $this->sendCustomerAccountSetup($customer, false, $booking);
            }
        }
    }

    /**
     * Retry a failed EmailLog record safely.
     */
    public function retryEmailLog(EmailLog $log): EmailLog
    {
        if ($log->template_key === 'customer_account_setup' || $log->template_key === 'customer_password_reset') {
            $user = $log->user ?? User::find($log->user_id);
            if (!$user) {
                $log->update(['status' => 'failed', 'error_message' => 'Associated user no longer exists.']);
                return $log->fresh();
            }

            $isReset = $log->template_key === 'customer_password_reset';
            $tokenBundle = $this->setupService->issueSetupToken($user, $isReset ? 'password_reset' : 'account_setup', $isReset ? 60 : 1440);
            $details = [
                'first_name' => $user->firstName(),
                'email' => $log->recipient_email,
                'setup_url' => $tokenBundle['url'],
                'expires_hours' => $tokenBundle['expires_hours'],
                'dashboard_url' => $this->frontendBaseUrl() . '/dashboard',
                'is_reset' => $isReset,
            ];

            return $this->attemptSend($log, new CustomerAccountSetupMail($details));
        }

        $booking = $log->booking ?? ($log->booking_id ? Booking::find($log->booking_id) : null);
        $details = $booking ? $this->buildBookingTemplateDetails($booking) : ($log->payload ?? []);

        if ($log->template_key === 'instructor_new_booking') {
            return $this->attemptSend($log, new InstructorNewBookingMail($details));
        }

        return $this->attemptSend($log, new CustomerBookingConfirmationMail($details));
    }

    private function deliverIdempotent(
        string $idempotencyKey,
        string $recipientEmail,
        string $recipientRole,
        string $templateKey,
        string $subject,
        ?int $bookingId,
        ?int $userId,
        array $payload,
        callable $mailableFactory
    ): EmailLog {
        $log = EmailLog::firstOrCreate(
            ['idempotency_key' => $idempotencyKey],
            [
                'booking_id' => $bookingId,
                'user_id' => $userId,
                'recipient_email' => $recipientEmail,
                'recipient_role' => $recipientRole,
                'template_key' => $templateKey,
                'subject' => $subject,
                'status' => 'pending',
                'attempts' => 0,
                'payload' => $payload,
            ]
        );

        if ($log->status === 'sent') {
            return $log;
        }

        return $this->attemptSend($log, $mailableFactory());
    }

    private function attemptSend(EmailLog $log, Mailable $mailable): EmailLog
    {
        $log->attempts = (int) $log->attempts + 1;

        try {
            Mail::to($log->recipient_email)->send($mailable);
            $log->status = 'sent';
            $log->sent_at = Carbon::now();
            $log->error_message = null;
            $log->save();
        } catch (\Throwable $e) {
            $log->status = 'failed';
            $log->error_message = substr($e->getMessage(), 0, 1000);
            $log->save();

            Log::error('BookingEmailService failed delivering email.', [
                'email_log_id' => $log->id,
                'template_key' => $log->template_key,
                'recipient' => $log->recipient_email,
                'error' => $e->getMessage(),
            ]);
        }

        return $log;
    }
}
