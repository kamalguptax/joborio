<?php

namespace App\Providers;

use Illuminate\Support\Facades\URL;
use Illuminate\Support\ServiceProvider;

class AppServiceProvider extends ServiceProvider
{
    /**
     * Register any application services.
     */
    public function register(): void
    {
        // One instance per request/worker: the merged feed is memoized inside it, so
        // CommunityXmlFeedSyncService (called once per community) no longer re-reads
        // and re-unserializes the whole feed every time.
        $this->app->singleton(\App\Services\Syndication\JobrapidoFeedService::class);
    }

    /**
     * Bootstrap any application services.
     */
    public function boot(): void
    {
        if ($this->app->runningInConsole()) {
            return;
        }

        $appUrl = config('app.url');
        if (! is_string($appUrl) || $appUrl === '') {
            return;
        }

        URL::forceRootUrl(rtrim($appUrl, '/'));

        $scheme = parse_url($appUrl, PHP_URL_SCHEME);
        if ($scheme === 'https') {
            URL::forceScheme('https');
        }
    }
}
