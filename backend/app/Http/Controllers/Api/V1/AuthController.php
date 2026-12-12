<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\CustomerProfile;
use App\Models\User;
use App\Services\BookingEmailService;
use App\Services\CustomerAuthSetupService;
use App\Services\EmailOtpService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Validation\ValidationException;

class AuthController extends Controller
{
    /**
     * Authenticate user and issue Sanctum token.
     */
    public function login(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'email' => 'required|email',
            'password' => 'required|string',
            'audience' => 'sometimes|in:admin,customer',
        ]);

        $user = User::where('email', $validated['email'])->first();

        if (!$user || !Hash::check($validated['password'], $user->password)
            || (isset($validated['audience']) && $user->role !== $validated['audience'])) {
            throw ValidationException::withMessages([
                'email' => ['The provided credentials do not match our records.'],
            ]);
        }

        if (!$user->is_active) {
            return response()->json([
                'status' => 'error',
                'message' => 'Your account has been deactivated. Please contact support.',
            ], 403);
        }

        $isDevMode = (bool) config('services.site.development_mode', false);
        $canPreview = $user->canAccessDevelopmentPreview();

        if ($request->boolean('require_preview') && !$canPreview) {
            return response()->json([
                'status' => 'error',
                'message' => 'Access denied: Only administrators and explicitly authorized testers have preview access during development mode.',
            ], 403);
        }

        // Revoke prior tokens if any, or generate fresh one
        $token = $user->createToken('auth-token', [$user->role])->plainTextToken;

        return response()->json([
            'status' => 'success',
            'message' => 'Login successful',
            'token' => $token,
            'development_mode' => $isDevMode,
            'can_preview' => $canPreview,
            'user' => [
                'id' => $user->id,
                'name' => $user->name,
                'email' => $user->email,
                'phone' => $user->phone,
                'role' => $user->role,
                'is_admin' => $user->isAdmin(),
                'is_tester' => $user->isAuthorizedTester(),
                'can_preview' => $canPreview,
                'customer_profile' => $user->customerProfile,
            ],
        ]);
    }

    /**
     * Register a new customer account.
     */
    public function register(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'name' => 'required|string|max:255',
            'email' => 'required|string|email|max:255|unique:users',
            'password' => 'required|string|min:8|confirmed',
            'phone' => 'nullable|string|max:25',
            'suburb' => 'nullable|string|max:100',
            'postcode' => 'nullable|string|max:10',
            'licence_type' => 'nullable|string|in:learner,provisional_1,provisional_2,full,international',
        ]);

        $user = User::create([
            'name' => $validated['name'],
            'email' => $validated['email'],
            'phone' => $validated['phone'] ?? null,
            'password' => Hash::make($validated['password']),
            'role' => 'customer',
            'is_active' => true,
        ]);

        $customerProfile = CustomerProfile::create([
            'user_id' => $user->id,
            'licence_state' => 'SA',
            'licence_type' => $validated['licence_type'] ?? 'learner',
            'suburb' => $validated['suburb'] ?? null,
            'postcode' => $validated['postcode'] ?? null,
        ]);

        $token = $user->createToken('auth-token', ['customer'])->plainTextToken;

        try {
            app(BookingEmailService::class)->sendCustomerAccountSetup($user, false);
        } catch (\Throwable) {
            // Non-blocking on public registration
        }

        return response()->json([
            'status' => 'success',
            'message' => 'Account created successfully',
            'token' => $token,
            'user' => [
                'id' => $user->id,
                'name' => $user->name,
                'email' => $user->email,
                'phone' => $user->phone,
                'role' => $user->role,
                'is_admin' => false,
                'customer_profile' => $customerProfile,
            ],
        ], 201);
    }

    /**
     * Get the authenticated user with details.
     */
    public function me(Request $request): JsonResponse
    {
        $user = $request->user();
        $user->load('customerProfile', 'notifications');

        return response()->json([
            'status' => 'success',
            'user' => [
                'id' => $user->id,
                'name' => $user->name,
                'email' => $user->email,
                'phone' => $user->phone,
                'role' => $user->role,
                'is_admin' => $user->isAdmin(),
                'is_tester' => $user->isAuthorizedTester(),
                'can_preview' => $user->canAccessDevelopmentPreview(),
                'customer_profile' => $user->customerProfile,
                'unread_notifications' => $user->notifications()->whereNull('read_at')->count(),
            ],
        ]);
    }

    /**
     * Update customer profile.
     */
    public function updateProfile(Request $request): JsonResponse
    {
        $user = $request->user();

        $validated = $request->validate([
            'name' => 'required|string|max:255',
            'phone' => 'nullable|string|max:25',
            'licence_number' => 'nullable|string|max:50',
            'licence_state' => 'nullable|string|max:10',
            'licence_type' => 'nullable|string|in:learner,provisional_1,provisional_2,full,international',
            'date_of_birth' => 'nullable|date',
            'emergency_contact_name' => 'nullable|string|max:255',
            'emergency_contact_phone' => 'nullable|string|max:25',
            'address' => 'nullable|string|max:255',
            'suburb' => 'nullable|string|max:100',
            'postcode' => 'nullable|string|max:10',
            'notes' => 'nullable|string',
        ]);

        $user->update([
            'name' => $validated['name'],
            'phone' => $validated['phone'] ?? $user->phone,
        ]);

        $profile = CustomerProfile::firstOrCreate(['user_id' => $user->id]);
        $profile->update([
            'licence_number' => $validated['licence_number'] ?? $profile->licence_number,
            'licence_state' => $validated['licence_state'] ?? $profile->licence_state ?? 'SA',
            'licence_type' => $validated['licence_type'] ?? $profile->licence_type,
            'date_of_birth' => $validated['date_of_birth'] ?? $profile->date_of_birth,
            'emergency_contact_name' => $validated['emergency_contact_name'] ?? $profile->emergency_contact_name,
            'emergency_contact_phone' => $validated['emergency_contact_phone'] ?? $profile->emergency_contact_phone,
            'address' => $validated['address'] ?? $profile->address,
            'suburb' => $validated['suburb'] ?? $profile->suburb,
            'postcode' => $validated['postcode'] ?? $profile->postcode,
            'notes' => $validated['notes'] ?? $profile->notes,
        ]);

        return response()->json([
            'status' => 'success',
            'message' => 'Profile updated successfully',
            'user' => [
                'id' => $user->id,
                'name' => $user->name,
                'email' => $user->email,
                'phone' => $user->phone,
                'role' => $user->role,
                'is_admin' => $user->isAdmin(),
                'customer_profile' => $profile,
            ],
        ]);
    }

    /**
     * Change user password.
     */
    public function changePassword(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'current_password' => 'required|string',
            'password' => 'required|string|min:8|confirmed',
        ]);

        $user = $request->user();

        if (!Hash::check($validated['current_password'], $user->password)) {
            throw ValidationException::withMessages([
                'current_password' => ['The current password is incorrect.'],
            ]);
        }

        $user->update([
            'password' => Hash::make($validated['password']),
        ]);

        return response()->json([
            'status' => 'success',
            'message' => 'Password changed successfully',
        ]);
    }

    /**
     * Step 5 Booking check: check whether an email already belongs to a registered account
     * without leaking any personal data or automatically authenticating.
     */
    public function checkBookingEmail(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'email' => 'required|email|max:255',
        ]);

        $email = strtolower(trim($validated['email']));
        $existing = User::where('email', $email)->first();

        if (!$existing) {
            return response()->json([
                'status' => 'success',
                'exists' => false,
                'is_customer' => false,
                'role_conflict' => false,
                'message' => null,
            ]);
        }

        $isCustomer = $existing->isCustomer();

        return response()->json([
            'status' => 'success',
            'exists' => true,
            'is_customer' => $isCustomer,
            'role_conflict' => !$isCustomer,
            'message' => $isCustomer
                ? 'An account with this email already exists. Please sign in or verify your email with a one-time code to continue with your booking.'
                : 'This email is registered to an instructor or administrator account. Please sign out or enter a customer email address.',
        ]);
    }

    /**
     * Send one-time email verification code for an existing customer signing in during booking Step 5.
     */
    public function sendBookingVerificationOtp(Request $request, EmailOtpService $otpService): JsonResponse
    {
        $validated = $request->validate([
            'email' => 'required|email|max:255',
        ]);

        $email = $otpService->normalizeEmail($validated['email']);
        $user = User::where('email', $email)->first();

        if (!$user || !$user->isCustomer()) {
            return response()->json([
                'status' => 'error',
                'message' => 'No customer account matches that email address.',
            ], 422);
        }

        if (!$user->is_active) {
            return response()->json([
                'status' => 'error',
                'message' => 'Your customer account is inactive. Please contact support.',
            ], 403);
        }

        return response()->json($otpService->sendOtp($email, 'customer_booking_login', $user->firstName()));
    }

    /**
     * Verify customer email OTP and issue Sanctum session token while preserving booking state.
     */
    public function verifyBookingVerificationOtp(Request $request, EmailOtpService $otpService): JsonResponse
    {
        $validated = $request->validate([
            'email' => 'required|email|max:255',
            'code' => 'required|string|size:6',
        ]);

        $email = $otpService->normalizeEmail($validated['email']);
        $otpService->verifyOtp($email, $validated['code'], 'customer_booking_login');

        $user = User::where('email', $email)->with('customerProfile')->firstOrFail();
        if (!$user->isCustomer() || !$user->is_active) {
            return response()->json([
                'status' => 'error',
                'message' => 'Unable to sign in with this account.',
            ], 403);
        }

        $user->forceFill(['email_verified_at' => $user->email_verified_at ?? now()])->save();
        $token = $user->createToken('auth-token', ['customer'])->plainTextToken;

        return response()->json([
            'status' => 'success',
            'message' => 'Email verified. Welcome back!',
            'token' => $token,
            'user' => [
                'id' => $user->id,
                'name' => $user->name,
                'email' => $user->email,
                'phone' => $user->phone,
                'role' => $user->role,
                'is_admin' => false,
                'customer_profile' => $user->customerProfile,
            ],
        ]);
    }

    /**
     * Verify signed single-use customer password setup / reset link.
     */
    public function verifyPasswordSetup(Request $request, CustomerAuthSetupService $setupService): JsonResponse
    {
        $validated = $request->validate([
            'email' => 'required|email',
            'token' => 'required|string|min:16',
            'purpose' => 'nullable|in:account_setup,password_reset',
            'expires' => 'nullable|integer',
            'sig' => 'nullable|string',
        ]);

        $record = $setupService->verifyToken(
            $validated['email'],
            $validated['token'],
            $validated['purpose'] ?? 'account_setup',
            isset($validated['expires']) ? (int) $validated['expires'] : null,
            $validated['sig'] ?? null
        );

        if (!$record) {
            return response()->json([
                'status' => 'error',
                'valid' => false,
                'message' => 'This link is invalid, already used, or has expired.',
            ], 422);
        }

        return response()->json([
            'status' => 'success',
            'valid' => true,
            'first_name' => $record->user?->firstName() ?? 'there',
            'email' => strtolower(trim($validated['email'])),
        ]);
    }

    /**
     * Complete password setup/reset using single-use signed token (no plain-text password emails).
     */
    public function completePasswordSetup(Request $request, CustomerAuthSetupService $setupService): JsonResponse
    {
        $validated = $request->validate([
            'email' => 'required|email',
            'token' => 'required|string|min:16',
            'password' => 'required|string|min:8|confirmed',
            'purpose' => 'nullable|in:account_setup,password_reset',
            'expires' => 'nullable|integer',
            'sig' => 'nullable|string',
        ]);

        $result = $setupService->consumeAndSetPassword(
            $validated['email'],
            $validated['token'],
            $validated['password'],
            $validated['purpose'] ?? 'account_setup',
            isset($validated['expires']) ? (int) $validated['expires'] : null,
            $validated['sig'] ?? null
        );

        $user = $result['user'];

        return response()->json([
            'status' => 'success',
            'message' => 'Your password has been saved and you are now signed in.',
            'token' => $result['token'],
            'user' => [
                'id' => $user->id,
                'name' => $user->name,
                'email' => $user->email,
                'phone' => $user->phone,
                'role' => $user->role,
                'is_admin' => $user->isAdmin(),
                'customer_profile' => $user->customerProfile,
            ],
        ]);
    }

    /**
     * Send password reset link for customers without exposing account existence.
     */
    public function forgotPassword(Request $request, BookingEmailService $emailService): JsonResponse
    {
        $validated = $request->validate([
            'email' => 'required|email|max:255',
        ]);

        $email = strtolower(trim($validated['email']));
        $user = User::where('email', $email)->first();

        if ($user && $user->isCustomer() && $user->is_active) {
            $emailService->sendCustomerAccountSetup($user, true);
        }

        return response()->json([
            'status' => 'success',
            'message' => 'If a customer account exists for that email address, a secure password reset link has been sent.',
        ]);
    }

    /**
     * Log out and revoke current access token.
     */
    public function logout(Request $request): JsonResponse
    {
        $request->user()->currentAccessToken()?->delete();

        return response()->json([
            'status' => 'success',
            'message' => 'Logged out successfully',
        ]);
    }
}

