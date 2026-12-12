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
            'duration_minutes' => 'nullable|integer|min:15|max:360',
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
            $validated['transmission'] ?? null,
            isset($validated['duration_minutes']) ? (int) $validated['duration_minutes'] : null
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

    /**
     * Return upcoming calendar date availability summary for a specific instructor/examiner.
     */
    public function availableDates(Request $request, CalendarAvailabilityService $availability): JsonResponse
    {
        $validated = $request->validate([
            'instructor_id' => 'required|exists:instructors,id',
            'days' => 'nullable|integer|min:7|max:45',
            'duration_minutes' => 'nullable|integer|min:15|max:360',
        ]);

        $instructor = Instructor::whereNull('admin_deleted_at')
            ->where('is_active', true)
            ->whereIn('verification_status', ['approved', 'verified'])
            ->findOrFail($validated['instructor_id']);

        $summary = $availability->getUpcomingDateSummary(
            $instructor,
            (int) ($validated['days'] ?? 21),
            (int) ($validated['duration_minutes'] ?? 60)
        );

        return response()->json([
            'status' => 'success',
            'dates' => $summary['dates'],
            'calendar_warning' => $summary['calendar_warning'],
        ]);
    }

    /**
     * Validate a specific start_time + full selected duration against working hours, bookings & Google Calendar.
     */
    public function validateDuration(Request $request, CalendarAvailabilityService $availability): JsonResponse
    {
        $tz = config('google_calendar.timezone', 'Australia/Adelaide');
        $validated = $request->validate([
            'instructor_id' => 'required|exists:instructors,id',
            'location_id' => ['required', 'bail', 'integer', Location::activeRule()],
            'service_type_id' => 'required|exists:service_types,id',
            'start_time' => 'required|date',
            'duration_minutes' => 'required|integer|min:15|max:360',
        ]);

        $instructor = Instructor::whereNull('admin_deleted_at')
            ->where('is_active', true)
            ->whereIn('verification_status', ['approved', 'verified'])
            ->findOrFail($validated['instructor_id']);

        $service = ServiceType::whereNull('admin_deleted_at')->where('is_active', true)->findOrFail($validated['service_type_id']);

        if ((bool) $instructor->is_examiner !== (bool) $service->is_test) {
            return response()->json([
                'available' => false,
                'reason' => 'provider_service_mismatch',
                'message' => 'The selected provider does not conduct this service type.',
            ], 422);
        }

        if (!$instructor->locations()->where('locations.id', $validated['location_id'])->exists()) {
            return response()->json([
                'available' => false,
                'reason' => 'outside_service_area',
                'message' => 'The selected provider does not service this suburb.',
            ], 422);
        }

        $startTime = Carbon::parse($validated['start_time'], $tz);
        $endTime = $startTime->copy()->addMinutes((int) $validated['duration_minutes']);

        $check = $availability->isSlotAvailableForBooking($instructor, $startTime, $endTime, null, true);

        if (!$check['available']) {
            return response()->json([
                'available' => false,
                'reason' => $check['reason'],
                'message' => $check['message'] ?: 'The selected time slot does not fit the full duration.',
                'requested_start' => $startTime->format('Y-m-d H:i:s'),
                'requested_end' => $endTime->format('Y-m-d H:i:s'),
            ], $check['http_status'] ?? 422);
        }

        return response()->json([
            'available' => true,
            'start_time' => $startTime->format('Y-m-d H:i:s'),
            'end_time' => $endTime->format('Y-m-d H:i:s'),
            'display_time' => $startTime->format('g:i A') . ' - ' . $endTime->format('g:i A'),
            'duration_minutes' => (int) $validated['duration_minutes'],
        ]);
    }
}
