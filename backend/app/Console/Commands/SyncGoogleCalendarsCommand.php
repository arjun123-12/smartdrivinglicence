<?php

namespace App\Console\Commands;

use App\Models\Instructor;
use App\Services\CalendarSyncService;
use Illuminate\Console\Command;

class SyncGoogleCalendarsCommand extends Command
{
    protected $signature = 'google-calendar:sync {--instructor= : Synchronise a specific instructor or examiner ID}';

    protected $description = 'Synchronise connected Google Calendars, retry failed booking events, and check calendar conflicts';

    public function handle(CalendarSyncService $sync): int
    {
        $instructorOption = $this->option('instructor');

        $query = Instructor::whereNull('admin_deleted_at')
            ->where('is_active', true)
            ->whereNotNull('google_calendar_refresh_token')
            ->where('google_connection_status', '!=', 'disconnected');

        if ($instructorOption !== null) {
            $query->whereKey((int) $instructorOption);
        }

        $instructors = $query->get();

        if ($instructors->isEmpty()) {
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
                $this->warn("Failed syncing #{$instructor->id} ({$instructor->name}): " . $e->getMessage());
            }
        }

        $this->info("Completed Google Calendar sync: {$synced} succeeded, {$failed} failed.");

        return self::SUCCESS;
    }
}
