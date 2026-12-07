<?php

namespace App\Http\Controllers\Api\V1\Public;

use App\Http\Controllers\Controller;
use App\Models\AttributionEvent;
use App\Models\Creator;
use App\Models\EarningLedger;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Facades\Storage;

/**
 * Live data for the public home page:
 *  - `top_creator`     : the #1 earning creator of the last 7 days (all-time if the week is empty)
 *  - `recent_earnings` : creators who earned most recently (powers the "Recent Earnings" ticker)
 *
 * Only approved, onboarded creators with a public handle are ever returned.
 * Referral bonuses are not counted (same rule as the leaderboard).
 */
class HomeHighlightsController extends Controller
{
    use ApiResponse;

    private const EARNING_STATES = ['pending', 'approved', 'payable', 'paid'];

    private const EXCLUDED_TYPES = ['ref_bonus', 'ref_override'];

    private const CACHE_KEY = 'public.home_highlights.v1';

    private const CACHE_SECONDS = 60;

    public function index(): JsonResponse
    {
        $payload = Cache::remember(self::CACHE_KEY, self::CACHE_SECONDS, fn () => [
            'top_creator' => $this->topCreator(),
            'recent_earnings' => $this->recentEarnings(),
        ]);

        return $this->success($payload);
    }

    /**
     * @return array<string, mixed>|null
     */
    private function topCreator(): ?array
    {
        $weekStart = now()->subDays(7);

        $period = 'week';
        $winner = $this->earningsQuery()
            ->where('created_at', '>=', $weekStart)
            ->selectRaw('creator_id, SUM(net_usd) as total')
            ->groupBy('creator_id')
            ->havingRaw('SUM(net_usd) > 0')
            ->orderByDesc('total')
            ->first();

        if (! $winner) {
            $period = 'all_time';
            $winner = $this->earningsQuery()
                ->selectRaw('creator_id, SUM(net_usd) as total')
                ->groupBy('creator_id')
                ->havingRaw('SUM(net_usd) > 0')
                ->orderByDesc('total')
                ->first();
        }

        if (! $winner) {
            return null;
        }

        $creator = Creator::query()
            ->with(['user:id,name,public_code,avatar_path', 'niches:id,name'])
            ->find($winner->creator_id);

        if (! $creator) {
            return null;
        }

        $since = $period === 'week' ? $weekStart : null;
        $earnings = round((float) $winner->total, 2);

        $changePercent = null;
        if ($period === 'week') {
            $previous = (float) $this->earningsQuery()
                ->where('creator_id', $creator->id)
                ->where('created_at', '>=', now()->subDays(14))
                ->where('created_at', '<', $weekStart)
                ->sum('net_usd');

            if ($previous > 0) {
                $changePercent = (int) round((($earnings - $previous) / $previous) * 100);
            }
        }

        return [
            'rank' => 1,
            'period' => $period,
            'handle' => $creator->handle,
            'name' => $creator->user?->name ?: $creator->handle,
            'photo_url' => $this->photoUrl($creator),
            'niche' => $creator->niches->first()?->name,
            'earnings_usd' => $earnings,
            'change_percent' => $changePercent,
            'views' => $this->viewCount($creator->id, $since),
            'clicks' => $this->clickCount($creator->id, $since),
            'campaigns' => $this->campaignCount($creator),
        ];
    }

    /**
     * @return list<array<string, mixed>>
     */
    private function recentEarnings(): array
    {
        $build = function ($since) {
            $query = $this->earningsQuery()
                ->selectRaw('creator_id, SUM(net_usd) as total, MAX(created_at) as last_at')
                ->groupBy('creator_id')
                ->havingRaw('SUM(net_usd) > 0')
                ->orderByDesc('last_at')
                ->limit(12);

            if ($since !== null) {
                $query->where('created_at', '>=', $since);
            }

            return $query->get();
        };

        $rows = $build(now()->subDays(30));
        if ($rows->isEmpty()) {
            $rows = $build(null);
        }

        if ($rows->isEmpty()) {
            return [];
        }

        $creators = Creator::query()
            ->with('user:id,name,public_code,avatar_path')
            ->whereIn('id', $rows->pluck('creator_id'))
            ->get()
            ->keyBy('id');

        return $rows->map(function ($row) use ($creators) {
            $creator = $creators->get($row->creator_id);
            if (! $creator) {
                return null;
            }

            return [
                'handle' => $creator->handle,
                'name' => $creator->user?->name ?: $creator->handle,
                'photo_url' => $this->photoUrl($creator),
                'earned_usd' => round((float) $row->total, 2),
                'last_earned_at' => $row->last_at
                    ? \Illuminate\Support\Carbon::parse($row->last_at)->toIso8601String()
                    : null,
            ];
        })->filter()->values()->all();
    }

    /**
     * Earning rows that count for public display, limited to approved public creators.
     */
    private function earningsQuery()
    {
        $eligible = Creator::query()
            ->select('id')
            ->whereNotNull('onboarding_completed_at')
            ->whereNotNull('handle');

        if (Schema::hasColumn('creators', 'approval_status')) {
            $eligible->where('approval_status', 'approved');
        }

        return EarningLedger::query()
            ->whereIn('state', self::EARNING_STATES)
            ->whereNotIn('earning_type', self::EXCLUDED_TYPES)
            ->whereIn('creator_id', $eligible);
    }

    private function viewCount(int $creatorId, $since): int
    {
        $query = AttributionEvent::query()
            ->where('creator_id', $creatorId)
            ->whereIn('event_type', ['page_view', 'pageview', 'job_view']);

        if ($since !== null) {
            $query->where('created_at', '>=', $since);
        }

        return (int) $query->count();
    }

    private function clickCount(int $creatorId, $since): int
    {
        $query = AttributionEvent::query()
            ->where('creator_id', $creatorId)
            ->verifiedClicks();

        if ($since !== null) {
            $query->where('created_at', '>=', $since);
        }

        return (int) $query->count();
    }

    /** Campaigns (programs) the creator is currently active in. */
    private function campaignCount(Creator $creator): int
    {
        return (int) $creator->programs()->wherePivot('status', 'active')->count();
    }

    private function photoUrl(Creator $creator): ?string
    {
        $account = $creator->user?->avatar_url;
        if (filled($account)) {
            return $account;
        }

        $path = trim((string) $creator->profile_photo_path);
        if ($path === '') {
            return null;
        }

        return preg_match('#^(https?:)?//#i', $path) === 1
            ? $path
            : Storage::disk('public')->url($path);
    }
}
