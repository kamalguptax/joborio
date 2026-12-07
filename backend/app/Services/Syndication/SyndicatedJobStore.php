<?php

namespace App\Services\Syndication;

use Illuminate\Support\Facades\DB;
use Throwable;

/**
 * Keeps our own copy of XML feed jobs for a limited time (default 15 days).
 *
 * - store(): called after every successful feed download / manual import.
 * - active(): jobs still inside the retention window and not past their expiry date.
 * - purge(): deletes anything older than the window or already expired.
 */
class SyndicatedJobStore
{
    public function retentionDays(): int
    {
        return max(1, (int) config('upclift.syndication_job_retention_days', 15));
    }

    /**
     * @param  list<array<string, mixed>>  $jobs
     */
    public function store(int $feedId, array $jobs): int
    {
        if ($jobs === []) {
            return 0;
        }

        $now = now();
        $saved = 0;

        foreach (array_chunk($jobs, 200) as $chunk) {
            $rows = [];
            foreach ($chunk as $job) {
                $ref = trim((string) ($job['reference_id'] ?? ''));
                if ($ref === '') {
                    continue;
                }
                $json = json_encode($job, JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE);
                if ($json === false) {
                    continue;
                }
                $rows[] = [
                    'syndication_feed_id' => $feedId,
                    'reference_id' => mb_substr($ref, 0, 191),
                    'payload' => $json,
                    'expires_at' => $this->parseDate($job['expirydate'] ?? null),
                    'first_seen_at' => $now,
                    'last_seen_at' => $now,
                    'created_at' => $now,
                    'updated_at' => $now,
                ];
            }

            if ($rows === []) {
                continue;
            }

            // first_seen_at / created_at are only written on insert.
            DB::table('syndicated_jobs')->upsert(
                $rows,
                ['reference_id'],
                ['syndication_feed_id', 'payload', 'expires_at', 'last_seen_at', 'updated_at'],
            );
            $saved += count($rows);
        }

        return $saved;
    }

    /**
     * Saved jobs that are still fresh (seen within the retention window, not expired).
     *
     * @return list<array<string, mixed>>
     */
    public function active(?int $feedId = null): array
    {
        $cutoff = now()->subDays($this->retentionDays());

        $query = DB::table('syndicated_jobs')
            ->where('last_seen_at', '>=', $cutoff)
            ->where(function ($q) {
                $q->whereNull('expires_at')->orWhere('expires_at', '>', now());
            })
            ->orderByDesc('last_seen_at')
            ->orderByDesc('id');

        if ($feedId !== null) {
            $query->where('syndication_feed_id', $feedId);
        }

        $jobs = [];
        foreach ($query->select('payload')->cursor() as $row) {
            $job = json_decode((string) $row->payload, true);
            if (is_array($job)) {
                $jobs[] = $job;
            }
        }

        return $jobs;
    }

    /** @return int number of rows deleted */
    public function purge(): int
    {
        return DB::table('syndicated_jobs')
            ->where('last_seen_at', '<', now()->subDays($this->retentionDays()))
            ->orWhere(function ($q) {
                $q->whereNotNull('expires_at')->where('expires_at', '<=', now());
            })
            ->delete();
    }

    private function parseDate(mixed $value): ?string
    {
        $raw = trim((string) ($value ?? ''));
        if ($raw === '') {
            return null;
        }
        try {
            return \Illuminate\Support\Carbon::parse($raw)->toDateTimeString();
        } catch (Throwable) {
            return null;
        }
    }
}
