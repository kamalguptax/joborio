<?php

namespace App\Console\Commands;

use App\Services\Syndication\JobrapidoFeedService;
use Illuminate\Console\Command;

class PurgeSyndicationJobsCommand extends Command
{
    protected $signature = 'syndication:purge';

    protected $description = 'Delete saved XML jobs older than the retention window (default 15 days) or past their expiry date';

    public function handle(JobrapidoFeedService $feeds): int
    {
        $this->info('Purged '.$feeds->purgeSavedJobs().' expired saved jobs.');

        return self::SUCCESS;
    }
}
