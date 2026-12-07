<?php

namespace App\Services\Syndication;

use App\Models\SyndicationFeed;
use Illuminate\Contracts\Cache\Repository;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Str;
use SimpleXMLElement;
use Throwable;

class JobrapidoFeedService
{
    /** Bumped when payload shape / parser changes so stale empty caches are ignored. */
    private const MERGED_CACHE_KEY = 'syndication:merged:v4';

    /**
     * @return array{jobs: list<array<string, mixed>>, source: array<string, mixed>}
     */
    public function loadFeed(): array
    {
        $this->ensureDefaultFeedFromConfig();

        $ttl = (int) config('upclift.jobrapido_feed_cache_seconds', 900);
        $cached = $this->cache()->get(self::MERGED_CACHE_KEY);
        if ($this->isUsableCachePayload($cached)) {
            return $cached;
        }

        $payload = $this->buildMergedFeed();
        // Never cache a hard-empty error response for an hour — that hides a live XML.
        if (count($payload['jobs']) > 0 || ! $this->payloadHasFetchError($payload)) {
            $this->cache()->put(self::MERGED_CACHE_KEY, $payload, $ttl);
        }

        return $payload;
    }

    public function clearCache(): void
    {
        $this->cache()->forget(self::MERGED_CACHE_KEY);
        SyndicationFeed::query()->pluck('id')->each(function (int $id) {
            $this->cache()->forget($this->feedCacheKey($id));
            $this->cache()->forget($this->cooldownCacheKey($id));
        });
    }

    public function clearFeedCache(SyndicationFeed $feed): void
    {
        $this->cache()->forget($this->feedCacheKey($feed->id));
        $this->cache()->forget($this->cooldownCacheKey($feed->id));
        $this->cache()->forget(self::MERGED_CACHE_KEY);
    }

    /**
     * @return array{jobs: list<array<string, mixed>>, source: array<string, mixed>}
     */
    public function refreshFeed(SyndicationFeed $feed): array
    {
        $this->clearFeedCache($feed);
        $payload = $this->loadSingleFeed($feed, true);
        $this->cache()->forget(self::MERGED_CACHE_KEY);

        return $payload;
    }

    /**
     * @return array<string, mixed>
     */
    public function probeFeed(SyndicationFeed $feed): array
    {
        $payload = $this->fetchAndParseForFeed($feed);

        return [
            'job_count' => count($payload['jobs']),
            'source' => $payload['source'],
            'sample_jobs' => array_slice($payload['jobs'], 0, 3),
        ];
    }

    private function cache(): Repository
    {
        $store = (string) config('upclift.jobrapido_feed_cache_store', 'file');

        return Cache::store($store);
    }

    private function feedCacheKey(int $feedId): string
    {
        return 'syndication:feed:'.$feedId.':v3';
    }

    private function lastGoodCacheKey(int $feedId): string
    {
        return 'syndication:feed:'.$feedId.':last_good:v3';
    }

    /** Set after a failed download so we stop hammering the remote feed (HTTP 429). */
    private function cooldownCacheKey(int $feedId): string
    {
        return 'syndication:feed:'.$feedId.':cooldown:v1';
    }

    /**
     * @param  mixed  $cached
     * @phpstan-assert-if-true array{jobs: list<array<string, mixed>>, source: array<string, mixed>} $cached
     */
    private function isUsableCachePayload(mixed $cached): bool
    {
        return is_array($cached)
            && isset($cached['jobs'], $cached['source'])
            && is_array($cached['jobs']);
    }

    /**
     * @param  array{jobs: list<array<string, mixed>>, source: array<string, mixed>}  $payload
     */
    private function payloadHasFetchError(array $payload): bool
    {
        if (! empty($payload['source']['error'])) {
            return true;
        }
        foreach ($payload['source']['feeds'] ?? [] as $feedMeta) {
            if (is_array($feedMeta) && ! empty($feedMeta['error'])) {
                return true;
            }
        }

        return false;
    }

    private function ensureDefaultFeedFromConfig(): void
    {
        $url = (string) config('upclift.jobrapido_feed_url');
        if ($url === '') {
            return;
        }

        // Migrate installs still pointed at the empty Jobrapido GCS XML.
        $stale = SyndicationFeed::query()
            ->where(function ($q) {
                $q->where('feed_url', 'like', '%jr-databox-syndication-public%')
                    ->orWhere('feed_url', 'like', '%jobrapido_Vigyapanam_IN.xml%');
            })
            ->get();
        foreach ($stale as $row) {
            $row->update([
                'feed_url' => $url,
                'name' => $row->slug === 'vigyapanam-in'
                    ? 'Vigyapanam India (WhatJobs)'
                    : $row->name,
                'last_error' => null,
            ]);
            $this->clearFeedCache($row);
        }

        if (SyndicationFeed::query()->exists()) {
            return;
        }

        SyndicationFeed::create([
            'name' => 'Vigyapanam India (WhatJobs)',
            'slug' => 'vigyapanam-in',
            'feed_url' => $url,
            'format' => 'jobrapido',
            'job_xpath' => '//job',
            'country_code' => 'IN',
            'is_active' => true,
            'use_sample_when_empty' => (bool) config('upclift.jobrapido_feed_use_sample_when_empty', true),
            'sample_path' => is_readable((string) config('upclift.jobrapido_feed_sample_path'))
                ? (string) config('upclift.jobrapido_feed_sample_path')
                : null,
            'sort_order' => 0,
        ]);
    }

    private function looksLikeHtmlErrorPage(string $body): bool
    {
        $head = strtolower(substr(ltrim($body), 0, 240));

        return str_starts_with($head, '<!doctype html')
            || str_starts_with($head, '<html')
            || str_contains($head, 'too many requests')
            || str_contains($head, 'cf-ray');
    }

    /**
     * @return array{jobs: list<array<string, mixed>>, source: array<string, mixed>}
     */
    private function buildMergedFeed(): array
    {
        $feeds = SyndicationFeed::query()
            ->where('is_active', true)
            ->orderBy('sort_order')
            ->orderBy('name')
            ->get();

        $allJobs = [];
        $feedMeta = [];

        foreach ($feeds as $feed) {
            $payload = $this->loadSingleFeed($feed, false);
            $feedMeta[] = array_merge($payload['source'], [
                'feed_id' => $feed->id,
                'feed_name' => $feed->name,
                'feed_slug' => $feed->slug,
                'job_count' => count($payload['jobs']),
            ]);
            foreach ($payload['jobs'] as $job) {
                $allJobs[] = $job;
            }
        }

        $allJobs = $this->uniqueJobs($allJobs);

        return [
            'jobs' => $allJobs,
            'source' => [
                'feeds' => $feedMeta,
                'feed_count' => count($feedMeta),
                'total_jobs' => count($allJobs),
                'storage' => 'live_feed_cache_only',
            ],
        ];
    }

    /**
     * Keep one card per job across merged feeds (same reference, or same title+company+location).
     *
     * @param  list<array<string, mixed>>  $jobs
     * @return list<array<string, mixed>>
     */
    private function uniqueJobs(array $jobs): array
    {
        $seenRef = [];
        $seenFingerprint = [];
        $out = [];

        foreach ($jobs as $job) {
            $ref = strtolower(trim((string) ($job['reference_id'] ?? '')));
            if ($ref !== '') {
                $raw = str_contains($ref, ':') ? substr($ref, (int) strrpos($ref, ':') + 1) : $ref;
                if (isset($seenRef[$ref]) || ($raw !== '' && isset($seenRef[$raw]))) {
                    continue;
                }
                $seenRef[$ref] = true;
                if ($raw !== '') {
                    $seenRef[$raw] = true;
                }
            }

            $fingerprint = strtolower(trim(implode('|', [
                (string) ($job['title'] ?? ''),
                (string) ($job['company'] ?? ''),
                (string) ($job['location_label'] ?? $job['location'] ?? ''),
            ])));
            if ($fingerprint !== '||' && isset($seenFingerprint[$fingerprint])) {
                continue;
            }
            if ($fingerprint !== '||') {
                $seenFingerprint[$fingerprint] = true;
            }

            $out[] = $job;
        }

        return $out;
    }

    /**
     * Keep our own copy of the jobs (default 15 days) so a remote 429 never empties the site.
     *
     * @param  list<array<string, mixed>>  $jobs
     */
    private function saveJobsCopy(SyndicationFeed $feed, array $jobs): void
    {
        try {
            app(SyndicatedJobStore::class)->store((int) $feed->id, $jobs);
        } catch (Throwable $e) {
            // Table missing (migration not run) or DB hiccup — never break the live feed for this.
            report($e);
        }
    }

    /**
     * Saved jobs still inside the retention window, shaped like a feed payload.
     *
     * @return array{jobs: list<array<string, mixed>>, source: array<string, mixed>}|null
     */
    private function savedJobsPayload(SyndicationFeed $feed, string $error): ?array
    {
        try {
            $store = app(SyndicatedJobStore::class);
            $jobs = $store->active((int) $feed->id);
        } catch (Throwable) {
            return null;
        }

        if ($jobs === []) {
            return null;
        }

        return [
            'jobs' => $jobs,
            'source' => [
                'url' => $feed->feed_url,
                'publisher' => null,
                'lastbuilddate' => null,
                'error' => $error,
                'stale' => true,
                'saved_copy' => true,
                'feed_note' => 'Live feed unavailable ('.$error.'). Showing '.count($jobs)
                    .' saved jobs (kept '.$store->retentionDays().' days, expired jobs hidden).',
            ],
        ];
    }

    /**
     * Import a downloaded XML file (when the remote feed is blocking us) and save the jobs.
     *
     * @return array{parsed: int, saved: int}
     */
    public function importFromFile(SyndicationFeed $feed, string $path): array
    {
        $parsed = $this->parseJobsFromXmlFile($path, $feed);
        $jobs = $parsed['jobs'];
        $saved = $jobs === [] ? 0 : app(SyndicatedJobStore::class)->store((int) $feed->id, $jobs);

        $this->clearFeedCache($feed);

        return ['parsed' => count($jobs), 'saved' => $saved];
    }

    public function purgeSavedJobs(): int
    {
        return app(SyndicatedJobStore::class)->purge();
    }

    /**
     * @return array{jobs: list<array<string, mixed>>, source: array<string, mixed>}
     */
    private function loadSingleFeed(SyndicationFeed $feed, bool $forceFresh): array
    {
        $ttl = (int) config('upclift.jobrapido_feed_cache_seconds', 900);
        $key = $this->feedCacheKey($feed->id);

        if (! $forceFresh) {
            $cached = $this->cache()->get($key);
            if ($this->isUsableCachePayload($cached) && count($cached['jobs']) > 0) {
                return $cached;
            }
        }

        $cooldownKey = $this->cooldownCacheKey($feed->id);
        $lastGoodKey = $this->lastGoodCacheKey($feed->id);

        // A recent download failed (e.g. WhatJobs HTTP 429). Do not hit the remote feed
        // again on every API request — that keeps the rate limit alive. Serve the last
        // good snapshot if we have one, otherwise an empty payload that explains why.
        if (! $forceFresh) {
            $cooling = $this->cache()->get($cooldownKey);
            if ($cooling !== null) {
                $coolingError = is_string($cooling) ? $cooling : 'COOLDOWN';
                $saved = $this->savedJobsPayload($feed, $coolingError);
                if ($saved !== null) {
                    return $saved;
                }

                $lastGood = $this->cache()->get($lastGoodKey);
                if ($this->isUsableCachePayload($lastGood) && count($lastGood['jobs']) > 0) {
                    $lastGood['source']['stale'] = true;
                    $lastGood['source']['error'] = is_string($cooling) ? $cooling : 'COOLDOWN';

                    return $lastGood;
                }

                return $this->mergeSampleIfNeeded($feed, [
                    'jobs' => [],
                    'source' => [
                        'url' => $feed->feed_url,
                        'publisher' => null,
                        'lastbuilddate' => null,
                        'error' => is_string($cooling) && $cooling !== '' ? $cooling : 'COOLDOWN',
                        'cooldown' => true,
                    ],
                ]);
            }

            // Short guard so parallel requests do not all start a 40MB download at once.
            $this->cache()->put($cooldownKey, 'FETCH_IN_PROGRESS', 90);
        }

        $payload = $this->fetchAndParseForFeed($feed);

        if (count($payload['jobs']) > 0) {
            $this->cache()->forget($cooldownKey);
            $this->saveJobsCopy($feed, $payload['jobs']);
            $this->cache()->put($key, $payload, $ttl);
            // Keep a longer-lived snapshot so HTTP 429 does not wipe the API for an hour.
            $this->cache()->put($this->lastGoodCacheKey($feed->id), $payload, 86400 * 7);

            return $payload;
        }

        // Failed or empty download: back off for 10 minutes (30 for rate limits).
        $failure = (string) ($payload['source']['error'] ?? '');
        if (! $forceFresh && $failure !== '') {
            $this->cache()->put(
                $cooldownKey,
                $failure,
                in_array($failure, ['HTTP_429', 'CLOUDFLARE_BLOCKED'], true) ? 1800 : 600,
            );
        } elseif (! $forceFresh) {
            $this->cache()->forget($cooldownKey);
        }

        $saved = $this->savedJobsPayload($feed, $failure !== '' ? $failure : 'EMPTY_FEED');
        if ($saved !== null) {
            return $saved;
        }

        $lastGood = $this->cache()->get($this->lastGoodCacheKey($feed->id));
        if ($this->isUsableCachePayload($lastGood) && count($lastGood['jobs']) > 0) {
            $stale = $lastGood;
            $stale['source']['stale'] = true;
            $stale['source']['error'] = $payload['source']['error'] ?? ($stale['source']['error'] ?? null);
            $stale['source']['feed_note'] = 'Serving last good cache after live fetch failed ('
                .($payload['source']['error'] ?? 'empty').').';

            return $stale;
        }

        // Do not put empty error payloads into the hot cache.
        return $payload;
    }

    /**
     * @return array{jobs: list<array<string, mixed>>, source: array<string, mixed>}
     */
    private function fetchAndParseForFeed(SyndicationFeed $feed): array
    {
        $url = $feed->feed_url;
        $source = [
            'url' => $url,
            'publisher' => null,
            'lastbuilddate' => null,
        ];

        $tmp = tempnam(sys_get_temp_dir(), 'upclift_feed_');
        if ($tmp === false) {
            $payload = $this->mergeSampleIfNeeded($feed, [
                'jobs' => [],
                'source' => array_merge($source, ['error' => 'TEMP_FILE_FAILED']),
            ]);
            $this->persistFeedStats($feed, $payload, 'TEMP_FILE_FAILED');

            return $payload;
        }

        try {
            // Stream the ~40MB WhatJobs XML to disk — do not hold the body in PHP memory.
            $response = Http::timeout(180)
                ->withHeaders([
                    'User-Agent' => 'Mozilla/5.0 (compatible; UpcliftFeedBot/1.0; +https://upclift.sevenapps.in)',
                    'Accept' => 'application/xml,text/xml,*/*;q=0.8',
                    'Accept-Language' => 'en-IN,en;q=0.9',
                ])
                ->withOptions(['sink' => $tmp])
                ->retry(
                    4,
                    fn (int $attempt) => min(10000, 2000 * $attempt),
                    function ($exception) {
                        if ($exception instanceof \Illuminate\Http\Client\ConnectionException) {
                            return true;
                        }
                        $status = method_exists($exception, 'response')
                            ? $exception->response?->status()
                            : null;

                        return in_array($status, [429, 502, 503, 504], true);
                    },
                    false,
                )
                ->get($url);
        } catch (Throwable $e) {
            @unlink($tmp);
            $error = 'FETCH_FAILED';
            $payload = $this->mergeSampleIfNeeded($feed, [
                'jobs' => [],
                'source' => array_merge($source, [
                    'error' => $error,
                    'error_message' => $e->getMessage(),
                ]),
            ]);
            $this->persistFeedStats($feed, $payload, $error);

            return $payload;
        }

        if (! $response->successful()) {
            @unlink($tmp);
            $error = 'HTTP_'.$response->status();
            $payload = $this->mergeSampleIfNeeded($feed, [
                'jobs' => [],
                'source' => array_merge($source, ['error' => $error]),
            ]);
            $this->persistFeedStats($feed, $payload, $error);

            return $payload;
        }

        $size = is_file($tmp) ? (int) filesize($tmp) : 0;
        if ($size < 32) {
            @unlink($tmp);
            $error = 'EMPTY_BODY';
            $payload = $this->mergeSampleIfNeeded($feed, [
                'jobs' => [],
                'source' => array_merge($source, ['error' => $error]),
            ]);
            $this->persistFeedStats($feed, $payload, $error);

            return $payload;
        }

        $head = (string) file_get_contents($tmp, false, null, 0, 240);
        if ($this->looksLikeHtmlErrorPage($head)) {
            @unlink($tmp);
            $error = 'CLOUDFLARE_BLOCKED';
            $payload = $this->mergeSampleIfNeeded($feed, [
                'jobs' => [],
                'source' => array_merge($source, ['error' => $error]),
            ]);
            $this->persistFeedStats($feed, $payload, $error);

            return $payload;
        }

        try {
            $parsed = $this->parseJobsFromXmlFile($tmp, $feed);
        } catch (Throwable $e) {
            @unlink($tmp);
            $error = 'PARSE_FAILED';
            $payload = $this->mergeSampleIfNeeded($feed, [
                'jobs' => [],
                'source' => array_merge($source, [
                    'error' => $error,
                    'error_message' => $e->getMessage(),
                ]),
            ]);
            $this->persistFeedStats($feed, $payload, $error);

            return $payload;
        }

        @unlink($tmp);

        $source['publisher'] = $parsed['publisher'];
        $source['lastbuilddate'] = $parsed['lastbuilddate'];
        $source['bytes'] = $size;

        $payload = $this->mergeSampleIfNeeded($feed, [
            'jobs' => $parsed['jobs'],
            'source' => $source,
        ]);
        $this->persistFeedStats($feed, $payload, $payload['source']['error'] ?? null);

        return $payload;
    }

    /**
     * @param  array{jobs: list<array<string, mixed>>, source: array<string, mixed>}  $payload
     */
    private function persistFeedStats(SyndicationFeed $feed, array $payload, ?string $error): void
    {
        $feed->update([
            'last_fetched_at' => now(),
            'last_job_count' => count($payload['jobs']),
            'last_error' => $error,
            'last_publisher' => $payload['source']['publisher'] ?? null,
            'last_build_date' => $payload['source']['lastbuilddate'] ?? null,
        ]);
    }

    /**
     * @param  array{jobs: list<array<string, mixed>>, source: array<string, mixed>}  $payload
     * @return array{jobs: list<array<string, mixed>>, source: array<string, mixed>}
     */
    private function mergeSampleIfNeeded(SyndicationFeed $feed, array $payload): array
    {
        if (count($payload['jobs']) > 0) {
            return $payload;
        }

        if (! $feed->use_sample_when_empty) {
            $err = (string) ($payload['source']['error'] ?? '');
            $payload['source']['feed_note'] = match (true) {
                $err === 'HTTP_429', $err === 'CLOUDFLARE_BLOCKED' => 'WhatJobs rate-limited Upclift ('.$err.'). The XML still has jobs — retry refresh in a few minutes.',
                str_starts_with($err, 'HTTP_') => 'Upclift could not download the WhatJobs XML ('.$err.'). The remote feed may still have jobs.',
                $err === 'PARSE_FAILED', $err === 'INVALID_XML' => 'Upclift downloaded the XML but failed to parse it ('.$err.').',
                $err === 'FETCH_FAILED' => 'Upclift could not reach feeds.whatjobs.com. The remote XML may still have jobs.',
                default => 'Upclift cache has 0 jobs right now. This does not mean the WhatJobs XML is empty — refresh the feed cache.',
            };

            return $payload;
        }

        $samplePath = $feed->sample_path
            ?: (string) config('upclift.jobrapido_feed_sample_path');

        if (! is_readable($samplePath)) {
            $payload['source']['feed_note'] = 'Live feed empty; no sample file configured.';

            return $payload;
        }

        $body = file_get_contents($samplePath);
        if ($body === false || trim($body) === '') {
            return $payload;
        }

        libxml_use_internal_errors(true);
        $xml = simplexml_load_string($body, SimpleXMLElement::class, LIBXML_NOCDATA);
        if ($xml === false) {
            return $payload;
        }

        $sampleJobs = $this->parseJobsFromXml($xml, $feed);
        if ($sampleJobs === []) {
            return $payload;
        }

        foreach ($sampleJobs as &$job) {
            $job['is_sample'] = true;
        }
        unset($job);

        $payload['jobs'] = $sampleJobs;
        $payload['source']['sample_fallback'] = true;
        $payload['source']['sample_path'] = basename($samplePath);
        $payload['source']['feed_note'] =
            'Live XML has no <job> rows yet. Showing sample jobs until the feed is populated.';

        return $payload;
    }

    /**
     * Stream-parse a feed file so a 40MB+ XML never becomes one SimpleXML DOM.
     *
     * @return array{
     *   jobs: list<array<string, mixed>>,
     *   publisher: ?string,
     *   lastbuilddate: ?string
     * }
     */
    private function parseJobsFromXmlFile(string $path, SyndicationFeed $feed): array
    {
        $previousLimit = ini_get('memory_limit');
        @ini_set('memory_limit', '512M');

        $reader = new \XMLReader();
        if (! $reader->open($path, null, LIBXML_NONET | LIBXML_COMPACT | LIBXML_NOCDATA)) {
            if (is_string($previousLimit)) {
                @ini_set('memory_limit', $previousLimit);
            }

            return ['jobs' => [], 'publisher' => null, 'lastbuilddate' => null];
        }

        $jobs = [];
        $publisher = null;
        $lastbuilddate = null;

        while ($reader->read()) {
            if ($reader->nodeType !== \XMLReader::ELEMENT) {
                continue;
            }

            $name = $reader->localName;
            if ($publisher === null && strcasecmp($name, 'publisher') === 0) {
                $publisher = $this->text($reader->readString());
                continue;
            }
            if ($lastbuilddate === null && strcasecmp($name, 'lastbuilddate') === 0) {
                $lastbuilddate = $this->text($reader->readString());
                continue;
            }
            if (strcasecmp($name, 'job') !== 0) {
                continue;
            }

            $outer = $reader->readOuterXml();
            if ($outer === '' || $outer === false) {
                continue;
            }

            libxml_use_internal_errors(true);
            $node = simplexml_load_string($outer, SimpleXMLElement::class, LIBXML_NOCDATA | LIBXML_NONET);
            unset($outer);
            if ($node === false) {
                continue;
            }

            $mapped = $this->mapJob($node, $feed);
            unset($node);
            if ($mapped !== null) {
                $jobs[] = $mapped;
            }
        }

        $reader->close();
        if (is_string($previousLimit)) {
            @ini_set('memory_limit', $previousLimit);
        }

        return [
            'jobs' => $jobs,
            'publisher' => $publisher,
            'lastbuilddate' => $lastbuilddate,
        ];
    }

    /**
     * Sample XML files are small — keep SimpleXML path for fallback only.
     *
     * @return list<array<string, mixed>>
     */
    private function parseJobsFromXml(SimpleXMLElement $xml, SyndicationFeed $feed): array
    {
        $xpath = $feed->job_xpath ?: '//job';
        $jobs = [];
        $nodes = $xml->xpath($xpath) ?: [];
        foreach ($nodes as $node) {
            $mapped = $this->mapJob($node, $feed);
            if ($mapped !== null) {
                $jobs[] = $mapped;
            }
        }

        return $jobs;
    }

    /**
     * @return array<string, mixed>|null
     */
    private function mapJob(SimpleXMLElement $node, SyndicationFeed $feed): ?array
    {
        $title = $this->text($node->title ?? null);
        $url = $this->text($node->url ?? null);
        if ($url === '') {
            $url = $this->text($node->urlDeeplink ?? null);
        }
        if ($title === '' || $url === '') {
            return null;
        }

        $referenceId = $this->text($node->reference_id ?? null);
        if ($referenceId === '') {
            $referenceId = $this->text($node->id ?? null);
        }
        if ($referenceId === '') {
            $referenceId = 'ref_'.substr(sha1($url), 0, 16);
        }

        $referenceId = $feed->slug.':'.$referenceId;

        // Capped (not unlimited) — huge CDATA descriptions are the OOM trigger. Limits are configurable.
        $textLimit = max(200, (int) config('upclift.jobrapido_description_text_limit', 20000));
        $htmlLimit = max(400, (int) config('upclift.jobrapido_description_html_limit', 40000));
        $rawDescription = (string) ($node->description ?? '');
        $descriptionText = Str::limit($this->plainText($rawDescription), $textLimit, '…');
        $descriptionHtml = $this->limitHtml(trim($rawDescription), $htmlLimit);
        unset($rawDescription);

        $category = $this->text($node->category ?? null);
        if ($category === '') {
            $category = 'Uncategorized';
        }

        $company = $this->companyName($node);

        $location = $this->text($node->location ?? null);
        $state = $this->text($node->state ?? null);
        $country = $this->text($node->country ?? null);
        if ($location === '' && isset($node->locations->location)) {
            $loc = $node->locations->location;
            $location = $this->text($loc->city ?? null);
            if ($state === '') {
                $state = $this->text($loc->state ?? null);
            }
            if ($country === '') {
                $country = $this->text($loc->country ?? null);
            }
        }
        $country = strtoupper($country !== '' ? $country : ($feed->country_code ?: 'IN'));
        if ($country === 'INDIA') {
            $country = 'IN';
        }

        $jobtype = $this->text($node->jobtype ?? null);
        if ($jobtype === '') {
            $jobtype = $this->text($node->jobType ?? null);
        }

        return [
            'reference_id' => $referenceId,
            'syndication_feed_id' => $feed->id,
            'syndication_feed_slug' => $feed->slug,
            'syndication_feed_name' => $feed->name,
            'title' => $title,
            'company' => $company,
            'location' => $location,
            'state' => $state,
            'country' => $country,
            'postalcode' => $this->text($node->postalcode ?? null),
            'url' => $url,
            'email' => $this->text($node->email ?? null),
            'website' => $this->text($node->website ?? null),
            'description_html' => $descriptionHtml,
            'description_text' => $descriptionText,
            'salary' => $this->text($node->salary ?? null) ?: $this->text($node->salaryDetails ?? null),
            'education' => $this->text($node->education ?? null),
            'jobtype' => $jobtype,
            'category' => $category,
            'experience' => $this->text($node->experience ?? null),
            'publishdate' => $this->text($node->publishdate ?? null) ?: $this->text($node->timePosted ?? null),
            'expirydate' => $this->text($node->expirydate ?? null),
            'location_label' => $this->locationLabel($location, $state, $country),
        ];
    }

    /**
     * @param  list<array<string, mixed>>  $jobs
     * @return array<string, list<string>>
     */
    public function buildFilterOptions(array $jobs): array
    {
        $pick = static function (string $key) use ($jobs): array {
            $values = [];
            foreach ($jobs as $job) {
                $v = trim((string) ($job[$key] ?? ''));
                if ($v !== '') {
                    $values[$v] = true;
                }
            }
            $list = array_keys($values);
            sort($list, SORT_NATURAL | SORT_FLAG_CASE);

            return $list;
        };

        return [
            'categories' => $pick('category'),
            'locations' => $pick('location'),
            'states' => $pick('state'),
            'countries' => $pick('country'),
            'companies' => $pick('company'),
            'jobtypes' => $pick('jobtype'),
            'experience_levels' => $pick('experience'),
            'education_levels' => $pick('education'),
        ];
    }

    /**
     * @param  list<array<string, mixed>>  $jobs
     * @return list<array<string, mixed>>
     */
    public function applyFilters(array $jobs, array $filters): array
    {
        $search = Str::lower(trim((string) ($filters['search'] ?? '')));
        $feedSlug = trim((string) ($filters['feed'] ?? ''));

        return array_values(array_filter($jobs, function (array $job) use ($filters, $search, $feedSlug): bool {
            if ($feedSlug !== '') {
                if (strcasecmp((string) ($job['syndication_feed_slug'] ?? ''), $feedSlug) !== 0) {
                    return false;
                }
            }

            if ($search !== '') {
                $hay = Str::lower(implode(' ', [
                    $job['title'] ?? '',
                    $job['company'] ?? '',
                    $job['description_text'] ?? '',
                    $job['category'] ?? '',
                    $job['location'] ?? '',
                ]));
                if (! str_contains($hay, $search)) {
                    return false;
                }
            }

            foreach ([
                'category' => 'category',
                'location' => 'location',
                'state' => 'state',
                'country' => 'country',
                'company' => 'company',
                'jobtype' => 'jobtype',
                'experience' => 'experience',
                'education' => 'education',
            ] as $param => $field) {
                $want = trim((string) ($filters[$param] ?? ''));
                if ($want === '') {
                    continue;
                }
                if (strcasecmp((string) ($job[$field] ?? ''), $want) !== 0) {
                    return false;
                }
            }

            return true;
        }));
    }

    /**
     * @param  list<array<string, mixed>>  $jobs
     * @return array<string, list<array<string, mixed>>>
     */
    public function groupByCategory(array $jobs): array
    {
        $groups = [];
        foreach ($jobs as $job) {
            $cat = (string) ($job['category'] ?? 'Uncategorized');
            $groups[$cat][] = $job;
        }
        ksort($groups, SORT_NATURAL | SORT_FLAG_CASE);

        return $groups;
    }

    private function companyName(SimpleXMLElement $node): string
    {
        if (isset($node->company->name)) {
            $name = $this->text($node->company->name);
            if ($name !== '') {
                return $name;
            }
        }

        $raw = $this->text($node->company ?? null);
        $raw = preg_replace('#https?://\S+#i', ' ', $raw) ?? $raw;
        $raw = preg_replace('/\s+/u', ' ', $raw) ?? $raw;

        return trim($raw);
    }

    private function text(mixed $node): string
    {
        if ($node === null) {
            return '';
        }

        return trim(html_entity_decode(strip_tags((string) $node), ENT_QUOTES | ENT_HTML5, 'UTF-8'));
    }

    /** Cut HTML to a length without leaving a half-written tag at the end. */
    private function limitHtml(string $html, int $limit): string
    {
        if (mb_strlen($html) <= $limit) {
            return $html;
        }

        $cut = mb_substr($html, 0, $limit);

        return rtrim(preg_replace('/<[^>]*$/', '', $cut) ?? $cut);
    }

    private function plainText(string $html): string
    {
        $cleaned = preg_replace('/<style\b[^>]*>.*?<\/style>/is', ' ', $html) ?? $html;
        $cleaned = preg_replace('/<script\b[^>]*>.*?<\/script>/is', ' ', $cleaned) ?? $cleaned;
        $cleaned = preg_replace('/<!--.*?-->/s', ' ', $cleaned) ?? $cleaned;
        // Keep paragraph / list structure so the plain-text fallback stays readable.
        $cleaned = preg_replace('/<\s*br\s*\/?>/i', "\n", $cleaned) ?? $cleaned;
        $cleaned = preg_replace('/<\/\s*(?:p|div|h[1-6]|ul|ol|tr)\s*>/i', "\n\n", $cleaned) ?? $cleaned;
        $cleaned = preg_replace('/<\s*li\b[^>]*>/i', "\n- ", $cleaned) ?? $cleaned;
        $cleaned = preg_replace('/<\/\s*li\s*>/i', "\n", $cleaned) ?? $cleaned;
        $text = html_entity_decode(strip_tags($cleaned), ENT_QUOTES | ENT_HTML5, 'UTF-8');
        $text = preg_replace('/\{[^{}]{0,500}\}/u', ' ', $text) ?? $text;
        $text = preg_replace('/[ \t\x{00A0}]+/u', ' ', $text) ?? $text;
        $text = preg_replace('/ ?\n ?/u', "\n", $text) ?? $text;
        $text = preg_replace('/\n{3,}/u', "\n\n", $text) ?? $text;

        return trim($text);
    }

    private function locationLabel(string $location, string $state, string $country): string
    {
        $parts = array_values(array_filter([$location, $state, $country]));

        return implode(', ', $parts);
    }
}
