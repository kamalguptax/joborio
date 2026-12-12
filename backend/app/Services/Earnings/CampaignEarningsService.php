<?php

namespace App\Services\Earnings;

use App\Models\AttributionEvent;
use App\Models\Creator;
use App\Models\EarningLedger;
use App\Models\Program;
use App\Services\Notifications\UserNotificationService;
use App\Services\Platform\PlatformSettingsService;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;

class CampaignEarningsService
{
    public function __construct(
        private PlatformSettingsService $settings,
        private EarningLedgerService $ledger,
        private UserNotificationService $notifications,
    ) {}

    /**
     * @return array{campaigns: list<array<string, mixed>>, organic: array<string, mixed>, totals: array<string, mixed>, currency: string, currency_symbol: string}
     */
    public function adminOverview(): array
    {
        $money = $this->settings->moneyMeta();
        $byProgram = $this->aggregateQuery(null);
        $programs = Program::query()
            ->with(['employer.user:id,name', 'employer:id,user_id,company_name'])
            ->get()
            ->keyBy('id');

        $campaigns = [];
        foreach ($programs as $program) {
            $row = $byProgram->get($program->id);
            $campaigns[] = $this->formatCampaignRow($program, $row);
        }

        usort($campaigns, fn ($a, $b) => $b['gross_usd'] <=> $a['gross_usd']);

        $organic = $this->emptyBucket();
        foreach ($byProgram as $programId => $row) {
            if ($programId === null || $programId === '' || (int) $programId === 0) {
                $organic = $this->mergeBucket($organic, $row);
            }
        }

        $totals = $this->emptyBucket();
        foreach ($campaigns as $campaign) {
            $totals = $this->mergeBucket($totals, $campaign);
        }
        $totals = $this->mergeBucket($totals, $organic);

        return [
            'campaigns' => $campaigns,
            'organic' => [
                'id' => null,
                'title' => 'Organic / XML jobs',
                'pricing_model' => 'ppc',
                'status' => 'n/a',
                'employer' => null,
                'budget_total_usd' => null,
                'budget_spent_usd' => null,
                ...$organic,
            ],
            'totals' => $totals,
            'currency' => $money['code'],
            'currency_symbol' => $money['symbol'],
        ];
    }

    /**
     * Creators who earned on one campaign (or organic when $programId is null).
     *
     * @return array{campaign: array<string, mixed>, creators: list<array<string, mixed>>, totals: array<string, mixed>}
     */
    public function creatorsForProgram(?int $programId): array
    {
        $query = EarningLedger::query()
            ->leftJoin('attribution_events', 'attribution_events.id', '=', 'earning_ledgers.attribution_event_id')
            ->leftJoin('listings', 'listings.id', '=', 'attribution_events.listing_id')
            ->join('creators', 'creators.id', '=', 'earning_ledgers.creator_id')
            ->leftJoin('users', 'users.id', '=', 'creators.user_id')
            ->selectRaw('earning_ledgers.creator_id')
            ->selectRaw('creators.handle')
            ->selectRaw('users.id as user_id')
            ->selectRaw('users.name as user_name')
            ->selectRaw('users.email as user_email')
            ->selectRaw('users.public_code as public_code')
            ->selectRaw('COUNT(earning_ledgers.id) as earning_count')
            ->selectRaw('COALESCE(SUM(earning_ledgers.gross_usd), 0) as gross_usd')
            ->selectRaw('COALESCE(SUM(earning_ledgers.net_usd), 0) as net_usd')
            ->selectRaw("COALESCE(SUM(CASE WHEN earning_ledgers.state = 'pending' THEN earning_ledgers.net_usd ELSE 0 END), 0) as pending_usd")
            ->selectRaw("COALESCE(SUM(CASE WHEN earning_ledgers.state = 'approved' THEN earning_ledgers.net_usd ELSE 0 END), 0) as approved_usd")
            ->selectRaw("COALESCE(SUM(CASE WHEN earning_ledgers.state = 'payable' THEN earning_ledgers.net_usd ELSE 0 END), 0) as payable_usd")
            ->selectRaw("COALESCE(SUM(CASE WHEN earning_ledgers.state = 'paid' THEN earning_ledgers.net_usd ELSE 0 END), 0) as paid_usd")
            ->groupBy(
                'earning_ledgers.creator_id',
                'creators.handle',
                'users.id',
                'users.name',
                'users.email',
                'users.public_code',
            )
            ->orderByDesc(DB::raw('COALESCE(SUM(earning_ledgers.net_usd), 0)'));

        if ($programId === null) {
            $query->where(function ($q) {
                $q->whereNull('listings.program_id')->orWhere('listings.program_id', 0);
            });
        } else {
            $query->where('listings.program_id', $programId);
        }

        $creators = $query->get()->map(function ($row) {
            return [
                'creator_id' => (int) $row->creator_id,
                'handle' => $row->handle,
                'public_code' => $row->public_code,
                'user' => [
                    'id' => $row->user_id ? (int) $row->user_id : null,
                    'name' => $row->user_name,
                    'email' => $row->user_email,
                ],
                'earning_count' => (int) $row->earning_count,
                'gross_usd' => round((float) $row->gross_usd, 4),
                'net_usd' => round((float) $row->net_usd, 4),
                'pending_usd' => round((float) $row->pending_usd, 4),
                'approved_usd' => round((float) $row->approved_usd, 4),
                'payable_usd' => round((float) $row->payable_usd, 4),
                'paid_usd' => round((float) $row->paid_usd, 4),
                // Admin can push on-hold + approved into wallet for this campaign.
                'ready_to_push_usd' => round(
                    (float) $row->pending_usd + (float) $row->approved_usd,
                    4,
                ),
            ];
        })->values()->all();

        $totals = [
            'creators' => count($creators),
            'earning_count' => array_sum(array_column($creators, 'earning_count')),
            'gross_usd' => round(array_sum(array_column($creators, 'gross_usd')), 4),
            'net_usd' => round(array_sum(array_column($creators, 'net_usd')), 4),
            'pending_usd' => round(array_sum(array_column($creators, 'pending_usd')), 4),
            'approved_usd' => round(array_sum(array_column($creators, 'approved_usd')), 4),
            'payable_usd' => round(array_sum(array_column($creators, 'payable_usd')), 4),
            'paid_usd' => round(array_sum(array_column($creators, 'paid_usd')), 4),
            'ready_to_push_usd' => round(array_sum(array_column($creators, 'ready_to_push_usd')), 4),
        ];

        return [
            'campaign' => $this->campaignMeta($programId),
            'creators' => $creators,
            'totals' => $totals,
        ];
    }

    /**
     * Push approved campaign earnings into creator wallets (payable) for one or many creators.
     *
     * @param  list<int>|null  $creatorIds  null/empty = every creator with approved balance on this campaign
     * @return array{campaign: array<string, mixed>, pushed: list<array<string, mixed>>, total_pushed_usd: float, skipped: int}
     */
    public function pushCampaignToWallets(?int $programId, ?array $creatorIds = null): array
    {
        $detail = $this->creatorsForProgram($programId);
        $targets = collect($detail['creators'])
            ->filter(fn (array $row) => (float) $row['ready_to_push_usd'] > 0.00005);

        if ($creatorIds !== null && count($creatorIds) > 0) {
            $want = array_map('intval', $creatorIds);
            $targets = $targets->filter(fn (array $row) => in_array((int) $row['creator_id'], $want, true));
        }

        $pushed = [];
        $skipped = 0;

        foreach ($targets as $row) {
            $creator = Creator::query()->with('user')->find((int) $row['creator_id']);
            if (! $creator) {
                $skipped++;
                continue;
            }

            $amount = DB::transaction(function () use ($creator, $programId) {
                return $this->ledger->markPayableForCreatorCampaign($creator, $programId);
            });

            if ($amount <= 0) {
                $skipped++;
                continue;
            }

            if ($creator->user) {
                $label = $detail['campaign']['title'] ?? 'campaign';
                $this->notifications->notify(
                    $creator->user,
                    'wallet_credited',
                    'Earnings added to wallet',
                    '$'.number_format($amount, 2).' from '.$label.' is now available to withdraw.',
                    [
                        'program_id' => $programId,
                        'amount_usd' => $amount,
                    ],
                );
            }

            $pushed[] = [
                'creator_id' => $creator->id,
                'handle' => $creator->handle,
                'amount_usd' => $amount,
            ];
        }

        return [
            'campaign' => $detail['campaign'],
            'pushed' => $pushed,
            'total_pushed_usd' => round(array_sum(array_column($pushed, 'amount_usd')), 4),
            'skipped' => $skipped,
        ];
    }

    /**
     * @return array<string, mixed>
     */
    private function campaignMeta(?int $programId): array
    {
        if ($programId === null) {
            return [
                'id' => null,
                'title' => 'Organic / XML jobs',
                'pricing_model' => 'ppc',
                'status' => 'n/a',
                'employer' => null,
            ];
        }

        $program = Program::query()
            ->with(['employer.user:id,name', 'employer:id,user_id,company_name'])
            ->find($programId);

        if (! $program) {
            return [
                'id' => $programId,
                'title' => "Campaign #{$programId}",
                'pricing_model' => null,
                'status' => 'missing',
                'employer' => null,
            ];
        }

        return [
            'id' => $program->id,
            'title' => $program->title,
            'pricing_model' => $program->pricing_model,
            'status' => $program->status,
            'employer' => $program->employer?->company_name
                ?? $program->employer?->user?->name
                ?? null,
        ];
    }

    /**
     * @return list<array<string, mixed>>
     */
    public function forCreator(int $creatorId, ?\Illuminate\Support\Carbon $start = null, ?\Illuminate\Support\Carbon $end = null): array
    {
        $byProgram = $this->aggregateQuery($creatorId, $start, $end);
        $clicksByProgram = $this->clickStatsByProgram($creatorId, $start, $end);
        $urlsByProgram = $this->urlsByProgram($creatorId, $start, $end);

        $earningsByKey = $byProgram->keyBy(fn ($row, $id) => $this->programKey($id));
        $clicksByKey = $clicksByProgram->keyBy(fn ($row, $id) => $this->programKey($id));

        $programKeys = collect($earningsByKey->keys())
            ->merge($clicksByKey->keys())
            ->merge($urlsByProgram->keys())
            ->unique()
            ->values();

        $programIds = $programKeys
            ->filter(fn ($key) => $key !== 'organic')
            ->map(fn ($key) => (int) $key)
            ->all();
        $programs = Program::query()->whereIn('id', $programIds)->get()->keyBy('id');

        $rows = [];
        foreach ($programKeys as $key) {
            $bucket = $earningsByKey->get($key);
            $clickRow = $clicksByKey->get($key);
            $urls = $urlsByProgram->get($key, collect())->values()->all();
            $clicksTotal = (int) ($clickRow?->clicks_total ?? 0);
            $clicksCounted = (int) ($clickRow?->clicks_counted ?? 0);

            if ($key === 'organic') {
                $rows[] = [
                    'id' => null,
                    'key' => 'organic',
                    'title' => 'Organic / XML jobs',
                    'pricing_model' => 'ppc',
                    'status' => 'n/a',
                    ...$this->normalizeBucket($bucket),
                    'clicks_total' => $clicksTotal,
                    'clicks_counted' => $clicksCounted,
                    'urls' => $urls,
                ];
                continue;
            }

            $programId = (int) $key;
            $program = $programs->get($programId);
            $rows[] = [
                'id' => $programId,
                'key' => (string) $programId,
                'title' => $program?->title ?? "Campaign #{$programId}",
                'pricing_model' => $program?->pricing_model ?? 'ppc',
                'status' => $program?->status ?? 'unknown',
                ...$this->normalizeBucket($bucket),
                'clicks_total' => $clicksTotal,
                'clicks_counted' => $clicksCounted,
                'urls' => $urls,
            ];
        }

        usort($rows, function ($a, $b) {
            $net = $b['net_usd'] <=> $a['net_usd'];
            if ($net !== 0) {
                return $net;
            }

            return $b['clicks_total'] <=> $a['clicks_total'];
        });

        return $rows;
    }

    /**
     * @return Collection<int|string|null, object>
     */
    private function clickStatsByProgram(int $creatorId, ?\Illuminate\Support\Carbon $start = null, ?\Illuminate\Support\Carbon $end = null): Collection
    {
        $query = AttributionEvent::query()
            ->where('attribution_events.creator_id', $creatorId)
            ->where('attribution_events.event_type', 'click')
            ->leftJoin('listings', 'listings.id', '=', 'attribution_events.listing_id')
            ->selectRaw('listings.program_id as program_id')
            ->selectRaw('COUNT(attribution_events.id) as clicks_total')
            ->selectRaw('SUM(CASE WHEN attribution_events.is_counted = 1 THEN 1 ELSE 0 END) as clicks_counted')
            ->groupBy('listings.program_id');

        if ($start) {
            $query->where('attribution_events.created_at', '>=', $start);
        }
        if ($end) {
            $query->where('attribution_events.created_at', '<', $end);
        }

        return $query->get()->keyBy(fn ($row) => $row->program_id);
    }

    /**
     * Destination URLs / jobs grouped by campaign for a creator.
     *
     * @return Collection<string, Collection<int, array<string, mixed>>>
     */
    private function urlsByProgram(int $creatorId, ?\Illuminate\Support\Carbon $start = null, ?\Illuminate\Support\Carbon $end = null): Collection
    {
        $query = AttributionEvent::query()
            ->where('attribution_events.creator_id', $creatorId)
            ->whereIn('attribution_events.event_type', ['click', 'job_view', 'job_apply'])
            ->leftJoin('listings', 'listings.id', '=', 'attribution_events.listing_id')
            ->leftJoin('earning_ledgers', 'earning_ledgers.attribution_event_id', '=', 'attribution_events.id')
            ->selectRaw('listings.program_id as program_id')
            ->selectRaw('COALESCE(listings.id, 0) as listing_id')
            // MAX(...) satisfies MySQL ONLY_FULL_GROUP_BY (bare listings.title in COALESCE is rejected).
            ->selectRaw('MAX(COALESCE(NULLIF(listings.title, ""), JSON_UNQUOTE(JSON_EXTRACT(attribution_events.meta, "$.title")), "Job")) as title')
            ->selectRaw('MAX(COALESCE(NULLIF(listings.destination_url, ""), JSON_UNQUOTE(JSON_EXTRACT(attribution_events.meta, "$.url")), JSON_UNQUOTE(JSON_EXTRACT(attribution_events.meta, "$.destination_url")), "")) as url')
            ->selectRaw('COUNT(attribution_events.id) as clicks')
            ->selectRaw('SUM(CASE WHEN attribution_events.is_counted = 1 THEN 1 ELSE 0 END) as counted_clicks')
            ->selectRaw('COALESCE(SUM(earning_ledgers.net_usd), 0) as net_usd')
            ->groupByRaw('listings.program_id, COALESCE(listings.id, 0), COALESCE(NULLIF(listings.title, ""), JSON_UNQUOTE(JSON_EXTRACT(attribution_events.meta, "$.title")), "Job"), COALESCE(NULLIF(listings.destination_url, ""), JSON_UNQUOTE(JSON_EXTRACT(attribution_events.meta, "$.url")), JSON_UNQUOTE(JSON_EXTRACT(attribution_events.meta, "$.destination_url")), "")')
            ->orderByDesc('clicks')
            ->limit(300);

        if ($start) {
            $query->where('attribution_events.created_at', '>=', $start);
        }
        if ($end) {
            $query->where('attribution_events.created_at', '<', $end);
        }

        return $query->get()
            ->map(function ($row) {
                return [
                    'program_key' => $this->programKey($row->program_id),
                    'listing_id' => ((int) $row->listing_id) > 0 ? (int) $row->listing_id : null,
                    'title' => (string) ($row->title ?: 'Job'),
                    'url' => (string) ($row->url ?? ''),
                    'clicks' => (int) $row->clicks,
                    'counted_clicks' => (int) $row->counted_clicks,
                    'net_usd' => round((float) $row->net_usd, 4),
                ];
            })
            ->groupBy('program_key');
    }

    private function programKey(mixed $programId): string
    {
        if ($programId === null || $programId === '' || (int) $programId === 0) {
            return 'organic';
        }

        return (string) (int) $programId;
    }

    /**
     * @return Collection<int|string|null, object>
     */
    private function aggregateQuery(?int $creatorId, ?\Illuminate\Support\Carbon $start = null, ?\Illuminate\Support\Carbon $end = null): Collection
    {
        $query = EarningLedger::query()
            ->leftJoin('attribution_events', 'attribution_events.id', '=', 'earning_ledgers.attribution_event_id')
            ->leftJoin('listings', 'listings.id', '=', 'attribution_events.listing_id')
            ->selectRaw('listings.program_id as program_id')
            ->selectRaw('COUNT(earning_ledgers.id) as earning_count')
            ->selectRaw('COALESCE(SUM(earning_ledgers.gross_usd), 0) as gross_usd')
            ->selectRaw('COALESCE(SUM(earning_ledgers.platform_fee_usd), 0) as platform_fee_usd')
            ->selectRaw('COALESCE(SUM(earning_ledgers.net_usd), 0) as net_usd')
            ->selectRaw("COALESCE(SUM(CASE WHEN earning_ledgers.state = 'pending' THEN earning_ledgers.net_usd ELSE 0 END), 0) as pending_usd")
            ->selectRaw("COALESCE(SUM(CASE WHEN earning_ledgers.state = 'approved' THEN earning_ledgers.net_usd ELSE 0 END), 0) as approved_usd")
            ->selectRaw("COALESCE(SUM(CASE WHEN earning_ledgers.state = 'payable' THEN earning_ledgers.net_usd ELSE 0 END), 0) as payable_usd")
            ->selectRaw("COALESCE(SUM(CASE WHEN earning_ledgers.state = 'paid' THEN earning_ledgers.net_usd ELSE 0 END), 0) as paid_usd")
            ->selectRaw("COALESCE(SUM(CASE WHEN earning_ledgers.earning_type = 'ppc' THEN earning_ledgers.net_usd ELSE 0 END), 0) as ppc_usd")
            ->selectRaw("COALESCE(SUM(CASE WHEN earning_ledgers.earning_type = 'ppr' THEN earning_ledgers.net_usd ELSE 0 END), 0) as ppr_usd")
            ->selectRaw("COALESCE(SUM(CASE WHEN earning_ledgers.earning_type = 'ppa' THEN earning_ledgers.net_usd ELSE 0 END), 0) as ppa_usd")
            ->groupBy('listings.program_id');

        if ($creatorId !== null) {
            $query->where('earning_ledgers.creator_id', $creatorId);
        }
        if ($start) {
            $query->where('earning_ledgers.created_at', '>=', $start);
        }
        if ($end) {
            $query->where('earning_ledgers.created_at', '<', $end);
        }

        return $query->get()->keyBy(fn ($row) => $row->program_id);
    }

    /**
     * @param  object|array<string, mixed>|null  $row
     * @return array<string, mixed>
     */
    private function formatCampaignRow(Program $program, $row): array
    {
        $bucket = $this->normalizeBucket($row);

        return [
            'id' => $program->id,
            'title' => $program->title,
            'pricing_model' => $program->pricing_model,
            'status' => $program->status,
            'trial_without_ip' => $program->isTrialWithoutIp(),
            'employer' => $program->employer?->company_name
                ?? $program->employer?->user?->name
                ?? null,
            'budget_total_usd' => (float) $program->budget_total_usd,
            'budget_spent_usd' => (float) $program->budget_spent_usd,
            ...$bucket,
        ];
    }

    /**
     * @param  object|array<string, mixed>|null  $row
     * @return array<string, float|int>
     */
    private function normalizeBucket($row): array
    {
        $get = function (string $key) use ($row): float {
            if (is_array($row)) {
                return (float) ($row[$key] ?? 0);
            }
            if (is_object($row)) {
                return (float) ($row->{$key} ?? 0);
            }

            return 0.0;
        };

        return [
            'earning_count' => (int) $get('earning_count'),
            'gross_usd' => round($get('gross_usd'), 4),
            'platform_fee_usd' => round($get('platform_fee_usd'), 4),
            'net_usd' => round($get('net_usd'), 4),
            'pending_usd' => round($get('pending_usd'), 4),
            'approved_usd' => round($get('approved_usd'), 4),
            'payable_usd' => round($get('payable_usd'), 4),
            'paid_usd' => round($get('paid_usd'), 4),
            'ppc_usd' => round($get('ppc_usd'), 4),
            'ppr_usd' => round($get('ppr_usd'), 4),
            'ppa_usd' => round($get('ppa_usd'), 4),
        ];
    }

    /**
     * @return array<string, float|int>
     */
    private function emptyBucket(): array
    {
        return $this->normalizeBucket(null);
    }

    /**
     * @param  array<string, float|int>  $a
     * @param  array<string, mixed>  $b
     * @return array<string, float|int>
     */
    private function mergeBucket(array $a, $b): array
    {
        $n = $this->normalizeBucket($b);

        return [
            'earning_count' => (int) $a['earning_count'] + (int) $n['earning_count'],
            'gross_usd' => round((float) $a['gross_usd'] + (float) $n['gross_usd'], 4),
            'platform_fee_usd' => round((float) $a['platform_fee_usd'] + (float) $n['platform_fee_usd'], 4),
            'net_usd' => round((float) $a['net_usd'] + (float) $n['net_usd'], 4),
            'pending_usd' => round((float) $a['pending_usd'] + (float) $n['pending_usd'], 4),
            'approved_usd' => round((float) $a['approved_usd'] + (float) $n['approved_usd'], 4),
            'payable_usd' => round((float) $a['payable_usd'] + (float) $n['payable_usd'], 4),
            'paid_usd' => round((float) $a['paid_usd'] + (float) $n['paid_usd'], 4),
            'ppc_usd' => round((float) $a['ppc_usd'] + (float) $n['ppc_usd'], 4),
            'ppr_usd' => round((float) $a['ppr_usd'] + (float) $n['ppr_usd'], 4),
            'ppa_usd' => round((float) $a['ppa_usd'] + (float) $n['ppa_usd'], 4),
        ];
    }
}
