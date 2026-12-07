<?php

namespace App\Console\Commands;

use App\Models\SyndicationFeed;
use App\Services\Syndication\JobrapidoFeedService;
use Illuminate\Console\Command;

class ImportSyndicationXmlCommand extends Command
{
    protected $signature = 'syndication:import-xml
        {path : Full path of a downloaded XML file on this server}
        {--feed= : Feed slug (default: first active feed)}';

    protected $description = 'Import a downloaded XML job feed into our saved jobs (use when the remote feed returns HTTP 429)';

    public function handle(JobrapidoFeedService $feeds): int
    {
        $path = (string) $this->argument('path');
        if (! is_readable($path)) {
            $this->error("File not readable: {$path}");

            return self::FAILURE;
        }

        $slug = trim((string) $this->option('feed'));
        $feed = $slug !== ''
            ? SyndicationFeed::query()->where('slug', $slug)->first()
            : SyndicationFeed::query()->where('is_active', true)->orderBy('sort_order')->first();

        if (! $feed) {
            $this->error('No matching syndication feed found.');

            return self::FAILURE;
        }

        $result = $feeds->importFromFile($feed, $path);
        $this->info("Feed \"{$feed->slug}\": parsed {$result['parsed']} jobs, saved {$result['saved']}.");

        return $result['saved'] > 0 ? self::SUCCESS : self::FAILURE;
    }
}
