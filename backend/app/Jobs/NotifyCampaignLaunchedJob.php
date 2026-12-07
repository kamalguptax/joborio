<?php

namespace App\Jobs;

use App\Models\Creator;
use App\Models\Program;
use App\Models\Publisher;
use App\Models\PublisherUser;
use App\Services\Notifications\UserNotificationService;
use App\Services\Programs\ProgramMatchingService;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;
use Illuminate\Support\Facades\Log;

/**
 * Tells every eligible creator and every activated publisher that a campaign
 * just went live. The notification stays unread (and visible in the dashboard)
 * until the person reads it.
 */
class NotifyCampaignLaunchedJob implements ShouldQueue
{
    use Queueable;

    public const TYPE = 'campaign_launched';

    public function __construct(public int $programId) {}

    public function handle(UserNotificationService $notifications, ProgramMatchingService $matching): void
    {
        // Claim the launch atomically so a second save/queue retry can never notify twice.
        $claimed = Program::query()
            ->whereKey($this->programId)
            ->where('status', 'active')
            ->whereNull('launch_notified_at')
            ->update(['launch_notified_at' => now()]);

        if ($claimed !== 1) {
            return;
        }

        $program = Program::query()->with(['listing', 'employer'])->find($this->programId);
        if (! $program) {
            return;
        }

        $brand = $program->employer?->company_name ?: $program->listing?->company_name;
        $title = 'New campaign live: '.$program->title;
        $body = $brand
            ? "{$brand} just launched a new campaign. Open it and start promoting."
            : 'A new campaign just went live. Open it and start promoting.';

        $creatorUserIds = [];
        Creator::query()
            ->whereHas('user', fn ($q) => $q->where('is_active', true))
            ->with('niches')
            ->chunkById(500, function ($creators) use (&$creatorUserIds, $program, $matching) {
                $ids = [];
                foreach ($creators as $creator) {
                    if ($creator->user_id && $matching->creatorEligible($program, $creator)) {
                        $ids[] = (int) $creator->user_id;
                    }
                }
                $creatorUserIds = array_merge($creatorUserIds, $ids);
            });

        $publisherUserIds = PublisherUser::query()
            ->where('is_active', true)
            ->whereIn('publisher_id', Publisher::query()
                ->where('status', Publisher::STATUS_ACTIVATED)
                ->select('id'))
            ->pluck('user_id')
            ->map(fn ($id) => (int) $id)
            ->all();

        $notifications->notifyMany(
            $creatorUserIds,
            self::TYPE,
            $title,
            $body,
            ['program_id' => $program->id, 'link' => '/creator/campaigns'],
        );

        // A user can be both; skip duplicates so nobody gets two alerts.
        $notifications->notifyMany(
            array_values(array_diff($publisherUserIds, $creatorUserIds)),
            self::TYPE,
            $title,
            $body,
            ['program_id' => $program->id, 'link' => '/publisher/marketplace'],
        );

        Log::info('upclift.campaign_launch_notified', [
            'program_id' => $program->id,
            'creators' => count($creatorUserIds),
            'publishers' => count($publisherUserIds),
        ]);
    }
}
