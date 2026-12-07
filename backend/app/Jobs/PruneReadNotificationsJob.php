<?php

namespace App\Jobs;

use App\Models\UserNotification;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;

/**
 * Removes notifications that were READ more than N days ago.
 * Unread notifications are never touched, however old they are.
 */
class PruneReadNotificationsJob implements ShouldQueue
{
    use Queueable;

    public function handle(): void
    {
        $days = max(1, (int) config('upclift.notifications.read_retention_days', 15));

        UserNotification::query()
            ->whereNotNull('read_at')
            ->where('read_at', '<', now()->subDays($days))
            ->delete();
    }
}
