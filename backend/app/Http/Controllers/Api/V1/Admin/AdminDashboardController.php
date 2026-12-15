<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Controller;
use App\Models\AttributionEvent;
use App\Models\ContactSubmission;
use App\Models\Creator;
use App\Models\Employer;
use App\Models\EarningLedger;
use App\Models\FraudReview;
use App\Models\Listing;
use App\Models\PpaApplication;
use App\Models\PprRegistration;
use App\Models\Program;
use App\Models\Publisher;
use App\Models\PublisherCommunity;
use App\Models\SyndicationFeed;
use App\Models\User;
use App\Models\WithdrawalRequest;
use App\Support\ApiResponse;
use Carbon\Carbon;
use Carbon\CarbonInterface;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

class AdminDashboardController extends Controller
{
    use ApiResponse;

    /** Suspicious / unpaid traffic statuses (spam for ops overview). */
    private const SPAM_STATUSES = [
        'dedup',
        'self_click',
        'datacenter_ip',
        'velocity_spike',
        'ppr_velocity',
        'dedup_abuse',
        'program_ineligible',
    ];

    /**
     * Dynamic admin header bell: live counts + individual recent request feed.
     */
    public function alerts(): JsonResponse
    {
        $creatorsPending = 0;
        if (Schema::hasColumn('creators', 'approval_status')) {
            $creatorsPending = Creator::query()
                ->where('approval_status', 'pending')
                ->whereNotNull('onboarding_completed_at')
                ->count();
        }

        $contactNew = 0;
        if (Schema::hasTable('contact_submissions')) {
            $contactNew = ContactSubmission::query()
                ->where('status', 'new')
                ->count();
        }

        $publisherPendingStatuses = [
            Publisher::STATUS_SUBMITTED,
            Publisher::STATUS_EMAIL_VERIFIED,
            Publisher::STATUS_SOCIAL_REVIEWED,
            Publisher::STATUS_COMMERCIAL_APPROVED,
        ];

        $counts = [
            'withdrawals' => $this->safeCount(fn () => WithdrawalRequest::where('status', 'pending')->count()),
            'creators' => $creatorsPending,
            'publishers' => Publisher::whereIn('status', $publisherPendingStatuses)->whereNotNull('onboarding_completed_at')->count(),
            'brands' => Employer::query()
                ->whereHas('user', fn ($q) => $q->where('is_active', false))
                ->count(),
            'campaigns' => Program::whereIn('status', ['pending_review', 'review'])->count(),
            'fraud' => FraudReview::where('status', 'open')->count(),
            'contact' => $contactNew,
        ];

        $items = array_values(array_filter([
            $this->alertItem('withdrawals', 'Payment / payout requests', $counts['withdrawals'], '/admin/withdrawals', 'pending withdrawal requests waiting for approval'),
            $this->alertItem('creators', 'Creator signup approvals', $counts['creators'], '/admin/users/?approval=pending', 'creators waiting for approval'),
            $this->alertItem('publishers', 'Publisher signup requests', $counts['publishers'], '/admin/publishers/?status=under_review', 'publishers waiting for approval'),
            $this->alertItem('brands', 'Brand signup / inactive accounts', $counts['brands'], '/admin/brands', 'brand accounts waiting to be activated'),
            $this->alertItem('campaigns', 'Campaigns under review', $counts['campaigns'], '/admin/campaigns', 'campaigns waiting for review'),
            $this->alertItem('fraud', 'Open fraud alerts', $counts['fraud'], '/admin/fraud', 'fraud cases still open'),
            $this->alertItem('contact', 'New contact messages', $counts['contact'], '/admin/dashboard', 'contact form messages marked new'),
        ]));

        $feed = $this->alertFeed($publisherPendingStatuses);

        return $this->success([
            'items' => $items,
            'feed' => $feed,
            'total' => array_sum(array_values($counts)),
            'generated_at' => now()->toIso8601String(),
        ]);
    }

    /**
     * @return array{id: string, title: string, count: int, href: string, body: string}|null
     */
    private function alertItem(string $id, string $title, int $count, string $href, string $bodySuffix): ?array
    {
        if ($count <= 0) {
            return null;
        }

        return [
            'id' => $id,
            'title' => $title,
            'count' => $count,
            'href' => $href,
            'body' => $count.' '.$bodySuffix,
        ];
    }

    /**
     * Individual recent requests for the notification dropdown (newest first).
     *
     * @param  list<string>  $publisherPendingStatuses
     * @return list<array{id: string, type: string, title: string, body: string, href: string, created_at: string|null}>
     */
    private function alertFeed(array $publisherPendingStatuses): array
    {
        $rows = collect();

        foreach (
            WithdrawalRequest::query()
                ->with('user:id,name,email')
                ->where('status', 'pending')
                ->orderByDesc('id')
                ->limit(8)
                ->get() as $w
        ) {
            $who = $w->user?->name ?: ($w->user?->email ?: 'User');
            $amount = number_format((float) $w->amount_usd, 2);
            $rows->push([
                'id' => 'wd-'.$w->id,
                'type' => 'withdrawal',
                'title' => 'Payment request',
                'body' => $who.' requested $'.$amount.($w->role ? ' ('.$w->role.')' : ''),
                'href' => '/admin/withdrawals',
                'created_at' => optional($w->created_at)?->toIso8601String(),
            ]);
        }

        if (Schema::hasColumn('creators', 'approval_status')) {
            foreach (
                Creator::query()
                    ->with('user:id,name,email')
                    ->where('approval_status', 'pending')
                    ->whereNotNull('onboarding_completed_at')
                    ->orderByDesc('id')
                    ->limit(8)
                    ->get() as $c
            ) {
                $who = $c->user?->name ?: ($c->handle ? '@'.$c->handle : 'Creator');
                $rows->push([
                    'id' => 'cr-'.$c->id,
                    'type' => 'creator',
                    'title' => 'Creator signup',
                    'body' => $who.' is waiting for approval',
                    'href' => '/admin/users/?approval=pending',
                    'created_at' => optional($c->created_at ?? $c->user?->created_at)?->toIso8601String(),
                ]);
            }
        }

        foreach (
            Publisher::query()
                ->whereIn('status', $publisherPendingStatuses)
                ->whereNotNull('onboarding_completed_at')
                ->orderByDesc('id')
                ->limit(8)
                ->get() as $p
        ) {
            $who = $p->display_name ?: ($p->username ? '@'.$p->username : 'Publisher');
            $rows->push([
                'id' => 'pub-'.$p->id,
                'type' => 'publisher',
                'title' => 'Publisher signup',
                'body' => $who.' · '.$p->status,
                'href' => '/admin/publishers/?status=under_review',
                'created_at' => optional($p->created_at)?->toIso8601String(),
            ]);
        }

        foreach (
            Employer::query()
                ->with('user:id,name,email,is_active,created_at')
                ->whereHas('user', fn ($q) => $q->where('is_active', false))
                ->orderByDesc('id')
                ->limit(8)
                ->get() as $e
        ) {
            $who = $e->company_name ?: ($e->user?->name ?: 'Brand');
            $rows->push([
                'id' => 'br-'.$e->id,
                'type' => 'brand',
                'title' => 'Brand account pending',
                'body' => $who.' needs activation',
                'href' => '/admin/brands',
                'created_at' => optional($e->created_at ?? $e->user?->created_at)?->toIso8601String(),
            ]);
        }

        foreach (
            Program::query()
                ->with('employer:id,company_name')
                ->whereIn('status', ['pending_review', 'review'])
                ->orderByDesc('id')
                ->limit(8)
                ->get() as $program
        ) {
            $brand = $program->employer?->company_name ?: 'Brand';
            $rows->push([
                'id' => 'camp-'.$program->id,
                'type' => 'campaign',
                'title' => 'Campaign under review',
                'body' => ($program->title ?: 'Campaign').' · '.$brand,
                'href' => '/admin/campaigns',
                'created_at' => optional($program->created_at)?->toIso8601String(),
            ]);
        }

        foreach (
            FraudReview::query()
                ->with('creator:id,handle')
                ->where('status', 'open')
                ->orderByDesc('id')
                ->limit(8)
                ->get() as $f
        ) {
            $who = $f->creator?->handle ? '@'.$f->creator->handle : 'Creator';
            $rows->push([
                'id' => 'fr-'.$f->id,
                'type' => 'fraud',
                'title' => 'Fraud alert',
                'body' => $who.' · '.str_replace('_', ' ', (string) $f->reason),
                'href' => '/admin/fraud',
                'created_at' => optional($f->created_at)?->toIso8601String(),
            ]);
        }

        if (Schema::hasTable('contact_submissions')) {
            foreach (
                ContactSubmission::query()
                    ->where('status', 'new')
                    ->orderByDesc('id')
                    ->limit(8)
                    ->get() as $msg
            ) {
                $rows->push([
                    'id' => 'ct-'.$msg->id,
                    'type' => 'contact',
                    'title' => 'Contact message',
                    'body' => trim(($msg->name ?: 'Visitor').' · '.($msg->subject ?: 'New message')),
                    'href' => '/admin/dashboard',
                    'created_at' => optional($msg->created_at)?->toIso8601String(),
                ]);
            }
        }

        return $rows
            ->sortByDesc(fn (array $row) => $row['created_at'] ?? '')
            ->take(25)
            ->values()
            ->all();
    }

    /** Event types that count as a "click" in the ops KPIs. */
    private const CLICK_TYPES = ['click', 'job_apply', 'job_view', 'page_view', 'job_click'];

    /** How long the assembled overview is reused (seconds). `?fresh=1` bypasses it. */
    private const OVERVIEW_CACHE_SECONDS = 30;

    public function overview(Request $request): JsonResponse
    {
        $filters = $this->resolveOverviewFilters($request);
        $key = 'admin:overview:v4:'.md5(json_encode([
            $filters['range'],
            $filters['date_from'],
            $filters['date_to'],
            $filters['campaign_type'],
        ]));

        if ($request->boolean('fresh')) {
            Cache::forget($key);
        }

        // The dashboard is a read-only summary over big tables; a 30s cache makes repeat
        // visits / several admins instant without making the numbers meaningfully stale.
        $data = Cache::remember(
            $key,
            self::OVERVIEW_CACHE_SECONDS,
            fn () => $this->buildOverview($filters),
        );

        return $this->success($data);
    }

    /**
     * @return array{
     *   range: string,
     *   date_from: string,
     *   date_to: string,
     *   from: CarbonInterface,
     *   to: CarbonInterface,
     *   campaign_type: string,
     *   label: string,
     *   period_days: int
     * }
     */
    private function resolveOverviewFilters(Request $request): array
    {
        $tz = (string) config('app.timezone', 'UTC');
        $now = now($tz);
        $range = strtolower(trim((string) $request->input('range', 'month')));
        if (! in_array($range, ['today', 'yesterday', 'week', 'month', 'custom'], true)) {
            $range = 'month';
        }

        $campaignType = strtolower(trim((string) $request->input('campaign_type', 'all')));
        if (! in_array($campaignType, ['all', 'ppc', 'ppr', 'job', 'other'], true)) {
            $campaignType = 'all';
        }

        if ($range === 'today') {
            $from = $now->copy()->startOfDay();
            $to = $now->copy()->endOfDay();
            $label = 'Today';
        } elseif ($range === 'yesterday') {
            $from = $now->copy()->subDay()->startOfDay();
            $to = $now->copy()->subDay()->endOfDay();
            $label = 'Yesterday';
        } elseif ($range === 'week') {
            $from = $now->copy()->subDays(6)->startOfDay();
            $to = $now->copy()->endOfDay();
            $label = 'Last 7 days';
        } elseif ($range === 'custom') {
            $fromRaw = trim((string) $request->input('date_from', ''));
            $toRaw = trim((string) $request->input('date_to', ''));
            try {
                $from = $fromRaw !== ''
                    ? Carbon::parse($fromRaw, $tz)->startOfDay()
                    : $now->copy()->subDays(29)->startOfDay();
            } catch (\Throwable) {
                $from = $now->copy()->subDays(29)->startOfDay();
            }
            try {
                $to = $toRaw !== ''
                    ? Carbon::parse($toRaw, $tz)->endOfDay()
                    : $now->copy()->endOfDay();
            } catch (\Throwable) {
                $to = $now->copy()->endOfDay();
            }
            if ($from->gt($to)) {
                [$from, $to] = [$to->copy()->startOfDay(), $from->copy()->endOfDay()];
            }
            if ($from->diffInDays($to) > 366) {
                $from = $to->copy()->subDays(365)->startOfDay();
            }
            $label = $from->toDateString().' → '.$to->toDateString();
        } else {
            $range = 'month';
            $from = $now->copy()->subDays(29)->startOfDay();
            $to = $now->copy()->endOfDay();
            $label = 'Last 30 days';
        }

        return [
            'range' => $range,
            'date_from' => $from->toDateString(),
            'date_to' => $to->toDateString(),
            'from' => $from,
            'to' => $to,
            'campaign_type' => $campaignType,
            'label' => $label,
            'period_days' => max(1, (int) $from->diffInDays($to) + 1),
        ];
    }

    /**
     * @param  array{
     *   range: string,
     *   date_from: string,
     *   date_to: string,
     *   from: CarbonInterface,
     *   to: CarbonInterface,
     *   campaign_type: string,
     *   label: string,
     *   period_days: int
     * }  $filters
     * @return array<string, mixed>
     */
    private function buildOverview(array $filters): array
    {
        // NOTE: never call JobrapidoFeedService::loadFeed() here. It can download and parse the
        // remote XML inside this request. The per-feed job counts are already stored on each
        // SyndicationFeed row by the feed sync, so use those.
        $feeds = SyndicationFeed::query()->orderBy('sort_order')->orderBy('name')->get();
        $activeFeeds = $feeds->where('is_active', true);

        $recentClicks = AttributionEvent::query()
            ->with(['creator:id,handle,user_id', 'creator.user:id,name,email', 'listing:id,title,company_name'])
            ->orderByDesc('created_at')
            ->limit(15)
            ->get();

        $recentSignups = PprRegistration::query()
            ->with(['creator:id,handle', 'listing:id,title'])
            ->orderByDesc('created_at')
            ->limit(10)
            ->get();

        $pendingPublisherStatuses = [
            Publisher::STATUS_SUBMITTED,
            Publisher::STATUS_EMAIL_VERIFIED,
            Publisher::STATUS_SOCIAL_REVIEWED,
            Publisher::STATUS_COMMERCIAL_APPROVED,
        ];
        $in = fn (array $v) => implode(',', array_fill(0, count($v), '?'));

        // One query per table instead of one per number.
        $attr = AttributionEvent::query()
            ->selectRaw(
                'COUNT(*) as total,'
                .' COALESCE(SUM(CASE WHEN is_counted = 1 THEN 1 ELSE 0 END), 0) as counted,'
                ." COALESCE(SUM(CASE WHEN event_type = 'click' AND fraud_status = 'dedup' THEN 1 ELSE 0 END), 0) as dup",
            )->first();

        $programs = Program::query()
            ->selectRaw(
                'COUNT(*) as total,'
                ." COALESCE(SUM(CASE WHEN status IN ('pending_review','review') THEN 1 ELSE 0 END), 0) as review",
            )->first();

        $publishers = Publisher::query()
            ->selectRaw(
                'COUNT(*) as total,'
                .' COALESCE(SUM(CASE WHEN status = ? THEN 1 ELSE 0 END), 0) as activated,'
                .' COALESCE(SUM(CASE WHEN status IN ('.$in($pendingPublisherStatuses).') AND onboarding_completed_at IS NOT NULL THEN 1 ELSE 0 END), 0) as pending',
                [Publisher::STATUS_ACTIVATED, ...$pendingPublisherStatuses],
            )->first();

        $listings = Listing::query()
            ->selectRaw(
                'COUNT(*) as total,'
                ." COALESCE(SUM(CASE WHEN status = 'active' THEN 1 ELSE 0 END), 0) as active",
            )->first();

        $communities = PublisherCommunity::query()
            ->selectRaw(
                'COUNT(*) as total,'
                ." COALESCE(SUM(CASE WHEN status = 'active' THEN 1 ELSE 0 END), 0) as active",
            )->first();

        $creators = Schema::hasColumn('creators', 'approval_status')
            ? Creator::query()->selectRaw(
                'COUNT(*) as total,'
                ." COALESCE(SUM(CASE WHEN approval_status = 'pending' AND onboarding_completed_at IS NOT NULL THEN 1 ELSE 0 END), 0) as pending",
            )->first()
            : null;

        $withdrawals = $this->safeRow(fn () => WithdrawalRequest::query()->selectRaw(
            'COUNT(*) as total,'
            ." COALESCE(SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END), 0) as pending",
        )->first());

        // Creator totals must match the Creators list: live accounts holding the creator role.
        $liveCreators = fn () => Creator::query()->whereHas('user', function ($q) {
            $q->whereHas('roles', fn ($r) => $r->where('name', 'creator'));
            if (Schema::hasColumn('users', 'deleted_at')) {
                $q->whereNull('users.deleted_at');
            }
        });

        $counts = [
            'tracked_websites' => $this->safeCount(fn () => \App\Models\TrackedWebsite::count()),
            'brands_pending' => Employer::whereHas('user', fn ($q) => $q->where('is_active', false))->count(),
            'users' => User::count(),
            'creators' => $liveCreators()->count(),
            'creators_pending' => $creators ? $liveCreators()->where('approval_status', 'pending')->whereNotNull('onboarding_completed_at')->count() : 0,
            'employers' => Employer::count(),
            'listings_total' => (int) $listings->total,
            'listings_active' => (int) $listings->active,
            'programs' => (int) $programs->total,
            'programs_review' => (int) $programs->review,
            'attribution_events' => (int) $attr->total,
            'clicks_counted' => (int) $attr->counted,
            'clicks_duplicate' => (int) $attr->dup,
            'ppr_registrations' => PprRegistration::count(),
            'ppa_applications' => PpaApplication::count(),
            'earnings_ledger' => EarningLedger::count(),
            'fraud_open' => FraudReview::where('status', 'open')->count(),
            // Last known size of each active feed (kept up to date by the feed sync).
            'syndication_jobs' => (int) $activeFeeds->sum('last_job_count'),
            'syndication_feeds' => $activeFeeds->count(),
            'syndication_feeds_total' => $feeds->count(),
            'publishers' => (int) $publishers->total,
            'publishers_activated' => (int) $publishers->activated,
            'publishers_pending' => (int) $publishers->pending,
            'communities' => (int) $communities->total,
            'communities_active' => (int) $communities->active,
            'withdrawals_pending' => (int) ($withdrawals?->pending ?? 0),
            'withdrawals_total' => (int) ($withdrawals?->total ?? 0),
        ];

        $brandsWaiting = Employer::query()
            ->whereHas('user', fn ($q) => $q->where('is_active', false))
            ->count();

        return [
            'counts' => $counts,
            'ops' => $this->opsSnapshot($filters, $counts, $brandsWaiting),
            'filters' => [
                'range' => $filters['range'],
                'date_from' => $filters['date_from'],
                'date_to' => $filters['date_to'],
                'campaign_type' => $filters['campaign_type'],
                'label' => $filters['label'],
            ],
            'syndication_source' => [
                'storage' => 'feed_row_counts',
                'feed_count' => $activeFeeds->count(),
                'total_jobs' => $counts['syndication_jobs'],
            ],
            'syndication_feeds' => $feeds->toArray(),
            'recent_clicks' => $recentClicks->toArray(),
            'recent_signups' => $recentSignups->toArray(),
            'click_dedup_minutes' => (int) config('upclift.click_dedup_minutes', 10),
        ];
    }

    /**
     * Control Room-style operations metrics for a date range + optional campaign type.
     *
     * @param  array{
     *   range: string,
     *   date_from: string,
     *   date_to: string,
     *   from: CarbonInterface,
     *   to: CarbonInterface,
     *   campaign_type: string,
     *   label: string,
     *   period_days: int
     * }  $filters
     * @param  array<string, int>  $c  counts already computed by buildOverview()
     * @return array<string, mixed>
     */
    private function opsSnapshot(array $filters, array $c, int $brandsWaiting): array
    {
        $from = $filters['from'];
        $to = $filters['to'];
        $campaignType = $filters['campaign_type'];
        $days = $filters['period_days'];
        $feePct = (float) config('upclift.platform_fee_percent', 30);
        $commission = max(0, min(1, $feePct / 100));

        $typed = implode(',', array_fill(0, count(self::CLICK_TYPES), '?'));
        $eventId = $campaignType === 'all' ? 'attribution_events.id' : 'attribution_events.id';
        $eventType = 'attribution_events.event_type';
        $eventIp = 'attribution_events.ip_address';
        $eventCounted = 'attribution_events.is_counted';

        // All click KPIs in ONE pass over the date range (was up to 6 separate queries).
        $agg = $this->attributionScoped($campaignType)
            ->where('attribution_events.created_at', '>=', $from)
            ->where('attribution_events.created_at', '<=', $to)
            ->selectRaw(
                "COUNT(DISTINCT {$eventId}) as total,"
                ." COALESCE(SUM(CASE WHEN {$eventType} IN ($typed) THEN 1 ELSE 0 END), 0) as typed,"
                ." COUNT(DISTINCT CASE WHEN {$eventType} IN ($typed) THEN {$eventIp} END) as uniq_typed,"
                ." COUNT(DISTINCT {$eventIp}) as uniq_all,"
                ." COALESCE(SUM(CASE WHEN {$eventCounted} = 1 THEN 1 ELSE 0 END), 0) as counted,"
                ." COALESCE(SUM(CASE WHEN {$eventType} IN ($typed) AND attribution_events.fraud_status = 'dedup' THEN 1 ELSE 0 END), 0) as dup_typed",
                [...self::CLICK_TYPES, ...self::CLICK_TYPES, ...self::CLICK_TYPES],
            )->first();

        // Same fallbacks as before: typed clicks, else any tracked event.
        $clicks = (int) $agg->typed > 0 ? (int) $agg->typed : (int) $agg->total;
        $uniqueClicks = match (true) {
            (int) $agg->uniq_typed > 0 => (int) $agg->uniq_typed,
            (int) $agg->uniq_all > 0 => (int) $agg->uniq_all,
            (int) $agg->counted > 0 => (int) $agg->counted,
            default => $clicks,
        };

        // Duplicate clicks = repeat clicks flagged by dedup (counted inside total clicks).
        // Job views / page views never get the 'dedup' flag, so repeats from the same IP
        // (clicks minus unique) are counted as duplicates too — keeps clicks = unique + duplicate.
        $duplicateClicks = max((int) $agg->dup_typed, max(0, $clicks - $uniqueClicks));

        $ledger = $this->ledgerScoped($campaignType, $from, $to);

        $byState = (clone $ledger)
            ->select(
                'e.state',
                DB::raw('COUNT(DISTINCT e.id) as n'),
                DB::raw('COALESCE(SUM(e.gross_usd),0) as gross'),
                DB::raw('COALESCE(SUM(e.platform_fee_usd),0) as fee'),
                DB::raw('COALESCE(SUM(e.net_usd),0) as net'),
            )
            ->groupBy('e.state')
            ->get()
            ->keyBy('state');

        $pending = (int) ($byState->get('pending')?->n ?? 0);
        $approved = (int) (($byState->get('approved')?->n ?? 0)
            + ($byState->get('payable')?->n ?? 0)
            + ($byState->get('paid')?->n ?? 0));
        // Rejected / voided rows are uncommon; treat non-approved non-pending as rejected when present.
        $rejected = (int) (($byState->get('rejected')?->n ?? 0) + ($byState->get('void')?->n ?? 0));

        $rawConversions = $pending + $approved + $rejected;
        if ($rawConversions === 0) {
            $rawConversions = $this->fallbackConversionCount($campaignType, $from, $to);
        }

        $sum = fn (string $col, array $states) => round((float) collect($states)
            ->sum(fn (string $st) => (float) ($byState->get($st)?->{$col} ?? 0)), 2);

        $billable = $sum('gross', ['approved', 'payable', 'paid']);
        $platformFee = $sum('fee', ['approved', 'payable', 'paid']);
        $creatorPool = $sum('net', ['approved', 'payable', 'paid']);
        // Advertiser-side $ still awaiting approve/reject (not billable yet).
        $pendingAmount = $sum('gross', ['pending']);
        $pendingPayouts = $sum('net', ['approved', 'payable']);
        $completedPayouts = $sum('net', ['paid']);

        $quality = $rawConversions > 0
            ? round(($approved / max(1, $rawConversions)) * 100)
            : 0;

        $uniquePct = $clicks > 0 ? round(($uniqueClicks / $clicks) * 100) : 0;
        $costPerApproved = $approved > 0 ? round($billable / $approved, 2) : null;

        $spamTraffic = (int) $this->attributionScoped($campaignType)
            ->where('attribution_events.created_at', '>=', $from)
            ->where('attribution_events.created_at', '<=', $to)
            ->whereIn('attribution_events.fraud_status', self::SPAM_STATUSES)
            ->selectRaw('COUNT(DISTINCT attribution_events.id) as n')
            ->value('n');

        $daysSeries = $this->dailySeries($from, $to, $campaignType);

        // Group by real columns (ONLY_FULL_GROUP_BY), then coalesce labels in PHP.
        $byCategoryQuery = $this->ledgerScoped($campaignType, $from, $to)
            ->whereIn('e.state', ['approved', 'payable', 'paid']);
        if ($campaignType === 'all') {
            $byCategoryQuery
                ->leftJoin('attribution_events as a', 'a.id', '=', 'e.attribution_event_id')
                ->leftJoin('listings as l', 'l.id', '=', 'a.listing_id');
        }

        $byCategory = $byCategoryQuery
            ->select(
                'l.category as listing_category',
                'e.earning_type',
                DB::raw('COALESCE(SUM(e.gross_usd),0) as amount'),
            )
            ->groupBy('l.category', 'e.earning_type')
            ->get()
            ->reduce(function (array $carry, $row) {
                $listing = trim((string) ($row->listing_category ?? ''));
                $label = $listing !== ''
                    ? $listing
                    : (trim((string) ($row->earning_type ?? '')) ?: 'Other');
                $carry[$label] = ($carry[$label] ?? 0) + (float) $row->amount;

                return $carry;
            }, []);
        arsort($byCategory);
        $byCategory = collect($byCategory)
            ->take(6)
            ->map(fn ($amount, $label) => [
                'label' => (string) $label,
                'amount' => round((float) $amount, 2),
            ])
            ->values()
            ->all();

        // Top 10 creators by net earnings in range (includes pending — ops view).
        $topEarners = $this->ledgerScoped($campaignType, $from, $to)
            ->join('creators as c', 'c.id', '=', 'e.creator_id')
            ->leftJoin('users as u', 'u.id', '=', 'c.user_id')
            ->whereNotIn('e.state', ['rejected', 'void'])
            ->select(
                'c.id as creator_id',
                'c.handle',
                'c.user_id',
                'u.name as user_name',
                DB::raw('COALESCE(SUM(e.net_usd),0) as amount'),
                DB::raw('COALESCE(SUM(CASE WHEN e.state = \'pending\' THEN e.net_usd ELSE 0 END),0) as pending_amount'),
                DB::raw('COUNT(DISTINCT e.id) as earning_rows'),
            )
            ->groupBy('c.id', 'c.handle', 'c.user_id', 'u.name')
            ->orderByDesc('amount')
            ->limit(10)
            ->get()
            ->values()
            ->map(function ($row, int $index) {
                return [
                    'rank' => $index + 1,
                    'creator_id' => (int) $row->creator_id,
                    'user_id' => $row->user_id ? (int) $row->user_id : null,
                    'name' => $row->user_name ? (string) $row->user_name : null,
                    'handle' => (string) $row->handle,
                    'amount' => round((float) $row->amount, 2),
                    'pending_amount' => round((float) $row->pending_amount, 2),
                    'earning_rows' => (int) $row->earning_rows,
                ];
            })
            ->all();

        // Reuses counts from buildOverview() — these used to be 8 extra queries.
        $attention = [
            ['label' => 'Brand approvals waiting', 'count' => $brandsWaiting, 'href' => '/admin/brands', 'tone' => 'warn'],
            ['label' => 'Campaigns under review', 'count' => $c['programs_review'], 'href' => '/admin/campaigns', 'tone' => 'warn'],
            ['label' => 'Creators waiting for approval', 'count' => $c['creators_pending'], 'href' => '/admin/users/?approval=pending', 'tone' => 'warn'],
            ['label' => 'Conversions awaiting a decision', 'count' => $pending, 'href' => '/admin/import', 'tone' => 'acc'],
            ['label' => 'Payouts ready to approve', 'count' => $c['withdrawals_pending'], 'href' => '/admin/withdrawals', 'tone' => 'good'],
            ['label' => 'Open fraud alerts', 'count' => $c['fraud_open'], 'href' => '/admin/fraud', 'tone' => 'bad'],
            ['label' => 'Publishers pending activation', 'count' => $c['publishers_pending'], 'href' => '/admin/publishers/?status=under_review', 'tone' => 'warn'],
            ['label' => 'Active XML feeds', 'count' => $c['syndication_feeds'], 'href' => '/admin/distribution', 'tone' => 'acc'],
        ];

        return [
            'period_days' => $days,
            'period_label' => $filters['label'],
            'range' => $filters['range'],
            'date_from' => $filters['date_from'],
            'date_to' => $filters['date_to'],
            'campaign_type' => $campaignType,
            'timezone' => config('app.timezone', 'UTC'),
            'commission_percent' => round($commission * 100),
            'creator_percent' => round((1 - $commission) * 100),
            'kpis' => [
                'clicks' => $clicks,
                'unique_clicks' => $uniqueClicks,
                'duplicate_clicks' => $duplicateClicks,
                'unique_pct' => $uniquePct,
                'raw_conversions' => $rawConversions,
                'approved' => $approved,
                'pending' => $pending,
                'pending_amount' => $pendingAmount,
                'rejected' => $rejected,
                'spam_traffic' => $spamTraffic,
                'quality_pct' => $quality,
                'advertiser_billable' => $billable,
                'platform_commission' => $platformFee > 0 ? $platformFee : round($billable * $commission, 2),
                'creator_pool' => $creatorPool,
                'pending_payouts' => $pendingPayouts,
                'completed_payouts' => $completedPayouts,
                'cost_per_approved' => $costPerApproved,
            ],
            'days' => $daysSeries,
            'kpi_days' => $this->kpiDailySeries($from, $to, $campaignType),
            'by_category' => $byCategory,
            'top_earners' => $topEarners,
            'attention' => $attention,
        ];
    }

    /**
     * Attribution events scoped to an optional campaign / pricing filter.
     */
    private function attributionScoped(string $campaignType): Builder
    {
        $q = AttributionEvent::query()->from('attribution_events');

        if ($campaignType === 'all') {
            return $q;
        }

        $q->leftJoin('listings', 'listings.id', '=', 'attribution_events.listing_id')
            ->leftJoin('programs', 'programs.id', '=', 'listings.program_id');

        $this->applyCampaignTypeConstraint($q, $campaignType, 'programs', 'listings', 'attribution_events');

        return $q;
    }

    /**
     * Ledger rows in range, optionally filtered by campaign type.
     * Always aliases the ledger as `e`. Joins listing/program when filtered.
     */
    private function ledgerScoped(string $campaignType, CarbonInterface $from, CarbonInterface $to): Builder
    {
        $q = EarningLedger::query()
            ->from('earning_ledgers as e')
            ->where('e.created_at', '>=', $from)
            ->where('e.created_at', '<=', $to)
            ->whereNotIn('e.earning_type', ['ref_bonus', 'ref_override']);

        if ($campaignType === 'all') {
            return $q;
        }

        $q->leftJoin('attribution_events as a', 'a.id', '=', 'e.attribution_event_id')
            ->leftJoin('listings as l', 'l.id', '=', 'a.listing_id')
            ->leftJoin('programs as p', 'p.id', '=', 'l.program_id');

        $this->applyCampaignTypeConstraint($q, $campaignType, 'p', 'l', 'a', 'e');

        return $q;
    }

    /**
     * Constrain a joined query to PPC / PPR / Jobs / Other.
     */
    private function applyCampaignTypeConstraint(
        Builder $q,
        string $campaignType,
        string $programAlias,
        string $listingAlias,
        string $eventAlias,
        ?string $ledgerAlias = null,
    ): void {
        if ($campaignType === 'ppc') {
            $q->where(function (Builder $inner) use ($programAlias, $ledgerAlias) {
                $inner->where("{$programAlias}.pricing_model", 'ppc');
                if ($ledgerAlias) {
                    $inner->orWhere("{$ledgerAlias}.earning_type", 'ppc');
                }
            });

            return;
        }

        if ($campaignType === 'ppr') {
            $q->where(function (Builder $inner) use ($programAlias, $ledgerAlias) {
                $inner->where("{$programAlias}.pricing_model", 'ppr');
                if ($ledgerAlias) {
                    $inner->orWhere("{$ledgerAlias}.earning_type", 'ppr');
                }
            });

            return;
        }

        if ($campaignType === 'job') {
            $q->where(function (Builder $inner) use ($programAlias, $listingAlias, $eventAlias) {
                $inner->where("{$programAlias}.promotion_type", 'job')
                    ->orWhere("{$listingAlias}.type", 'job')
                    ->orWhereIn("{$eventAlias}.event_type", ['job_apply', 'job_view', 'job_click'])
                    ->orWhere(function (Builder $organic) use ($programAlias, $listingAlias) {
                        $organic->whereNull("{$programAlias}.id")
                            ->where(function (Builder $row) use ($listingAlias) {
                                $row->whereNull("{$listingAlias}.id")
                                    ->orWhere("{$listingAlias}.type", 'job')
                                    ->orWhereNull("{$listingAlias}.program_id");
                            });
                    });
            });

            return;
        }

        if ($campaignType === 'other') {
            $q->where(function (Builder $inner) use ($programAlias, $ledgerAlias) {
                $inner->whereIn("{$programAlias}.pricing_model", ['ppa', 'ppe'])
                    ->orWhereIn("{$programAlias}.promotion_type", [
                        'course',
                        'tool',
                        'branding',
                        'post_promote',
                        'other',
                    ]);
                if ($ledgerAlias) {
                    $inner->orWhereIn("{$ledgerAlias}.earning_type", ['ppa', 'ppe']);
                }
            });
        }
    }

    private function fallbackConversionCount(
        string $campaignType,
        CarbonInterface $from,
        CarbonInterface $to,
    ): int {
        $ppr = fn () => PprRegistration::query()
            ->where('created_at', '>=', $from)
            ->where('created_at', '<=', $to)
            ->count();
        $ppa = fn () => PpaApplication::query()
            ->where('created_at', '>=', $from)
            ->where('created_at', '<=', $to)
            ->count();

        return match ($campaignType) {
            'ppc', 'job' => 0,
            'ppr' => $ppr(),
            'other' => $ppa(),
            default => $ppr() + $ppa(),
        };
    }

    /**
     * @return list<array{date: string, label: string, clicks: int, conversions: int}>
     */
    private function dailySeries(
        CarbonInterface $from,
        CarbonInterface $to,
        string $campaignType,
    ): array {
        $typed = implode(',', array_fill(0, count(self::CLICK_TYPES), '?'));
        $eventTypeCol = 'attribution_events.event_type';
        $createdCol = 'attribution_events.created_at';

        // One grouped query gives both the typed-click and the any-event series.
        $rows = $this->attributionScoped($campaignType)
            ->where($createdCol, '>=', $from)
            ->where($createdCol, '<=', $to)
            ->selectRaw(
                "DATE({$createdCol}) as d,"
                .' COUNT(DISTINCT attribution_events.id) as n,'
                ." COALESCE(SUM(CASE WHEN {$eventTypeCol} IN ($typed) THEN 1 ELSE 0 END), 0) as t",
                self::CLICK_TYPES,
            )
            ->groupBy('d')
            ->get();

        $hasTyped = $rows->contains(fn ($r) => (int) $r->t > 0);
        $clickRows = $rows->mapWithKeys(fn ($r) => [(string) $r->d => (int) ($hasTyped ? $r->t : $r->n)]);

        $convQuery = $this->ledgerScoped($campaignType, $from, $to)
            ->select(DB::raw('DATE(e.created_at) as d'), DB::raw('COUNT(DISTINCT e.id) as n'))
            ->groupBy('d');
        $convRows = $convQuery->pluck('n', 'd');

        if ($convRows->isEmpty() && in_array($campaignType, ['all', 'ppr', 'other'], true)) {
            $merged = [];
            if (in_array($campaignType, ['all', 'ppr'], true)) {
                $ppr = PprRegistration::query()
                    ->where('created_at', '>=', $from)
                    ->where('created_at', '<=', $to)
                    ->select(DB::raw('DATE(created_at) as d'), DB::raw('COUNT(*) as n'))
                    ->groupBy('d')
                    ->pluck('n', 'd');
                foreach ($ppr as $d => $n) {
                    $merged[$d] = (int) $n;
                }
            }
            if (in_array($campaignType, ['all', 'other'], true)) {
                $ppa = PpaApplication::query()
                    ->where('created_at', '>=', $from)
                    ->where('created_at', '<=', $to)
                    ->select(DB::raw('DATE(created_at) as d'), DB::raw('COUNT(*) as n'))
                    ->groupBy('d')
                    ->pluck('n', 'd');
                foreach ($ppa as $d => $n) {
                    $merged[$d] = ((int) ($merged[$d] ?? 0)) + (int) $n;
                }
            }
            $convRows = collect($merged);
        }

        $out = [];
        $cursor = $from->copy()->startOfDay();
        $end = $to->copy()->startOfDay();
        while ($cursor->lte($end)) {
            $key = $cursor->toDateString();
            $out[] = [
                'date' => $key,
                'label' => $cursor->format('d M'),
                'clicks' => (int) ($clickRows[$key] ?? 0),
                'conversions' => (int) ($convRows[$key] ?? 0),
            ];
            $cursor->addDay();
        }

        return $out;
    }

    /**
     * Per-day numbers behind every KPI card sparkline on the ops overview.
     * Keys are the card metrics; each row is one day in the range.
     *
     * @return array<int, array<string, int|float|string>>
     */
    private function kpiDailySeries(
        CarbonInterface $from,
        CarbonInterface $to,
        string $campaignType,
    ): array {
        $typed = implode(',', array_fill(0, count(self::CLICK_TYPES), '?'));
        $spam = implode(',', array_fill(0, count(self::SPAM_STATUSES), '?'));
        $created = 'attribution_events.created_at';

        $clickRows = $this->attributionScoped($campaignType)
            ->where($created, '>=', $from)
            ->where($created, '<=', $to)
            ->selectRaw(
                "DATE({$created}) as d,"
                .' COUNT(DISTINCT attribution_events.id) as total,'
                ." COALESCE(SUM(CASE WHEN attribution_events.event_type IN ($typed) THEN 1 ELSE 0 END), 0) as typed,"
                ." COUNT(DISTINCT CASE WHEN attribution_events.event_type IN ($typed) THEN attribution_events.ip_address END) as uniq_typed,"
                ." COUNT(DISTINCT attribution_events.ip_address) as uniq_all,"
                ." COALESCE(SUM(CASE WHEN attribution_events.event_type IN ($typed) AND attribution_events.fraud_status = 'dedup' THEN 1 ELSE 0 END), 0) as dup,"
                ." COALESCE(SUM(CASE WHEN attribution_events.fraud_status IN ($spam) THEN 1 ELSE 0 END), 0) as spam",
                [...self::CLICK_TYPES, ...self::CLICK_TYPES, ...self::CLICK_TYPES, ...self::SPAM_STATUSES],
            )
            ->groupBy('d')
            ->get()
            ->keyBy(fn ($r) => (string) $r->d);

        $ledgerRows = $this->ledgerScoped($campaignType, $from, $to)
            ->select(
                DB::raw('DATE(e.created_at) as d'),
                'e.state',
                DB::raw('COUNT(DISTINCT e.id) as n'),
                DB::raw('COALESCE(SUM(e.gross_usd),0) as gross'),
                DB::raw('COALESCE(SUM(e.platform_fee_usd),0) as fee'),
                DB::raw('COALESCE(SUM(e.net_usd),0) as net'),
            )
            ->groupBy('d', 'e.state')
            ->get()
            ->groupBy(fn ($r) => (string) $r->d);

        $out = [];
        $cursor = $from->copy()->startOfDay();
        $end = $to->copy()->startOfDay();
        while ($cursor->lte($end)) {
            $key = $cursor->toDateString();
            $c = $clickRows->get($key);
            $clicks = $c ? ((int) $c->typed > 0 ? (int) $c->typed : (int) $c->total) : 0;
            $unique = $c ? ((int) $c->uniq_typed > 0 ? (int) $c->uniq_typed : (int) $c->uniq_all) : 0;
            $unique = min($unique, $clicks);
            $dup = $c ? max((int) $c->dup, max(0, $clicks - $unique)) : 0;

            $byState = ($ledgerRows->get($key) ?? collect())->keyBy('state');
            $n = fn (array $st) => (int) collect($st)->sum(fn ($x) => (int) ($byState->get($x)?->n ?? 0));
            $m = fn (string $col, array $st) => round((float) collect($st)->sum(fn ($x) => (float) ($byState->get($x)?->{$col} ?? 0)), 2);

            $approved = $n(['approved', 'payable', 'paid']);
            $pending = $n(['pending']);
            $rejected = $n(['rejected', 'void']);
            $billable = $m('gross', ['approved', 'payable', 'paid']);

            $out[] = [
                'date' => $key,
                'label' => $cursor->format('d M'),
                'clicks' => $clicks,
                'unique_clicks' => $unique,
                'duplicate_clicks' => $dup,
                'spam_traffic' => $c ? (int) $c->spam : 0,
                'raw_conversions' => $approved + $pending + $rejected,
                'approved' => $approved,
                'pending' => $pending,
                'rejected' => $rejected,
                'advertiser_billable' => $billable,
                'platform_commission' => $m('fee', ['approved', 'payable', 'paid']),
                'creator_pool' => $m('net', ['approved', 'payable', 'paid']),
                'pending_amount' => $m('gross', ['pending']),
                'pending_payouts' => $m('net', ['approved', 'payable']),
                'completed_payouts' => $m('net', ['paid']),
                'cost_per_approved' => $approved > 0 ? round($billable / $approved, 2) : 0,
            ];
            $cursor->addDay();
        }

        return $out;
    }

    /**
     * Like safeCount() but for a query that returns a row (null if the table/migration is missing).
     */
    private function safeRow(callable $fn): mixed
    {
        try {
            return $fn();
        } catch (\Throwable) {
            return null;
        }
    }

    /**
     * Avoid breaking overview when a migration has not been applied yet.
     */
    private function safeCount(callable $fn): int
    {
        try {
            return (int) $fn();
        } catch (\Throwable) {
            return 0;
        }
    }
}
