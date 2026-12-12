<?php

namespace App\Services;

use App\Models\CustomerSetupToken;
use App\Models\User;
use Carbon\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;

class CustomerAuthSetupService
{
    private function frontendBaseUrl(): string
    {
        return rtrim((string) (config('app.frontend_url') ?: env('FRONTEND_URL', 'https://a1smartdriving.com.au')), '/');
    }

    private function signPayload(string $email, string $plainToken, string $purpose, int $expiresTimestamp): string
    {
        $key = (string) config('app.key');
        return hash_hmac('sha256', "{$email}|{$plainToken}|{$purpose}|{$expiresTimestamp}", $key);
    }

    /**
     * Issue a signed, single-use, expiring password setup or reset URL without ever storing plain tokens.
     */
    public function issueSetupToken(
        User $user,
        string $purpose = 'account_setup',
        int $expiryMinutes = 1440,
        ?string $ip = null
    ): array {
        $plainToken = bin2hex(random_bytes(32));
        $expiresAt = Carbon::now()->addMinutes($expiryMinutes);
        $expiresTs = $expiresAt->timestamp;
        $normalizedEmail = strtolower(trim($user->email));

        // Invalidate previous unused tokens for the same user & purpose
        CustomerSetupToken::where('user_id', $user->id)
            ->where('purpose', $purpose)
            ->whereNull('used_at')
            ->delete();

        $record = CustomerSetupToken::create([
            'user_id' => $user->id,
            'token_hash' => hash('sha256', $plainToken),
            'purpose' => $purpose,
            'expires_at' => $expiresAt,
            'created_ip' => $ip,
        ]);

        $sig = $this->signPayload($normalizedEmail, $plainToken, $purpose, $expiresTs);
        $setupUrl = $this->frontendBaseUrl()
            . '/setup-password?token=' . urlencode($plainToken)
            . '&email=' . urlencode($normalizedEmail)
            . '&purpose=' . urlencode($purpose)
            . '&expires=' . $expiresTs
            . '&sig=' . urlencode($sig);

        return [
            'record' => $record,
            'url' => $setupUrl,
            'expires_at' => $expiresAt,
            'expires_hours' => max(1, (int) round($expiryMinutes / 60)),
        ];
    }

    /**
     * Verify a password setup/reset token and signature without consuming it yet.
     */
    public function verifyToken(
        string $email,
        string $plainToken,
        string $purpose = 'account_setup',
        ?int $expiresTs = null,
        ?string $signature = null
    ): ?CustomerSetupToken {
        $normalizedEmail = strtolower(trim($email));
        $user = User::where('email', $normalizedEmail)->first();
        if (!$user || !$user->is_active) {
            return null;
        }

        if ($signature !== null && $expiresTs !== null) {
            if (Carbon::now()->timestamp > $expiresTs) {
                return null;
            }
            $expected = $this->signPayload($normalizedEmail, $plainToken, $purpose, $expiresTs);
            if (!hash_equals($expected, $signature)) {
                return null;
            }
        }

        $record = CustomerSetupToken::where('user_id', $user->id)
            ->where('purpose', $purpose)
            ->where('token_hash', hash('sha256', $plainToken))
            ->first();

        if (!$record || !$record->isValid()) {
            return null;
        }

        return $record;
    }

    /**
     * Consume single-use token, update customer password, verify email ownership, and issue Sanctum session.
     */
    public function consumeAndSetPassword(
        string $email,
        string $plainToken,
        string $newPassword,
        string $purpose = 'account_setup',
        ?int $expiresTs = null,
        ?string $signature = null
    ): array {
        return DB::transaction(function () use ($email, $plainToken, $newPassword, $purpose, $expiresTs, $signature) {
            $tokenRecord = $this->verifyToken($email, $plainToken, $purpose, $expiresTs, $signature);
            abort_unless($tokenRecord !== null, 422, 'This password setup link is invalid or has expired. Please request a new link.');

            $lockedToken = CustomerSetupToken::whereKey($tokenRecord->id)->lockForUpdate()->first();
            abort_unless($lockedToken && $lockedToken->isValid(), 422, 'This password setup link has already been used or expired.');

            $user = User::whereKey($lockedToken->user_id)->lockForUpdate()->firstOrFail();
            abort_unless($user->is_active, 403, 'Your account has been deactivated.');

            $lockedToken->update(['used_at' => Carbon::now()]);

            $user->forceFill([
                'password' => Hash::make($newPassword),
                'email_verified_at' => $user->email_verified_at ?? Carbon::now(),
            ])->save();

            CustomerSetupToken::where('user_id', $user->id)
                ->whereNull('used_at')
                ->where('id', '!=', $lockedToken->id)
                ->update(['used_at' => Carbon::now()]);

            $user->load('customerProfile');
            $sanctumToken = $user->createToken('auth-token', [$user->role])->plainTextToken;

            return [
                'user' => $user,
                'token' => $sanctumToken,
            ];
        });
    }
}
