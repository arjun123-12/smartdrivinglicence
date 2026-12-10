<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Controller;
use App\Models\Booking;
use App\Models\GoogleCalendarConflict;
use App\Models\Instructor;
use App\Services\CalendarSyncService;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

class AdminGoogleCalendarController extends Controller
{
    /**
     * Overview of all instructors/examiners' Google Calendar health, conflicts, and failed syncs.
     * Explicitly strips all OAuth tokens and personal calendar event details.
     */
    public function overview(Request $request): JsonResponse
    {
        $tz = config('google_calendar.timezone', 'Australia/Adelaide');
        $providers = Instructor::whereNull('admin_deleted_at')
            ->withCount([
                'calendarConflicts as open_conflicts_count' => fn ($q) => $q->where('status', 'open'),
                'bookings as upcoming_bookings_count' => fn ($q) => $q
                    ->whereIn('booking_status', ['confirmed', 'in_progress'])
                    ->where('end_time', '>=', Carbon::now($tz)),
                'bookings as failed_sync_bookings_count' => fn ($q) => $q
                    ->where('booking_status', 'confirmed')
                    ->where('payment_status', 'paid')
                    ->where('google_sync_status', 'failed'),
            ])
            ->orderByDesc('is_active')
            ->orderBy('name')
            ->get([
                'id',
                'name',
                'email',
                'is_examiner',
                'is_active',
                'verification_status',
                'google_account_email',
                'google_booking_calendar_name',
                'google_connection_status',
                'google_last_synced_at',
                'google_sync_error',
                'travel_buffer_minutes',
                'min_booking_notice_hours',
            ]);

        $conflicts = GoogleCalendarConflict::with([
            'instructor:id,name,is_examiner',
            'booking:id,booking_reference,start_time,end_time,booking_status,payment_status',
        ])
            ->where('status', 'open')
            ->orderByDesc('detected_at')
            ->limit(50)
            ->get();

        $failedBookings = Booking::with(['instructor:id,name,is_examiner', 'serviceType:id,name'])
            ->where('booking_status', 'confirmed')
            ->where('payment_status', 'paid')
            ->whereIn('google_sync_status', ['failed', 'conflict'])
            ->orderByDesc('updated_at')
            ->limit(30)
            ->get(['id', 'booking_reference', 'instructor_id', 'service_type_id', 'start_time', 'end_time', 'google_sync_status', 'google_sync_error', 'google_sync_attempts']);

        $failedJobsCount = Schema::hasTable('failed_jobs')
            ? DB::table('failed_jobs')->where('payload', 'like', '%GoogleCalendar%')->count()
            : 0;

        return response()->json([
            'status' => 'success',
            'providers' => $providers,
            'open_conflicts' => $conflicts,
            'failed_bookings' => $failedBookings,
            'failed_jobs_count' => $failedJobsCount,
            'cron_status' => Cache::get('google-calendar:last-cron-run'),
        ]);
    }

    public function syncProvider(int $instructorId, CalendarSyncService $sync): JsonResponse
    {
        $instructor = Instructor::whereNull('admin_deleted_at')->findOrFail($instructorId);
        abort_unless($instructor->hasGoogleCalendarConnected(), 422, 'Provider does not have a connected Google Calendar.');

        try {
            $summary = $sync->syncInstructor($instructor);
        } catch (\Throwable $e) {
            return response()->json([
                'status' => 'error',
                'message' => $e->getMessage() ?: 'Synchronisation failed.',
            ], 422);
        }

        return response()->json([
            'status' => 'success',
            'message' => "Synced calendar for {$instructor->name}.",
            'summary' => $summary,
        ]);
    }

    public function resolveConflict(Request $request, int $conflictId): JsonResponse
    {
        $validated = $request->validate([
            'resolution_note' => 'nullable|string|max:500',
        ]);

        $conflict = GoogleCalendarConflict::findOrFail($conflictId);
        $conflict->update([
            'status' => 'resolved',
            'resolved_at' => now(),
            'resolved_by' => $request->user()->id,
            'resolution_note' => $validated['resolution_note'] ?? 'Resolved by administrator.',
        ]);

        return response()->json([
            'status' => 'success',
            'message' => 'Conflict resolved.',
        ]);
    }

    public function retryBookingSync(int $bookingId, CalendarSyncService $sync): JsonResponse
    {
        $booking = Booking::with(['instructor', 'serviceType', 'location'])->findOrFail($bookingId);
        abort_unless($booking->booking_status === 'confirmed' && $booking->payment_status === 'paid', 422, 'Only confirmed paid bookings can be synced.');

        $sync->syncConfirmedBooking($booking);

        $fresh = $booking->fresh();
        return response()->json([
            'status' => $fresh->google_sync_status === 'synced' ? 'success' : 'error',
            'message' => $fresh->google_sync_status === 'synced'
                ? "Synced booking {$fresh->booking_reference} to Google Calendar."
                : ($fresh->google_sync_error ?: 'Retry failed.'),
            'booking' => $fresh,
        ], $fresh->google_sync_status === 'synced' ? 200 : 422);
    }
}
