<?php

namespace App\Jobs;

use App\Services\Publishers\CommunityXmlFeedSyncService;
use App\Services\Syndication\JobrapidoFeedService;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldBeUnique;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Bus\Dispatchable;
use Illuminate\Queue\InteractsWithQueue;
use Illuminate\Queue\SerializesModels;
use Illuminate\Support\Facades\Log;

/**
 * Admin "Refresh caches": force re-download of every syndication feed (each XML can be
 * hundreds of MB) and rebuild community job lists. Runs on the queue because doing this
 * inside a web request hits PHP time/memory limits and returns HTTP 500.
 */
class RefreshAllSyndicationFeedsJob implements ShouldQueue, ShouldBeUnique
{
    use Dispatchable, InteractsWithQueue, Queueable, SerializesModels;

    /** Seconds the job may run. Keep DB_QUEUE_RETRY_AFTER and the worker --timeout above this. */
    public int $timeout = 1800;

    /** Never retry automatically: a retry means downloading every feed again. */
    public int $tries = 1;

    /** Ignore repeat clicks while a refresh is already queued or running. */
    public int $uniqueFor = 1800;

    public function handle(
        JobrapidoFeedService $feeds,
        CommunityXmlFeedSyncService $communityFeeds,
    ): void {
        @set_time_limit($this->timeout);

        $merged = $feeds->warmFeed(true);
        $sync = $communityFeeds->syncAllCommunities();

        Log::info('upclift.syndication_refresh_all_done', [
            'total_in_feed' => count($merged['jobs'] ?? []),
            'community_feed_sync' => $sync,
        ]);
    }

    public function failed(?\Throwable $e): void
    {
        Log::error('upclift.syndication_refresh_all_failed', [
            'error' => $e?->getMessage(),
        ]);
    }
}
