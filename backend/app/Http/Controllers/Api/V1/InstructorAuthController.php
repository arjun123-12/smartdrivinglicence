<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\AuditLog;
use App\Models\Instructor;
use App\Models\User;
use App\Services\EmailOtpService;
use App\Services\SmsService;
use Exception;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpKernel\Exception\HttpException;
use Symfony\Component\HttpFoundation\StreamedResponse;

class InstructorAuthController extends Controller
{
    /**
     * Mobile-friendly instructor registration with document uploads.
     */
    public function signup(Request $request, SmsService $smsService): JsonResponse
    {
        $validated = $request->validate([
            // Account
            'name' => 'required|string|max:255',
            'email' => 'required|email|max:255|unique:users,email|unique:instructors,email',
            'phone' => 'required|string|max:30',
            'password' => 'required|string|min:8|confirmed',
            'application_role' => 'sometimes|in:instructor,examiner',
            'examiner_accreditation_no' => 'required_if:application_role,examiner|nullable|string|max:100',

            // Profile
            'experience_years' => 'required|integer|min:0|max:50',
            'languages' => 'required',
            'bio' => 'required|string|min:20|max:3000',
            'location_ids' => 'required|array|min:1',
            'location_ids.*' => ['required', 'integer', 'distinct', Rule::exists('locations', 'id')->where('is_active', true)],
            'profile_photo' => 'required|image|mimes:jpg,jpeg,png,webp|max:51200',

            // Vehicle
            'car_make' => 'required|string|max:100',
            'car_model' => 'required|string|max:100',
            'car_year' => 'required|integer|min:2010|max:' . (date('Y') + 1),
            'car_transmission' => 'required|in:auto',
            'car_rego' => 'required|string|max:20',

            // Required Accreditation Documents
            'doc_wwcc' => 'required|file|mimes:pdf,jpg,jpeg,png,webp|max:51200',
            'doc_licence' => 'required|file|mimes:pdf,jpg,jpeg,png,webp|max:51200',
            'doc_licence_back' => 'required|file|mimes:pdf,jpg,jpeg,png,webp|max:51200',
            'doc_permit' => 'required|file|mimes:pdf,jpg,jpeg,png,webp|max:51200',
        ]);

        $normalizedPhone = $smsService->normalizePhone($validated['phone']);

        // Check unique phone across users and instructors
        $existingInstructor = $this->findInstructorByPhone($normalizedPhone);
        if ($existingInstructor) {
            throw ValidationException::withMessages([
                'phone' => ['An instructor account with this mobile number already exists. Please log in.'],
            ]);
        }

        $languages = is_array($validated['languages'])
            ? $validated['languages']
            : (json_decode($validated['languages'], true) ?: ['English']);

        $stored = [];
        try {
            $created = DB::transaction(function () use ($request, $validated, $normalizedPhone, $languages, &$stored) {
                // 1. Create User account
                $user = User::create([
                    'name' => $validated['name'],
                    'email' => strtolower(trim($validated['email'])),
                    'phone' => $normalizedPhone,
                    'password' => Hash::make($validated['password']),
                    'role' => 'instructor',
                    'is_active' => true,
                ]);

                $profileImagePath = $request->file('profile_photo')->store('instructors', 'public');
                abort_if($profileImagePath === false, 500, 'The profile photo could not be saved.');
                $stored[] = ['public', $profileImagePath];

                $privateDir = 'instructor_documents/' . $user->id;
                $documents = [];
                foreach (['doc_wwcc', 'doc_licence', 'doc_licence_back', 'doc_permit'] as $field) {
                    $path = $request->file($field)->store($privateDir, 'local');
                    abort_if($path === false, 500, 'An accreditation document could not be saved.');
                    $stored[] = ['local', $path];
                    $documents[$field . '_path'] = $path;
                }

                // Create Instructor record
                $instructor = Instructor::create($documents + [
                    'user_id' => $user->id,
                    'name' => $validated['name'],
                    'email' => strtolower(trim($validated['email'])),
                    'phone' => $normalizedPhone,
                    'bio' => $validated['bio'],
                    'experience_years' => $validated['experience_years'],
                    'languages' => $languages,
                    'car_make' => $validated['car_make'],
                    'car_model' => $validated['car_model'],
                    'car_year' => $validated['car_year'],
                    'car_transmission' => 'auto',
                    'car_rego' => strtoupper(trim($validated['car_rego'])),
                    'car_dual_controls' => true,
                    'profile_image' => $profileImagePath ? '/storage/' . $profileImagePath : null,
                    'verification_status' => 'pending_phone_verification',
                    'is_active' => false,
                    'is_examiner' => ($validated['application_role'] ?? 'instructor') === 'examiner',
                    'examiner_accreditation_no' => ($validated['application_role'] ?? 'instructor') === 'examiner'
                        ? $validated['examiner_accreditation_no']
                        : null,
                    'base_hourly_rate' => 85.00,
                    'vort_test_rate' => 240.00,
                ]);

                $instructor->locations()->sync($validated['location_ids']);

                AuditLog::create([
                    'user_id' => $user->id,
                    'action' => 'instructor_signup_submitted',
                    'entity_type' => 'Instructor',
                    'entity_id' => (string) $user->id,
                    'new_values' => [
                        'name' => $validated['name'],
                        'phone' => $normalizedPhone,
                        'car_model' => $validated['car_model'],
                    ],
                    'ip_address' => $request->ip(),
                    'user_agent' => $request->userAgent(),
                ]);

                return [$user, $instructor];
            });
        } catch (\Throwable $error) {
            foreach ($stored as [$disk, $path]) {
                Storage::disk($disk)->delete($path);
            }

            throw $error;
        }

        [$user, $instructor] = $created;

        $message = 'Application saved. We sent a verification code to your mobile.';
        try {
            $smsResult = $smsService->sendOtp($normalizedPhone, 'instructor_signup');
        } catch (HttpException $error) {
            if ($error->getStatusCode() !== 503) {
                throw $error;
            }
            $smsResult = ['cooldown_seconds' => 0];
            $message = 'Application saved, but we could not send the verification SMS. Use Resend code to try again.';
        }

        return response()->json([
            'status' => 'success',
            'message' => $message,
            'phone' => $normalizedPhone,
            'instructor_id' => $instructor->id,
            'verification_required' => true,
            'cooldown_seconds' => $smsResult['cooldown_seconds'] ?? 60,
            'debug_otp' => $smsResult['debug_otp'] ?? null,
        ], 201);
    }

    /**
     * Verify mobile phone with one-time SMS code and transition status to Pending Review.
     */
    public function verifyPhone(Request $request, SmsService $smsService): JsonResponse
    {
        $request->validate([
            'phone' => 'required|string',
        ]);

        $rawCode = $request->input('code') ?: $request->input('otp_code');
        if (empty($rawCode) || strlen(trim($rawCode)) !== 6) {
            throw ValidationException::withMessages([
                'otp_code' => ['The 6-digit verification code is required.'],
            ]);
        }

        $normalizedPhone = $smsService->normalizePhone($request->input('phone'));

        $smsService->verifyOtp($normalizedPhone, $rawCode, 'instructor_signup');

        // Locate instructor record
        $instructor = Instructor::where('phone', $normalizedPhone)->first();
        if (!$instructor) {
            return response()->json([
                'status' => 'error',
                'message' => 'Instructor record not found for this mobile number.',
            ], 404);
        }

        // Set verified timestamp and advance status to pending_review
        $instructor->phone_verified_at = Carbon::now();
        $instructor->verification_status = 'pending_review';
        $instructor->save();

        if ($instructor->user) {
            $instructor->user->phone_verified_at = Carbon::now();
            $instructor->user->save();
        }

        // Generate Sanctum token so instructor can access status dashboard immediately
        $user = $instructor->user ?? User::where('phone', $normalizedPhone)->first();
        $token = $user ? $user->createToken('instructor-token', ['instructor'])->plainTextToken : null;

        return response()->json([
            'status' => 'success',
            'message' => 'Mobile number verified successfully. Your application is now Pending Review.',
            'token' => $token,
            'user' => $user ? [
                'id' => $user->id,
                'name' => $user->name,
                'email' => $user->email,
                'phone' => $user->phone,
                'role' => 'instructor',
            ] : null,
            'instructor' => [
                'id' => $instructor->id,
                'name' => $instructor->name,
                'verification_status' => $instructor->verification_status,
                'is_approved' => $instructor->isApproved(),
            ],
        ]);
    }

    /**
     * Resend verification code with cooldown restriction.
     */
    public function resendOtp(Request $request, SmsService $smsService, EmailOtpService $emailOtpService): JsonResponse
    {
        $validated = $request->validate([
            'phone' => 'required_without:email|nullable|string',
            'email' => 'required_without:phone|nullable|email|max:255',
            'purpose' => 'nullable|string|in:instructor_signup,instructor_login',
        ]);

        $purpose = $validated['purpose'] ?? ($request->filled('email') ? 'instructor_login' : 'instructor_signup');

        if ($purpose === 'instructor_login' || $request->filled('email')) {
            $email = $emailOtpService->normalizeEmail($validated['email'] ?? '');
            $instructor = $this->findInstructorByEmail($email);
            abort_unless($instructor, 422, 'No matching instructor or examiner account found.');

            return response()->json($emailOtpService->sendOtp($email, 'instructor_login', $instructor->name));
        }

        $phone = $smsService->normalizePhone($validated['phone']);
        $instructor = $this->findInstructorByPhone($phone);
        abort_unless($instructor && !$instructor->phone_verified_at, 422,
            'No matching application is awaiting this verification.');
        $result = $smsService->sendOtp($phone, $purpose);

        return response()->json($result);
    }

    /**
     * Request a one-time Email login code for instructors and examiners.
     */
    public function sendLoginOtp(Request $request, EmailOtpService $emailOtpService): JsonResponse
    {
        $validated = $request->validate([
            'email' => 'required|email|max:255',
        ]);

        $normalizedEmail = $emailOtpService->normalizeEmail($validated['email']);

        // Check if an active (non-archived) instructor or examiner exists matching this email
        $instructor = $this->findInstructorByEmail($normalizedEmail);

        if (!$instructor) {
            return response()->json([
                'status' => 'error',
                'message' => "No instructor or examiner account found with email {$normalizedEmail}. Please sign up first.",
            ], 404);
        }

        $result = $emailOtpService->sendOtp($normalizedEmail, 'instructor_login', $instructor->name);

        return response()->json([
            'status' => 'success',
            'message' => "Login code sent to {$normalizedEmail}.",
            'email' => $normalizedEmail,
            'cooldown_seconds' => $result['cooldown_seconds'] ?? 60,
            'debug_otp' => $result['debug_otp'] ?? null,
        ]);
    }

    /**
     * Verify Email OTP code and log the instructor or examiner in.
     */
    public function verifyLoginOtp(Request $request, EmailOtpService $emailOtpService, SmsService $smsService): JsonResponse
    {
        $request->validate([
            'email' => 'required|email|max:255',
        ]);

        $rawCode = $request->input('code') ?: $request->input('otp_code');
        if (empty($rawCode) || strlen(trim($rawCode)) !== 6) {
            throw ValidationException::withMessages([
                'otp_code' => ['The 6-digit verification code is required.'],
            ]);
        }

        $normalizedEmail = $emailOtpService->normalizeEmail($request->input('email'));

        $emailOtpService->verifyOtp($normalizedEmail, $rawCode, 'instructor_login');

        $instructor = $this->findInstructorByEmail($normalizedEmail);
        if (!$instructor) {
            return response()->json([
                'status' => 'error',
                'message' => 'Instructor or examiner account not found.',
            ], 404);
        }

        // Link or create User account if not yet attached (preserves existing seeded/admin-created instructors & examiners)
        $user = $instructor->user;
        if (!$user) {
            $normalizedPhone = $instructor->phone;
            if (!empty($normalizedPhone)) {
                try {
                    $normalizedPhone = $smsService->normalizePhone($normalizedPhone);
                } catch (ValidationException) {
                    $normalizedPhone = $instructor->phone;
                }
            }

            $user = User::whereRaw('LOWER(TRIM(email)) = ?', [$normalizedEmail])->first();
            if (!$user) {
                $user = User::create([
                    'name' => $instructor->name,
                    'email' => $normalizedEmail,
                    'phone' => $normalizedPhone,
                    'password' => Hash::make(Str::random(24)),
                    'role' => 'instructor',
                    'is_active' => true,
                    'email_verified_at' => Carbon::now(),
                    'phone_verified_at' => $instructor->phone_verified_at ?: Carbon::now(),
                ]);
            }

            $instructor->user_id = $user->id;
            $instructor->phone_verified_at = $instructor->phone_verified_at ?: Carbon::now();
            $instructor->save();
        }

        if (!$user->is_active) {
            return response()->json([
                'status' => 'error',
                'message' => 'Your account has been deactivated. Please contact support.',
            ], 403);
        }

        if (!$user->email_verified_at) {
            $user->email_verified_at = Carbon::now();
            $user->save();
        }

        $token = $user->createToken('instructor-token', ['instructor'])->plainTextToken;

        return response()->json([
            'status' => 'success',
            'message' => 'Signed in successfully.',
            'token' => $token,
            'user' => [
                'id' => $user->id,
                'name' => $user->name,
                'email' => $user->email,
                'phone' => $user->phone,
                'role' => 'instructor',
            ],
            'instructor' => [
                'id' => $instructor->id,
                'name' => $instructor->name,
                'is_examiner' => (bool) $instructor->is_examiner,
                'verification_status' => $instructor->verification_status,
                'is_approved' => $instructor->isApproved(),
                'admin_feedback' => $instructor->admin_feedback,
            ],
        ]);
    }

    /**
     * Get current authenticated instructor's application status and submitted info.
     */
    public function getApplicationStatus(Request $request): JsonResponse
    {
        $user = $request->user();
        $instructor = $user->instructor;

        if (!$instructor) {
            // Check if email or phone matches
            $instructor = $this->findInstructorByEmail(strtolower(trim((string) $user->email)))
                ?: ($user->phone ? $this->findInstructorByPhone($user->phone) : null);
            if ($instructor && !$instructor->user_id) {
                $instructor->user_id = $user->id;
                $instructor->save();
            }
        }

        if (!$instructor) {
            return response()->json([
                'status' => 'error',
                'message' => 'No instructor profile found for your account.',
            ], 404);
        }

        return response()->json([
            'status' => 'success',
            'instructor' => [
                'id' => $instructor->id,
                'name' => $instructor->name,
                'email' => $instructor->email,
                'phone' => $instructor->phone,
                'verification_status' => $instructor->verification_status,
                'is_approved' => $instructor->isApproved(),
                'is_pending_review' => $instructor->isPendingReview(),
                'is_changes_requested' => $instructor->isChangesRequested(),
                'admin_feedback' => $instructor->admin_feedback,
                'experience_years' => $instructor->experience_years,
                'languages' => $instructor->languages,
                'bio' => $instructor->bio,
                'car_make' => $instructor->car_make,
                'car_model' => $instructor->car_model,
                'car_year' => $instructor->car_year,
                'car_rego' => $instructor->car_rego,
                'car_transmission' => $instructor->car_transmission,
                'profile_image' => $instructor->profile_image,
                'has_doc_wwcc' => !empty($instructor->doc_wwcc_path),
                'has_doc_licence' => !empty($instructor->doc_licence_path),
                'has_doc_licence_back' => !empty($instructor->doc_licence_back_path),
                'has_doc_permit' => !empty($instructor->doc_permit_path),
                'created_at' => $instructor->created_at?->toIso8601String(),
            ],
        ]);
    }

    /**
     * Resubmit application after updating requested changes.
     */
    public function resubmitApplication(Request $request): JsonResponse
    {
        $user = $request->user();
        $instructor = $user->instructor
            ?: $this->findInstructorByEmail(strtolower(trim((string) $user->email)))
            ?: ($user->phone ? $this->findInstructorByPhone($user->phone) : null);

        if (!$instructor) {
            return response()->json(['status' => 'error', 'message' => 'Instructor profile not found.'], 404);
        }

        $stored = [];
        try {
            DB::transaction(function () use ($request, $user, $instructor, &$stored) {
                $instructor = Instructor::lockForUpdate()->findOrFail($instructor->id);

                $validated = $request->validate([
                    'experience_years' => 'nullable|integer|min:0|max:50',
                    'languages' => 'nullable',
                    'bio' => 'nullable|string|min:20|max:3000',
                    'car_make' => 'nullable|string|max:100',
                    'car_model' => 'nullable|string|max:100',
                    'car_year' => 'nullable|integer|min:2010|max:' . (date('Y') + 1),
                    'car_rego' => 'nullable|string|max:20',
                    'profile_photo' => 'nullable|image|mimes:jpg,jpeg,png,webp|max:51200',
                    'doc_wwcc' => 'nullable|file|mimes:pdf,jpg,jpeg,png,webp|max:51200',
                    'doc_licence' => 'nullable|file|mimes:pdf,jpg,jpeg,png,webp|max:51200',
                    'doc_licence_back' => 'nullable|file|mimes:pdf,jpg,jpeg,png,webp|max:51200',
                    'doc_permit' => 'nullable|file|mimes:pdf,jpg,jpeg,png,webp|max:51200',
                ]);

                abort_unless($instructor->isChangesRequested(), 422, 'There is no application awaiting changes.');

                $columns = [
                    'doc_wwcc' => 'doc_wwcc_path',
                    'doc_licence' => 'doc_licence_path',
                    'doc_licence_back' => 'doc_licence_back_path',
                    'doc_permit' => 'doc_permit_path',
                    'profile_photo' => 'profile_image',
                ];
                $missing = [];
                foreach ($columns as $field => $column) {
                    if (!$instructor->{$column} && !$request->hasFile($field)) {
                        $missing[$field] = 'Please upload the requested replacement file.';
                    }
                }
                if ($missing) {
                    throw ValidationException::withMessages($missing);
                }

                foreach ($columns as $field => $column) {
                    if (!$request->hasFile($field)) {
                        continue;
                    }
                    $public = $field === 'profile_photo';
                    $disk = $public ? 'public' : 'local';
                    $directory = $public ? 'instructors' : 'instructor_documents/' . $user->id;
                    $path = $request->file($field)->store($directory, $disk);
                    abort_if($path === false, 500, 'The replacement file could not be saved.');
                    $stored[] = [$disk, $path];
                    $instructor->{$column} = $public ? '/storage/' . $path : $path;
                }

                if (isset($validated['experience_years'])) $instructor->experience_years = $validated['experience_years'];
                if (isset($validated['bio'])) $instructor->bio = $validated['bio'];
                if (isset($validated['car_make'])) $instructor->car_make = $validated['car_make'];
                if (isset($validated['car_model'])) $instructor->car_model = $validated['car_model'];
                if (isset($validated['car_year'])) $instructor->car_year = $validated['car_year'];
                if (isset($validated['car_rego'])) $instructor->car_rego = strtoupper(trim($validated['car_rego']));

                if (!empty($validated['languages'])) {
                    $instructor->languages = is_array($validated['languages'])
                        ? $validated['languages']
                        : (json_decode($validated['languages'], true) ?: ['English']);
                }

                // Reset to pending_review and clear feedback
                $instructor->verification_status = 'pending_review';
                $instructor->admin_feedback = null;
                $instructor->save();

                AuditLog::create([
                    'user_id' => $user->id,
                    'action' => 'instructor_resubmitted_application',
                    'entity_type' => 'Instructor',
                    'entity_id' => (string) $instructor->id,
                    'ip_address' => $request->ip(),
                    'user_agent' => $request->userAgent(),
                ]);
            });
        } catch (\Throwable $error) {
            foreach ($stored as [$disk, $path]) {
                Storage::disk($disk)->delete($path);
            }

            throw $error;
        }


        return response()->json([
            'status' => 'success',
            'message' => 'Application updated and resubmitted successfully for review.',
            'instructor' => [
                'id' => $instructor->id,
                'verification_status' => $instructor->verification_status,
                'admin_feedback' => null,
            ],
        ]);
    }

    /**
     * Secure authorized endpoint to view private identity documents.
     * Authorized: Admin or the instructor themselves.
     */
    public function viewDocument(Request $request, int $id, string $type)
    {
        $user = $request->user();
        $instructor = Instructor::findOrFail($id);

        // Security check: Must be admin or the owner instructor
        $isOwner = $user && $user->instructor && $user->instructor->id === $instructor->id;
        $isAdmin = $user && $user->isAdmin();

        if (!$isOwner && !$isAdmin) {
            abort(403, 'Unauthorized access to confidential documents.');
        }

        $path = match ($type) {
            'wwcc' => $instructor->doc_wwcc_path,
            'licence' => $instructor->doc_licence_path,
            'licence-back' => $instructor->doc_licence_back_path,
            'permit' => $instructor->doc_permit_path,
            default => null,
        };

        if (empty($path) || !Storage::disk('local')->exists($path)) {
            abort(404, 'The requested document does not exist.');
        }

        return Storage::disk('local')->response($path);
    }

    /**
     * Helper to find active (non-archived) instructor or examiner by normalized email.
     */
    protected function findInstructorByEmail(string $normalizedEmail): ?Instructor
    {
        return Instructor::whereNull('admin_deleted_at')
            ->whereRaw('LOWER(TRIM(email)) = ?', [$normalizedEmail])
            ->orderByDesc('id')
            ->first();
    }

    /**
     * Helper to find instructor matching phone even if spaces exist in DB.
     */
    protected function findInstructorByPhone(string $normalizedPhone): ?Instructor
    {
        $instructor = Instructor::where('phone', $normalizedPhone)->first();
        if ($instructor) {
            return $instructor;
        }

        return Instructor::select('id', 'phone')->cursor()->first(function ($inst) use ($normalizedPhone) {
            try {
                return app(SmsService::class)->normalizePhone($inst->phone) === $normalizedPhone;
            } catch (ValidationException) {
                return false;
            }
        })?->fresh();
    }
}
