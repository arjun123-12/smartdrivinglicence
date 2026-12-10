<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Controller;
use App\Models\AuditLog;
use App\Models\Instructor;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\Rule;

class AdminInstructorController extends Controller
{
    public function index(): JsonResponse
    {
        $instructors = Instructor::with(['locations', 'examinerCredentials'])
            ->withCount([
                'calendarConflicts as open_conflicts_count' => fn ($q) => $q->where('status', 'open'),
                'bookings as upcoming_bookings_count' => fn ($q) => $q
                    ->whereIn('booking_status', ['confirmed', 'in_progress'])
                    ->where('end_time', '>=', now()),
                'bookings as failed_syncs_count' => fn ($q) => $q
                    ->where('booking_status', 'confirmed')
                    ->where('payment_status', 'paid')
                    ->where('google_sync_status', 'failed'),
            ])
            ->whereNull('admin_deleted_at')
            ->orderBy('display_order', 'asc')
            ->orderBy('name', 'asc')
            ->get();

        return response()->json([
            'status' => 'success',
            'data' => $instructors,
        ]);
    }

    public function store(Request $request): JsonResponse
    {
        $this->mergeUploadPayload($request);
        $validated = $request->validate([
            'name' => 'required|string|max:255',
            'email' => ['bail', 'required', 'email', 'max:255', $this->uniqueProviderEmail()],
            'phone' => 'required|string|max:25',
            'bio' => 'nullable|string',
            'profile_image' => ['nullable', 'string', 'max:2048', $this->photoReference()],
            'vehicle_photo_url' => ['nullable', 'string', 'max:2048', $this->photoReference()],
            'booking_gallery' => 'nullable|array|max:6',
            'booking_gallery.*' => ['required', 'string', 'max:2048', $this->photoReference()],
            'languages.*' => 'string|max:80',
            'qualifications' => 'nullable|string',
            'is_examiner' => 'required|boolean',
            'wwcc_verified' => 'sometimes|boolean',
            'examiner_accreditation_no' => 'nullable|string|max:100',
            'car_transmission' => 'required|in:auto',
            'car_make' => 'nullable|string|max:100',
            'car_rego' => 'nullable|string|max:20',
            'car_model' => 'nullable|string|max:100',
            'car_year' => 'nullable|string|max:4',
            'car_dual_controls' => 'boolean',
            'base_hourly_rate' => 'sometimes|numeric|min:1',
            'vort_test_rate' => 'nullable|numeric|min:0',
            'languages' => 'nullable|array',
            'location_ids' => 'nullable|array',
            'location_ids.*' => 'exists:locations,id',
        ] + $this->uploadRules());

        return $this->saveWithUploads($request, function (array $uploads) use ($request, $validated): JsonResponse {
            $instructor = Instructor::create(array_replace([
                'name' => $validated['name'],
                'email' => $validated['email'],
                'phone' => $validated['phone'],
                'bio' => $validated['bio'] ?? null,
                'profile_image' => $validated['profile_image'] ?? null,
                'vehicle_photo_url' => $validated['vehicle_photo_url'] ?? null,
                'booking_gallery' => $validated['booking_gallery'] ?? [],
                'qualifications' => $validated['qualifications'] ?? null,
                'is_examiner' => $validated['is_examiner'],
                'wwcc_verified' => $validated['wwcc_verified'] ?? false,
                'verification_status' => 'approved',
                'examiner_accreditation_no' => $validated['examiner_accreditation_no'] ?? null,
                'car_transmission' => $validated['car_transmission'],
                'car_model' => $validated['car_model'] ?? 'Toyota Corolla Hybrid',
                'car_year' => $validated['car_year'] ?? '2023',
                'car_dual_controls' => $validated['car_dual_controls'] ?? true,
                'base_hourly_rate' => $validated['base_hourly_rate'] ?? 85.00,
                'vort_test_rate' => $validated['vort_test_rate'] ?? 240.00,
                'languages' => $validated['languages'] ?? ['English'],
                'is_active' => true,
            ], $uploads));

            if (!empty($validated['location_ids'])) {
                $instructor->locations()->sync($validated['location_ids']);
            }

            AuditLog::create([
                'user_id' => $request->user()->id,
                'action' => 'admin_created_instructor',
                'entity_type' => 'Instructor',
                'entity_id' => (string) $instructor->id,
                'new_values' => ['name' => $instructor->name],
                'ip_address' => $request->ip(),
                'user_agent' => $request->userAgent(),
            ]);

            return response()->json([
                'status' => 'success',
                'message' => 'Instructor added successfully.',
                'data' => $instructor->load('locations'),
            ], 201);
        });
    }

    public function update(Request $request, int $id): JsonResponse
    {
        $instructor = Instructor::whereNull('admin_deleted_at')->findOrFail($id);

        $this->mergeUploadPayload($request);
        $validated = $request->validate([
            'name' => 'required|string|max:255',
            'email' => ['bail', 'required', 'email', 'max:255', $this->uniqueProviderEmail($id)],
            'phone' => 'required|string|max:25',
            'bio' => 'nullable|string',
            'profile_image' => ['nullable', 'string', 'max:2048', $this->photoReference()],
            'vehicle_photo_url' => ['nullable', 'string', 'max:2048', $this->photoReference()],
            'booking_gallery' => 'nullable|array|max:6',
            'booking_gallery.*' => ['required', 'string', 'max:2048', $this->photoReference()],
            'languages.*' => 'string|max:80',
            'qualifications' => 'nullable|string',
            'is_examiner' => 'required|boolean',
            'wwcc_verified' => 'sometimes|boolean',
            'examiner_accreditation_no' => 'nullable|string|max:100',
            'car_transmission' => ['required', Rule::in(['auto', $instructor->car_transmission])],
            'car_make' => 'nullable|string|max:100',
            'car_rego' => 'nullable|string|max:20',
            'car_model' => 'nullable|string|max:100',
            'car_year' => 'nullable|string|max:4',
            'base_hourly_rate' => 'sometimes|numeric|min:1',
            'vort_test_rate' => 'nullable|numeric|min:0',
            'is_active' => 'boolean',
            'languages' => 'nullable|array',
            'location_ids' => 'nullable|array',
            'location_ids.*' => 'exists:locations,id',
        ] + $this->uploadRules());

        return $this->saveWithUploads($request, function (array $uploads) use ($instructor, $validated): JsonResponse {
            $instructor = Instructor::whereNull('admin_deleted_at')->lockForUpdate()->findOrFail($instructor->id);
            foreach (array_intersect_key($uploads, array_flip(self::DOCUMENT_COLUMNS)) as $column => $path) {
                $oldPath = $instructor->{$column};
                if ($oldPath) {
                    DB::afterCommit(fn () => $this->deleteStoredDocument($oldPath));
                }
            }

            $instructor->update(array_replace(array_diff_key($validated, $this->uploadRules()), $uploads));

            if (isset($validated['location_ids'])) {
                $instructor->locations()->sync($validated['location_ids']);
            }

            return response()->json([
                'status' => 'success',
                'message' => 'Instructor details updated.',
                'data' => $instructor->load('locations'),
            ]);
        });
    }

    private function uniqueProviderEmail(?int $ignoreId = null): \Closure
    {
        return function (string $attribute, string $email, \Closure $fail) use ($ignoreId): void {
            $existing = Instructor::where('email', $email)
                ->when($ignoreId !== null, fn ($query) => $query->whereKeyNot($ignoreId))
                ->first(['id', 'is_examiner', 'admin_deleted_at']);

            if ($existing) {
                $role = $existing->is_examiner ? 'examiner' : 'instructor';
                $status = $existing->admin_deleted_at ? 'archived' : 'existing';
                $fail("This email belongs to an {$status} {$role} profile (ID {$existing->id}).");
            }
        };
    }

    private const DOCUMENT_COLUMNS = [
        'wwcc' => 'doc_wwcc_path',
        'licence' => 'doc_licence_path',
        'licence-back' => 'doc_licence_back_path',
        'permit' => 'doc_permit_path',
    ];

    public function destroyDocument(Request $request, int $id, string $type): JsonResponse
    {
        $columns = self::DOCUMENT_COLUMNS + ['profile-photo' => 'profile_image'];
        $labels = [
            'wwcc' => 'WWCC', 'licence' => 'driving licence front',
            'licence-back' => 'driving licence back', 'permit' => 'accreditation / permit',
            'profile-photo' => 'profile photo',
        ];
        abort_unless(isset($columns[$type]), 404);
        $column = $columns[$type];
        $reject = $request->boolean('reject');

        DB::transaction(function () use ($id, $column, $reject, $labels, $type) {
            $instructor = Instructor::whereNull('admin_deleted_at')->lockForUpdate()->findOrFail($id);
            $path = $instructor->{$column};
            $instructor->{$column} = null;
            if ($reject) {
                abort_unless($instructor->user_id && $instructor->phone_verified_at, 422,
                    'The applicant must have a verified account to upload a replacement.');
                $feedback = 'Please re-upload a clear ' . $labels[$type] . '.';
                $instructor->admin_feedback = trim(($instructor->isChangesRequested()
                    ? $instructor->admin_feedback . "\n"
                    : '') . $feedback);
                $instructor->verification_status = 'changes_requested';
                $instructor->is_active = false;
            }
            if ($column === 'doc_wwcc_path') {
                $instructor->wwcc_verified = false;
            }
            $instructor->save();

            if ($path && $column !== 'profile_image') {
                DB::afterCommit(fn () => $this->deleteStoredDocument($path));
            }
        });

        return response()->json(['message' => $reject ? 'Replacement requested.' : 'Document removed.']);
    }

    private function deleteStoredDocument(string $path): void
    {
        try {
            if (!Storage::disk('local')->delete($path)) {
                report(new \RuntimeException('Unable to delete an instructor document from storage.'));
            }
        } catch (\Throwable $error) {
            report($error);
        }
    }

    private function mergeUploadPayload(Request $request): void
    {
        if ($request->has('payload')) {
            $validated = $request->validate(['payload' => 'required|json']);
            $payload = json_decode($validated['payload'], true);
            abort_unless(is_array($payload), 422, 'Invalid profile details.');
            $request->merge($payload);
        }
    }

    private function uploadRules(): array
    {
        return [
            'doc_licence' => 'nullable|file|mimes:pdf,jpg,jpeg,png,webp|max:51200',
            'doc_licence_back' => 'nullable|file|mimes:pdf,jpg,jpeg,png,webp|max:51200',
            'doc_wwcc' => 'nullable|file|mimes:pdf,jpg,jpeg,png,webp|max:51200',
            'doc_permit' => 'nullable|file|mimes:pdf,jpg,jpeg,png,webp|max:51200',
            'profile_photo' => 'nullable|image|mimes:jpg,jpeg,png,webp|max:51200',
            'vehicle_photo' => 'nullable|image|mimes:jpg,jpeg,png,webp|max:51200',
            'gallery_photos' => 'sometimes|array|max:6',
            'gallery_photos.*' => 'required|image|mimes:jpg,jpeg,png,webp|max:51200',
        ];
    }

    private function photoReference(): \Closure
    {
        return function (string $attribute, mixed $value, \Closure $fail): void {
            if (!is_string($value) || !(preg_match('~^/storage/instructors/[a-z0-9_-]+\.(jpe?g|png|webp)$~iD', $value)
                || (preg_match('~^https?://~i', $value) && filter_var($value, FILTER_VALIDATE_URL)))) {
                $fail('The photo reference is invalid. Select a new image to replace it.');
            }
        };
    }

    private function saveWithUploads(Request $request, \Closure $save): JsonResponse
    {
        $files = [
            'doc_licence' => 'doc_licence_path',
            'doc_licence_back' => 'doc_licence_back_path',
            'doc_wwcc' => 'doc_wwcc_path',
            'doc_permit' => 'doc_permit_path',
            'profile_photo' => 'profile_image',
            'vehicle_photo' => 'vehicle_photo_url',
        ];
        $stored = [];
        $uploads = [];
        $galleryPhotos = $request->file('gallery_photos', []);
        $gallery = $request->input('booking_gallery') ?? [];
        abort_if(count($gallery) + count($galleryPhotos) > 6, 422, 'Keep up to six learner pass photos in total.');

        try {
            foreach ($files as $field => $column) {
                if (!$request->hasFile($field)) {
                    continue;
                }

                $public = in_array($field, ['profile_photo', 'vehicle_photo'], true);
                $disk = $public ? 'public' : 'local';
                $path = $request->file($field)->store($public ? 'instructors' : 'instructor-documents', $disk);
                abort_if($path === false, 500, 'The upload could not be saved.');

                $stored[] = [$disk, $path];
                $uploads[$column] = $public ? '/storage/'.$path : $path;
            }

            foreach ($galleryPhotos as $photo) {
                $path = $photo->store('instructors', 'public');
                abort_if($path === false, 500, 'The learner photo could not be saved.');
                $stored[] = ['public', $path];
                $gallery[] = '/storage/'.$path;
            }
            if ($galleryPhotos !== []) {
                $uploads['booking_gallery'] = $gallery;
            }

            return DB::transaction(fn () => $save($uploads));
        } catch (\Throwable $error) {
            foreach ($stored as [$disk, $path]) {
                Storage::disk($disk)->delete($path);
            }
            throw $error;
        }
    }

    public function destroy(Request $request, int $id): JsonResponse
    {
        return DB::transaction(function () use ($request, $id) {
            $instructor = Instructor::whereKey($id)->lockForUpdate()->firstOrFail();

            if ($instructor->admin_deleted_at !== null) {
                return response()->json(['status' => 'success']);
            }

            AuditLog::create([
                'user_id' => $request->user()?->id,
                'action' => 'admin_archived_instructor',
                'entity_type' => 'Instructor',
                'entity_id' => (string) $instructor->id,
                'old_values' => ['is_active' => $instructor->is_active],
                'ip_address' => $request->ip(),
                'user_agent' => $request->userAgent(),
            ]);
            $instructor->admin_deleted_at = now();
            $instructor->is_active = false;
            $instructor->save();

            return response()->json(['status' => 'success']);
        });
    }

    public function toggleStatus(int $id): JsonResponse
    {
        $instructor = Instructor::whereNull('admin_deleted_at')->findOrFail($id);
        $instructor->is_active = !$instructor->is_active;
        $instructor->save();

        return response()->json([
            'status' => 'success',
            'message' => 'Instructor status toggled.',
            'is_active' => $instructor->is_active,
        ]);
    }

    /**
     * Get complete application review details including vehicle, contact, profile, and private document preview URLs.
     */
    public function reviewApplication(int $id): JsonResponse
    {
        $instructor = Instructor::with(['locations', 'examinerCredentials'])->whereNull('admin_deleted_at')->findOrFail($id);

        return response()->json([
            'status' => 'success',
            'data' => [
                'id' => $instructor->id,
                'name' => $instructor->name,
                'email' => $instructor->email,
                'phone' => $instructor->phone,
                'phone_verified_at' => $instructor->phone_verified_at,
                'verification_status' => $instructor->verification_status,
                'is_active' => $instructor->is_active,
                'admin_feedback' => $instructor->admin_feedback,
                'is_examiner' => $instructor->is_examiner,
                'examiner_accreditation_no' => $instructor->examiner_accreditation_no,
                'profile_image' => $instructor->profile_image,
                'bio' => $instructor->bio,
                'experience_years' => $instructor->experience_years,
                'languages' => $instructor->languages,
                'locations' => $instructor->locations,
                'car_make' => $instructor->car_make,
                'car_model' => $instructor->car_model,
                'car_year' => $instructor->car_year,
                'car_transmission' => $instructor->car_transmission,
                'car_rego' => $instructor->car_rego,
                'car_dual_controls' => $instructor->car_dual_controls,
                'documents' => [
                    'wwcc' => [
                        'has_document' => !empty($instructor->doc_wwcc_path),
                        'preview_url' => !empty($instructor->doc_wwcc_path) ? "/api/v1/instructors/{$instructor->id}/documents/wwcc" : null,
                    ],
                    'licence' => [
                        'has_document' => !empty($instructor->doc_licence_path),
                        'preview_url' => !empty($instructor->doc_licence_path) ? "/api/v1/instructors/{$instructor->id}/documents/licence" : null,
                    ],
                    'licence_back' => [
                        'has_document' => !empty($instructor->doc_licence_back_path),
                        'preview_url' => !empty($instructor->doc_licence_back_path) ? "/api/v1/instructors/{$instructor->id}/documents/licence-back" : null,
                    ],
                    'permit' => [
                        'has_document' => !empty($instructor->doc_permit_path),
                        'preview_url' => !empty($instructor->doc_permit_path) ? "/api/v1/instructors/{$instructor->id}/documents/permit" : null,
                    ],
                ],
                'created_at' => $instructor->created_at,
                'updated_at' => $instructor->updated_at,
            ],
        ]);
    }

    /**
     * Approve an instructor application.
     */
    public function approveApplication(Request $request, int $id): JsonResponse
    {
        $instructor = Instructor::whereNull('admin_deleted_at')->findOrFail($id);
        if ($instructor->user_id && $instructor->isChangesRequested()) {
            abort_unless($instructor->profile_image && $instructor->doc_wwcc_path
                && $instructor->doc_licence_path && $instructor->doc_licence_back_path && $instructor->doc_permit_path,
                422, 'Wait for the applicant to upload the missing files before approval.');
        }
        if ($instructor->is_examiner && $instructor->user_id) {
            abort_unless($instructor->phone_verified_at && $instructor->examiner_accreditation_no && $instructor->doc_permit_path,
                422, 'Verify the applicant’s phone and examiner accreditation before approval.');
        }
        $instructor->verification_status = 'approved';
        $instructor->is_active = true;
        $instructor->admin_feedback = null;
        $instructor->save();

        if ($instructor->user) {
            $instructor->user->is_active = true;
            $instructor->user->save();
        }

        AuditLog::create([
            'user_id' => $request->user()->id,
            'action' => 'admin_approved_instructor',
            'entity_type' => 'Instructor',
            'entity_id' => (string) $instructor->id,
            'new_values' => ['verification_status' => 'approved', 'is_active' => true],
            'ip_address' => $request->ip(),
            'user_agent' => $request->userAgent(),
        ]);

        return response()->json([
            'status' => 'success',
            'message' => "Instructor {$instructor->name} approved successfully.",
            'instructor' => $instructor,
        ]);
    }

    /**
     * Request changes on an instructor application with specific reason.
     */
    public function requestChanges(Request $request, int $id): JsonResponse
    {
        $validated = $request->validate([
            'reason' => 'required|string|min:5|max:2000',
        ]);

        $instructor = Instructor::whereNull('admin_deleted_at')->findOrFail($id);
        $instructor->verification_status = 'changes_requested';
        $instructor->admin_feedback = $validated['reason'];
        $instructor->is_active = false;
        $instructor->save();

        AuditLog::create([
            'user_id' => $request->user()->id,
            'action' => 'admin_requested_instructor_changes',
            'entity_type' => 'Instructor',
            'entity_id' => (string) $instructor->id,
            'new_values' => [
                'verification_status' => 'changes_requested',
                'reason' => $validated['reason'],
            ],
            'ip_address' => $request->ip(),
            'user_agent' => $request->userAgent(),
        ]);

        return response()->json([
            'status' => 'success',
            'message' => 'Changes requested from instructor.',
            'instructor' => $instructor,
        ]);
    }
}

