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
use App\Services\Syndication\JobrapidoFeedService;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

class AdminDashboardController extends Controller
{
    use ApiResponse;

    public function __construct(private readonly JobrapidoFeedService $syndication) {}

    /**
     * Lightweight queue for the admin header bell: payments, signups, reviews.
     */
    public function alerts(): JsonResponse
    {
        $creatorsPending = 0;
        if (Schema::hasColumn('creators', 'approval_status')) {
            $creatorsPending = Creator::where('approval_status', 'pending')->count();
        }

        $contactNew = 0;
        if (Schema::hasTable('contact_submissions')) {
            $contactNew = ContactSubmission::query()
                ->where('status', 'new')
                ->count();
        }

        $items = array_values(array_filter([
            $this->alertItem(
                'withdrawals',
                'Payment / payout requests',
                $this->safeCount(fn () => WithdrawalRequest::where('status', 'pending')->count()),
                '/admin/withdrawals',
                'pending withdrawal requests waiting for approval',
            ),
            $this->alertItem(
                'creators',
                'Creator signup approvals',
                $creatorsPending,
                '/admin/users/?approval=pending',
                'creators waiting for approval',
            ),
            $this->alertItem(
                'publishers',
                'Publisher signup requests',
                Publisher::whereIn('status', [
                    Publisher::STATUS_SUBMITTED,
                    Publisher::STATUS_EMAIL_VERIFIED,
                    Publisher::STATUS_SOCIAL_REVIEWED,
                    Publisher::STATUS_COMMERCIAL_APPROVED,
                ])->count(),
                '/admin/publishers',
                'publishers pending activation',
            ),
            $this->alertItem(
                'brands',
                'Brand signup / inactive accounts',
                Employer::query()
                    ->whereHas('user', fn ($q) => $q->where('is_active', false))
                    ->count(),
                '/admin/brands',
                'brand accounts waiting to be activated',
            ),
            $this->alertItem(
                'campaigns',
                'Campaigns under review',
                Program::whereIn('status', ['pending_review', 'review'])->count(),
                '/admin/campaigns',
                'campaigns waiting for review',
            ),
            $this->alertItem(
                'fraud',
                'Open fraud alerts',
                FraudReview::where('status', 'open')->count(),
                '/admin/fraud',
                'fraud cases still open',
            ),
            $this->alertItem(
                'contact',
                'New contact messages',
                $contactNew,
                '/admin/dashboard',
                'contact form messages marked new',
            ),
        ]));

        $total = array_sum(array_map(fn (array $row) => (int) $row['count'], $items));

        return $this->success([
            'items' => $items,
            'total' => $total,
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

    public function overview(): JsonResponse
    {
        $syndication = $this->syndication->loadFeed();
        $feeds = SyndicationFeed::query()->orderBy('sort_order')->orderBy('name')->get();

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

        $creatorsPending = 0;
        if (Schema::hasColumn('creators', 'approval_status')) {
            $creatorsPending = Creator::where('approval_status', 'pending')->count();
        }

        return $this->success([
            'counts' => [
                'users' => User::count(),
                'creators' => Creator::count(),
                'creators_pending' => $creatorsPending,
                'employers' => Employer::count(),
                'listings_total' => Listing::count(),
                'listings_active' => Listing::where('status', 'active')->count(),
                'programs' => Program::count(),
                'programs_review' => Program::whereIn('status', ['pending_review', 'review'])->count(),
                'attribution_events' => AttributionEvent::count(),
                'clicks_counted' => AttributionEvent::where('is_counted', true)->count(),
                'clicks_duplicate' => AttributionEvent::where('event_type', 'click')
                    ->where('fraud_status', 'dedup')->count(),
                'ppr_registrations' => PprRegistration::count(),
                'ppa_applications' => PpaApplication::count(),
                'earnings_ledger' => EarningLedger::count(),
                'fraud_open' => FraudReview::where('status', 'open')->count(),
                'syndication_jobs' => count($syndication['jobs']),
                'syndication_feeds' => $feeds->where('is_active', true)->count(),
                'syndication_feeds_total' => $feeds->count(),
                'publishers' => Publisher::count(),
                'publishers_activated' => Publisher::where('status', Publisher::STATUS_ACTIVATED)->count(),
                'publishers_pending' => Publisher::whereIn('status', [
                    Publisher::STATUS_SUBMITTED,
                    Publisher::STATUS_EMAIL_VERIFIED,
                    Publisher::STATUS_SOCIAL_REVIEWED,
                    Publisher::STATUS_COMMERCIAL_APPROVED,
                ])->count(),
                'communities' => PublisherCommunity::count(),
                'communities_active' => PublisherCommunity::where('status', 'active')->count(),
                'withdrawals_pending' => $this->safeCount(
                    fn () => WithdrawalRequest::where('status', 'pending')->count(),
                ),
                'withdrawals_total' => $this->safeCount(
                    fn () => WithdrawalRequest::count(),
                ),
            ],
            'ops' => $this->opsSnapshot(30),
            'syndication_source' => $syndication['source'],
            'syndication_feeds' => $feeds,
            'recent_clicks' => $recentClicks,
            'recent_signups' => $recentSignups,
            'click_dedup_minutes' => (int) config('upclift.click_dedup_minutes', 10),
        ]);
    }

    /**
     * Control Room-style operations metrics for the last N days.
     *
     * @return array<string, mixed>
     */
    private function opsSnapshot(int $days = 30): array
    {
        $since = now()->subDays(max(1, $days))->startOfDay();
        $feePct = (float) config('upclift.platform_fee_percent', 30);
        $commission = max(0, min(1, $feePct / 100));

        $clickTypes = ['click', 'job_apply', 'job_view', 'page_view', 'job_click'];

        $clicks = AttributionEvent::query()
            ->where('created_at', '>=', $since)
            ->whereIn('event_type', $clickTypes)
            ->count();

        // If typed clicks are empty, still surface tracked attribution volume.
        if ($clicks === 0) {
            $clicks = AttributionEvent::query()
                ->where('created_at', '>=', $since)
                ->count();
        }

        $uniqueClicks = (int) AttributionEvent::query()
            ->where('created_at', '>=', $since)
            ->whereIn('event_type', $clickTypes)
            ->whereNotNull('ip_address')
            ->selectRaw('COUNT(DISTINCT ip_address) as c')
            ->value('c');

        // Fallback when distinct IP is unavailable / zero.
        if ($uniqueClicks === 0) {
            $uniqueClicks = (int) AttributionEvent::query()
                ->where('created_at', '>=', $since)
                ->whereNotNull('ip_address')
                ->selectRaw('COUNT(DISTINCT ip_address) as c')
                ->value('c');
        }
        if ($uniqueClicks === 0) {
            $uniqueClicks = AttributionEvent::query()
                ->where('created_at', '>=', $since)
                ->where('is_counted', true)
                ->count();
        }
        if ($uniqueClicks === 0) {
            $uniqueClicks = $clicks;
        }

        $ledger = EarningLedger::query()
            ->where('created_at', '>=', $since)
            ->whereNotIn('earning_type', ['ref_bonus', 'ref_override']);

        $byState = (clone $ledger)
            ->select('state', DB::raw('COUNT(*) as n'), DB::raw('COALESCE(SUM(gross_usd),0) as gross'), DB::raw('COALESCE(SUM(platform_fee_usd),0) as fee'), DB::raw('COALESCE(SUM(net_usd),0) as net'))
            ->groupBy('state')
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
            $rawConversions = PprRegistration::where('created_at', '>=', $since)->count()
                + PpaApplication::where('created_at', '>=', $since)->count();
        }

        $billable = round((float) (
            ($byState->get('approved')?->gross ?? 0)
            + ($byState->get('payable')?->gross ?? 0)
            + ($byState->get('paid')?->gross ?? 0)
        ), 2);

        $platformFee = round((float) (
            ($byState->get('approved')?->fee ?? 0)
            + ($byState->get('payable')?->fee ?? 0)
            + ($byState->get('paid')?->fee ?? 0)
        ), 2);

        $creatorPool = round((float) (
            ($byState->get('approved')?->net ?? 0)
            + ($byState->get('payable')?->net ?? 0)
            + ($byState->get('paid')?->net ?? 0)
        ), 2);

        $pendingPayouts = round((float) (
            ($byState->get('approved')?->net ?? 0)
            + ($byState->get('payable')?->net ?? 0)
        ), 2);

        $completedPayouts = round((float) ($byState->get('paid')?->net ?? 0), 2);

        $quality = $rawConversions > 0
            ? round(($approved / max(1, $rawConversions)) * 100)
            : 0;

        $uniquePct = $clicks > 0 ? round(($uniqueClicks / $clicks) * 100) : 0;
        $costPerApproved = $approved > 0 ? round($billable / $approved, 2) : null;

        $daysSeries = $this->dailySeries($since, $days);

        // Group by real columns (ONLY_FULL_GROUP_BY), then coalesce labels in PHP.
        $byCategory = EarningLedger::query()
            ->from('earning_ledgers as e')
            ->leftJoin('attribution_events as a', 'a.id', '=', 'e.attribution_event_id')
            ->leftJoin('listings as l', 'l.id', '=', 'a.listing_id')
            ->where('e.created_at', '>=', $since)
            ->whereIn('e.state', ['approved', 'payable', 'paid'])
            ->whereNotIn('e.earning_type', ['ref_bonus', 'ref_override'])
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

        $topEarners = EarningLedger::query()
            ->from('earning_ledgers as e')
            ->join('creators as c', 'c.id', '=', 'e.creator_id')
            ->where('e.created_at', '>=', $since)
            ->whereIn('e.state', ['approved', 'payable', 'paid'])
            ->whereNotIn('e.earning_type', ['ref_bonus', 'ref_override'])
            ->select('c.handle', DB::raw('COALESCE(SUM(e.net_usd),0) as amount'))
            ->groupBy('c.id', 'c.handle')
            ->orderByDesc('amount')
            ->limit(5)
            ->get()
            ->map(fn ($row) => [
                'handle' => (string) $row->handle,
                'amount' => round((float) $row->amount, 2),
            ])
            ->values()
            ->all();

        $creatorsPending = 0;
        if (Schema::hasColumn('creators', 'approval_status')) {
            $creatorsPending = Creator::where('approval_status', 'pending')->count();
        }

        $attention = [
            [
                'label' => 'Brand approvals waiting',
                'count' => Employer::query()
                    ->whereHas('user', fn ($q) => $q->where('is_active', false))
                    ->count(),
                'href' => '/admin/brands',
                'tone' => 'warn',
            ],
            [
                'label' => 'Campaigns under review',
                'count' => Program::whereIn('status', ['pending_review', 'review'])->count(),
                'href' => '/admin/campaigns',
                'tone' => 'warn',
            ],
            [
                'label' => 'Creators waiting for approval',
                'count' => $creatorsPending,
                'href' => '/admin/users/?approval=pending',
                'tone' => 'warn',
            ],
            [
                'label' => 'Conversions awaiting a decision',
                'count' => $pending,
                'href' => '/admin/import',
                'tone' => 'acc',
            ],
            [
                'label' => 'Payouts ready to approve',
                'count' => $this->safeCount(
                    fn () => WithdrawalRequest::where('status', 'pending')->count(),
                ),
                'href' => '/admin/payouts',
                'tone' => 'good',
            ],
            [
                'label' => 'Open fraud alerts',
                'count' => FraudReview::where('status', 'open')->count(),
                'href' => '/admin/fraud',
                'tone' => 'bad',
            ],
            [
                'label' => 'Publishers pending activation',
                'count' => Publisher::whereIn('status', [
                    Publisher::STATUS_SUBMITTED,
                    Publisher::STATUS_EMAIL_VERIFIED,
                    Publisher::STATUS_SOCIAL_REVIEWED,
                    Publisher::STATUS_COMMERCIAL_APPROVED,
                ])->count(),
                'href' => '/admin/publishers',
                'tone' => 'warn',
            ],
            [
                'label' => 'Active XML feeds',
                'count' => SyndicationFeed::where('is_active', true)->count(),
                'href' => '/admin/distribution',
                'tone' => 'acc',
            ],
        ];

        return [
            'period_days' => $days,
            'timezone' => config('app.timezone', 'UTC'),
            'commission_percent' => round($commission * 100),
            'creator_percent' => round((1 - $commission) * 100),
            'kpis' => [
                'clicks' => $clicks,
                'unique_clicks' => $uniqueClicks,
                'unique_pct' => $uniquePct,
                'raw_conversions' => $rawConversions,
                'approved' => $approved,
                'pending' => $pending,
                'rejected' => $rejected,
                'quality_pct' => $quality,
                'advertiser_billable' => $billable,
                'platform_commission' => $platformFee > 0 ? $platformFee : round($billable * $commission, 2),
                'creator_pool' => $creatorPool,
                'pending_payouts' => $pendingPayouts,
                'completed_payouts' => $completedPayouts,
                'cost_per_approved' => $costPerApproved,
            ],
            'days' => $daysSeries,
            'by_category' => $byCategory,
            'top_earners' => $topEarners,
            'attention' => $attention,
        ];
    }

    /**
     * @return list<array{date: string, label: string, clicks: int, conversions: int}>
     */
    private function dailySeries(\Carbon\CarbonInterface $since, int $days): array
    {
        $clickTypes = ['click', 'job_apply', 'job_view', 'page_view', 'job_click'];

        $clickRows = AttributionEvent::query()
            ->where('created_at', '>=', $since)
            ->whereIn('event_type', $clickTypes)
            ->select(DB::raw('DATE(created_at) as d'), DB::raw('COUNT(*) as n'))
            ->groupBy('d')
            ->pluck('n', 'd');

        if ($clickRows->isEmpty()) {
            $clickRows = AttributionEvent::query()
                ->where('created_at', '>=', $since)
                ->select(DB::raw('DATE(created_at) as d'), DB::raw('COUNT(*) as n'))
                ->groupBy('d')
                ->pluck('n', 'd');
        }

        $convRows = EarningLedger::query()
            ->where('created_at', '>=', $since)
            ->whereNotIn('earning_type', ['ref_bonus', 'ref_override'])
            ->select(DB::raw('DATE(created_at) as d'), DB::raw('COUNT(*) as n'))
            ->groupBy('d')
            ->pluck('n', 'd');

        if ($convRows->isEmpty()) {
            $ppr = PprRegistration::query()
                ->where('created_at', '>=', $since)
                ->select(DB::raw('DATE(created_at) as d'), DB::raw('COUNT(*) as n'))
                ->groupBy('d')
                ->pluck('n', 'd');
            $ppa = PpaApplication::query()
                ->where('created_at', '>=', $since)
                ->select(DB::raw('DATE(created_at) as d'), DB::raw('COUNT(*) as n'))
                ->groupBy('d')
                ->pluck('n', 'd');
            $merged = [];
            foreach ($ppr as $d => $n) {
                $merged[$d] = (int) $n;
            }
            foreach ($ppa as $d => $n) {
                $merged[$d] = ((int) ($merged[$d] ?? 0)) + (int) $n;
            }
            $convRows = collect($merged);
        }

        $out = [];
        for ($i = $days - 1; $i >= 0; $i--) {
            $day = now()->subDays($i)->startOfDay();
            $key = $day->toDateString();
            $out[] = [
                'date' => $key,
                'label' => $day->format('d M'),
                'clicks' => (int) ($clickRows[$key] ?? 0),
                'conversions' => (int) ($convRows[$key] ?? 0),
            ];
        }

        return $out;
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
