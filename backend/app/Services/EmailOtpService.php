<?php

namespace App\Services;

use App\Mail\InstructorLoginOtpMail;
use App\Models\EmailOtp;
use Carbon\Carbon;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Mail;
use Illuminate\Validation\ValidationException;

class EmailOtpService
{
    /**
     * Normalize an email address for consistent lookup and storage.
     */
    public function normalizeEmail(?string $email): string
    {
        $normalized = strtolower(trim((string) $email));
        if ($normalized === '' || !filter_var($normalized, FILTER_VALIDATE_EMAIL)) {
            throw ValidationException::withMessages([
                'email' => ['Please provide a valid email address.'],
            ]);
        }

        return $normalized;
    }

    /**
     * Generate and email a secure one-time verification code with cooldown and expiry.
     */
    public function sendOtp(string $rawEmail, string $purpose = 'instructor_login', ?string $recipientName = null): array
    {
        $email = $this->normalizeEmail($rawEmail);

        // Check 60-second resend cooldown
        $recentOtp = EmailOtp::where('email', $email)
            ->where('purpose', $purpose)
            ->where('is_used', false)
            ->where('resend_after', '>', Carbon::now())
            ->orderBy('id', 'desc')
            ->first();

        if ($recentOtp) {
            $remaining = Carbon::now()->diffInSeconds($recentOtp->resend_after, false);
            if ($remaining > 0) {
                throw ValidationException::withMessages([
                    'email' => ["Please wait {$remaining} seconds before requesting a new code."],
                ]);
            }
        }

        // Generate cryptographic 6-digit random code
        $code = str_pad((string) random_int(100000, 999999), 6, '0', STR_PAD_LEFT);

        $otp = EmailOtp::create([
            'email' => $email,
            'otp_code' => $code,
            'purpose' => $purpose,
            'expires_at' => Carbon::now()->addMinutes(10),
            'attempts' => 0,
            'resend_after' => Carbon::now()->addSeconds(60),
            'is_used' => false,
        ]);

        try {
            Mail::to($email)->send(new InstructorLoginOtpMail($code, $recipientName, 10));
        } catch (\Throwable $error) {
            $otp->delete();
            Log::error('OTP email delivery failed.', [
                'email' => $email,
                'purpose' => $purpose,
                'error' => $error->getMessage(),
            ]);
            abort(503, 'The verification email could not be sent. Please try again later.');
        }

        EmailOtp::where('email', $email)
            ->where('purpose', $purpose)
            ->where('id', '<', $otp->id)
            ->where('is_used', false)
            ->delete();

        return [
            'status' => 'success',
            'message' => "Verification code sent to {$email}.",
            'email' => $email,
            'cooldown_seconds' => 60,
            'expires_in_seconds' => 600,
            'debug_otp' => app()->environment('local', 'testing') && config('mail.default') === 'log' ? $code : null,
        ];
    }

    /**
     * Verify a submitted email OTP with attempt tracking, single-use, and expiration.
     */
    public function verifyOtp(string $rawEmail, string $code, string $purpose = 'instructor_login'): bool
    {
        $email = $this->normalizeEmail($rawEmail);
        $cleanCode = trim($code);

        $otp = EmailOtp::where('email', $email)
            ->where('purpose', $purpose)
            ->orderBy('id', 'desc')
            ->first();

        if (!$otp || $otp->expires_at < Carbon::now()) {
            throw ValidationException::withMessages([
                'code' => ['The verification code has expired. Please request a new code.'],
            ]);
        }

        if ($otp->is_used || $otp->attempts >= 5) {
            $otp->update(['is_used' => true]);
            throw ValidationException::withMessages([
                'code' => ['Maximum incorrect attempts exceeded. Please request a new verification code.'],
            ]);
        }

        if (!hash_equals((string) $otp->otp_code, $cleanCode)) {
            $otp->increment('attempts');
            $remaining = 5 - $otp->attempts;

            if ($remaining <= 0) {
                $otp->update(['is_used' => true]);
                throw ValidationException::withMessages([
                    'code' => ['Maximum incorrect attempts exceeded. Please request a new verification code.'],
                ]);
            }

            throw ValidationException::withMessages([
                'code' => ["Incorrect verification code. {$remaining} attempts remaining."],
            ]);
        }

        // Code matches: invalidate immediately for single-use security
        $otp->update(['is_used' => true]);

        return true;
    }
}
