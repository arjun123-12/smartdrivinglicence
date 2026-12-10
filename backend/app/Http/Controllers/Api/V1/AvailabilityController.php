<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\Instructor;
use App\Models\Location;
use App\Models\ServiceType;
use App\Services\CalendarAvailabilityService;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class AvailabilityController extends Controller
{
    /**
     * Search available time slots dynamically from MySQL data + live Google Calendar FreeBusy.
     */
    public function searchSlots(Request $request, CalendarAvailabilityService $availability): JsonResponse
    {
        $tz = config('google_calendar.timezone', 'Australia/Adelaide');
        $validated = $request->validate([
            'service_type_id' => 'required|exists:service_types,id',
            'location_id' => ['required', 'bail', 'integer', Location::activeRule()],
            'date' => 'required|date',
            'instructor_id' => 'nullable|exists:instructors,id',
            'transmission' => 'nullable|string',
        ]);

        if (Carbon::parse($validated['date'], $tz)->startOfDay()->lt(Carbon::now($tz)->startOfDay())) {
            return response()->json([
                'message' => 'The date field must be a date equal to or after today in Adelaide.',
                'errors' => ['date' => ['Selected date cannot be in the past.']],
            ], 422);
        }

        $service = ServiceType::findOrFail($validated['service_type_id']);
        $location = Location::whereNull('admin_deleted_at')->findOrFail($validated['location_id']);

        $result = $availability->getAvailableSlots(
            $service,
            $location,
            $validated['date'],
            isset($validated['instructor_id']) ? (int) $validated['instructor_id'] : null,
            $validated['transmission'] ?? null
        );

        $availableSlots = $result['slots'];
        $instructors = $result['instructors'];

        return response()->json([
            'status' => 'success',
            'count' => count($availableSlots),
            'slots' => $availableSlots,
            'calendar_warning' => $result['calendar_warning'],
            'instructors' => $instructors->map(fn (Instructor $instructor) => [
                'id' => $instructor->id,
                'name' => $instructor->name,
                'bio' => $instructor->bio,
                'profile_image' => $instructor->profile_image,
                'vehicle_photo_url' => $instructor->vehicle_photo_url,
                'booking_gallery' => $instructor->booking_gallery ?? [],
                'car_model' => $instructor->car_model,
                'car_transmission' => $instructor->car_transmission,
                'car_dual_controls' => $instructor->car_dual_controls,
                'languages' => $instructor->languages ?? [],
                'wwcc_verified' => (bool) $instructor->wwcc_verified,
                'completed_lessons_count' => (int) $instructor->completed_lessons_count,
                'completed_tests_count' => (int) ($instructor->completed_tests_count ?? 0),
                'is_examiner' => $instructor->is_examiner,
            ])->values(),
        ]);
    }
}
