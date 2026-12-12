<?php

namespace App\Console\Commands;

use App\Models\EmailLog;
use App\Services\BookingEmailService;
use Illuminate\Console\Command;

class RetryFailedEmailsCommand extends Command
{
    protected $signature = 'emails:retry-failed {--limit=25 : Max failed emails to retry}';

    protected $description = 'Retry failed transactional emails without requiring persistent queue workers (Hostinger-safe)';

    public function handle(BookingEmailService $emailService): int
    {
        $limit = max(1, min(100, (int) $this->option('limit')));
        $logs = EmailLog::whereIn('status', ['failed', 'pending'])
            ->where('attempts', '<', 5)
            ->orderBy('id')
            ->limit($limit)
            ->get();

        $sent = 0;
        $failed = 0;

        foreach ($logs as $log) {
            $updated = $emailService->retryEmailLog($log);
            if ($updated->status === 'sent') {
                $sent++;
            } else {
                $failed++;
            }
        }

        $this->info("Email retry run finished: {$sent} sent, {$failed} failed.");
        return self::SUCCESS;
    }
}
