<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\AssessmentQuiz;
use App\Models\CustomerPackage;
use App\Models\LessonPackage;
use App\Models\ServiceType;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class PackageController extends Controller
{
    /**
     * Unified booking catalog: dynamic services, bookable multi-hour packages, and user's active package credits.
     */
    public function bookingOptions(Request $request): JsonResponse
    {
        $services = ServiceType::whereNull('admin_deleted_at')
            ->where('is_active', true)
            ->orderBy('is_test', 'asc')
            ->orderBy('default_duration_minutes', 'asc')
            ->orderBy('id', 'asc')
            ->get()
            ->map(function (ServiceType $service) {
                return [
                    'id' => $service->id,
                    'name' => $service->name,
                    'slug' => $service->slug,
                    'description' => $service->description,
                    'duration_minutes' => max(15, (int) ($service->default_duration_minutes ?? 60)),
                    'price' => number_format((float) $service->default_price, 2, '.', ''),
                    'currency' => $service->currency ?: 'AUD',
                    'is_test' => (bool) $service->is_test,
                ];
            })
            ->values();

        $packages = LessonPackage::whereNull('admin_deleted_at')
            ->where('is_active', true)
            ->with('features')
            ->orderBy('display_order', 'asc')
            ->orderBy('id', 'asc')
            ->get()
            ->filter(fn (LessonPackage $pkg) => !$pkg->requiresConfirmation())
            ->map(function (LessonPackage $pkg) {
                $totalMinutes = max(60, (int) round((float) $pkg->lesson_hours * 60));
                $durationOptions = array_values(array_filter([60, 90, 120], fn ($m) => $m <= $totalMinutes));
                if ($durationOptions === []) {
                    $durationOptions = [min(60, $totalMinutes)];
                }

                $originalPrice = (float) ($pkg->original_price ?: $pkg->current_price);
                $currentPrice = (float) $pkg->current_price;
                $savings = max(0, round($originalPrice - $currentPrice, 2));

                return [
                    'id' => $pkg->id,
                    'name' => $pkg->name,
                    'slug' => $pkg->slug,
                    'short_description' => $pkg->short_description,
                    'lesson_hours' => (float) $pkg->lesson_hours,
                    'total_minutes' => $totalMinutes,
                    'lesson_count' => (int) ($pkg->lesson_count ?: max(1, (int) floor($pkg->lesson_hours))),
                    'duration_weeks' => $pkg->duration_weeks ? (int) $pkg->duration_weeks : null,
                    'first_lesson_duration_options' => $durationOptions,
                    'default_first_lesson_minutes' => $durationOptions[0],
                    'original_price' => number_format($originalPrice, 2, '.', ''),
                    'current_price' => number_format($currentPrice, 2, '.', ''),
                    'savings_amount' => number_format($savings, 2, '.', ''),
                    'currency' => $pkg->currency ?: 'AUD',
                    'includes_vort' => (bool) $pkg->includes_vort,
                    'includes_pickup' => (bool) $pkg->includes_pickup,
                    'is_featured' => (bool) $pkg->is_featured,
                    'terms' => $pkg->terms,
                    'features' => $pkg->features->map(fn ($f) => $f->feature_text ?? $f->title ?? (string) $f)->values(),
                ];
            })
            ->values();

        $user = $request->user('sanctum') ?? $request->user();
        $customerPackages = [];
        if ($user && $user->isCustomer()) {
            $customerPackages = CustomerPackage::where('customer_id', $user->id)
                ->where('status', 'active')
                ->where(fn ($q) => $q->whereNull('expires_at')->orWhere('expires_at', '>', now()))
                ->orderByDesc('id')
                ->get()
                ->map(fn (CustomerPackage $cp) => $cp->toSummaryArray())
                ->filter(fn (array $s) => $s['remaining_minutes'] >= 60)
                ->values();
        }

        return response()->json([
            'status' => 'success',
            'services' => $services,
            'packages' => $packages,
            'customer_packages' => $customerPackages,
        ]);
    }

    public function index(): JsonResponse
    {
        $packages = LessonPackage::whereNull('admin_deleted_at')->where('is_active', true)
            ->with('features')
            ->orderBy('display_order', 'asc')
            ->get();

        return response()->json([
            'status' => 'success',
            'data' => $packages,
        ]);
    }

    public function show(string $idOrSlug): JsonResponse
    {
        $package = LessonPackage::whereNull('admin_deleted_at')->where('is_active', true)
            ->where(fn ($query) => $query->where('id', $idOrSlug)->orWhere('slug', $idOrSlug))
            ->with('features')
            ->firstOrFail();

        return response()->json([
            'status' => 'success',
            'data' => $package,
        ]);
    }

    /**
     * First-lesson assessment quiz evaluation & package recommendation.
     */
    public function quizRecommendation(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'driving_experience' => 'required|string|in:never_driven,some_experience,experienced,ready_for_test,overseas_conversion',
            'supervised_hours' => 'nullable|integer|min:0|max:200',
            'target_timeline' => 'nullable|string|in:asap,within_1_month,within_3_months,flexible',
            'current_licence' => 'nullable|string|in:learner,provisional_1,provisional_2,overseas,none',
            'transmission_preference' => 'nullable|string|in:auto',
            'name' => 'nullable|string|max:255',
            'email' => 'nullable|email|max:255',
            'phone' => 'nullable|string|max:25',
            'suburb' => 'nullable|string|max:100',
            'notes' => 'nullable|string',
        ]);

        $exp = $validated['driving_experience'];
        $hours = (int) ($validated['supervised_hours'] ?? 0);
        $licence = $validated['current_licence'] ?? 'learner';

        // Recommendation engine logic
        if ($exp === 'overseas_conversion' || ($exp === 'ready_for_test' && $hours >= 60)) {
            $recommendedSlug = 'vort-complete-pass-bundle';
            $reason = 'Recommended for drivers converting an overseas licence or approaching the VORT test who need a targeted warmup, mock assessment, and car hire for test day.';
        } elseif ($exp === 'never_driven' || $hours < 10) {
            $recommendedSlug = 'confidence-builder-10h';
            $reason = 'Ideal starting point to master core vehicle control, road positioning, and build foundational safe habits with an accredited instructor.';
        } elseif ($hours >= 40 && $exp === 'experienced') {
            $recommendedSlug = 'kickstarter-5h';
            $reason = 'Perfect for refining slow-speed manoeuvres (3-point turn, parallel park, angle park) and ironing out critical road law habits.';
        } else {
            $recommendedSlug = 'confidence-builder-10h';
            $reason = 'Provides comprehensive structured training covering all 5 VORT slow speed manoeuvres, complex intersections, and dual-carriageway driving.';
        }

        $availablePackages = LessonPackage::whereNull('admin_deleted_at')->where('is_active', true)
            ->with('features')->orderBy('display_order');
        $package = (clone $availablePackages)->where('slug', $recommendedSlug)->first()
            ?? $availablePackages->first();

        // Save submission if user provided contact details
        if (!empty($validated['email']) && !empty($validated['name'])) {
            AssessmentQuiz::create([
                'name' => $validated['name'],
                'email' => $validated['email'],
                'phone' => $validated['phone'] ?? null,
                'suburb' => $validated['suburb'] ?? null,
                'current_licence' => $licence,
                'driving_experience' => $exp,
                'supervised_hours' => $hours,
                'target_timeline' => $validated['target_timeline'] ?? null,
                'recommended_package_id' => $package ? $package->id : null,
                'notes' => $validated['notes'] ?? null,
                'follow_up_status' => 'pending',
            ]);
        }

        return response()->json([
            'status' => 'success',
            'recommendation' => [
                'package' => $package,
                'reason' => $reason,
                'estimated_readiness_weeks' => $exp === 'never_driven' ? '8-12 weeks' : ($exp === 'ready_for_test' ? '1-2 weeks' : '4-6 weeks'),
            ],
        ]);
    }
}

