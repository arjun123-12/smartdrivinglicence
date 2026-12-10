<?php

namespace App\Console\Commands;

use App\Models\Instructor;
use App\Services\CalendarSyncService;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Log;

class SyncGoogleCalendarsCommand extends Command
{
    protected $signature = 'google-calendar:sync {--instructor= : Synchronise a specific instructor or examiner ID}';

    protected $description = 'Synchronise connected Google Calendars, retry failed booking events, and check calendar conflicts';

    public function handle(CalendarSyncService $sync): int
    {
        $instructorOption = $this->option('instructor');
        $lockKey = 'google-calendar:sync-command' . ($instructorOption !== null ? ':' . (int) $instructorOption : '');
        $lock = Cache::lock($lockKey, 240);

        if (!$lock->get()) {
            $this->warn('Another Google Calendar synchronisation is already running; skipping overlapping run.');
            return self::SUCCESS;
        }

        try {
            $query = Instructor::whereNull('admin_deleted_at')
                ->where('is_active', true)
                ->whereNotNull('google_calendar_refresh_token')
                ->where('google_connection_status', '!=', 'disconnected');

            if ($instructorOption !== null) {
                $query->whereKey((int) $instructorOption);
            }

            $instructors = $query->get();

            if ($instructors->isEmpty()) {
                Cache::put('google-calendar:last-cron-run', [
                    'ran_at' => now()->toIso8601String(),
                    'synced' => 0,
                    'failed' => 0,
                    'providers_checked' => 0,
                ], now()->addDays(7));
                $this->info('No connected Google Calendar providers found.');
                return self::SUCCESS;
            }

            $synced = 0;
            $failed = 0;

            foreach ($instructors as $instructor) {
                try {
                    $summary = $sync->syncInstructor($instructor);
                    $synced++;
                    $this->line(sprintf(
                        'Synced #%d (%s): %d busy blocks, %d retried, %d new conflicts.',
                        $instructor->id,
                        $instructor->name,
                        $summary['busy_blocks_count'] ?? 0,
                        $summary['retried_bookings_synced'] ?? 0,
                        $summary['conflicts_detected'] ?? 0
                    ));
                } catch (\Throwable $e) {
                    $failed++;
                    $safeMsg = mb_substr($e->getMessage(), 0, 250);
                    if ($instructor->exists && empty($instructor->fresh()?->google_sync_error)) {
                        $instructor->update(['google_sync_error' => $safeMsg]);
                    }
                    Log::warning("Google Calendar cron sync failed for provider #{$instructor->id}: {$safeMsg}");
                    $this->warn("Failed syncing #{$instructor->id} ({$instructor->name}): {$safeMsg}");
                }
            }

            Cache::put('google-calendar:last-cron-run', [
                'ran_at' => now()->toIso8601String(),
                'synced' => $synced,
                'failed' => $failed,
                'providers_checked' => $instructors->count(),
            ], now()->addDays(7));

            Log::info("Google Calendar sync completed: {$synced} succeeded, {$failed} failed.");
            $this->info("Completed Google Calendar sync: {$synced} succeeded, {$failed} failed.");

            return self::SUCCESS;
        } finally {
            $lock->release();
        }
    }
}
