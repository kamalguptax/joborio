<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Controller;
use App\Models\AttributionEvent;
use App\Models\Creator;
use App\Models\EarningLedger;
use App\Models\Publisher;
use App\Models\PprRegistration;
use App\Models\User;
use App\Services\Admin\PublisherAdminData;
use App\Services\Auth\AccountDeletionService;
use App\Services\Earnings\CampaignEarningsService;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Validation\Rule;

class AdminUserController extends Controller
{
    use ApiResponse;

    public function index(Request $request): JsonResponse
    {
        $creatorCols = ['id', 'user_id', 'handle', 'trust_tier', 'onboarding_completed_at', 'social_links'];
        if (Schema::hasColumn('creators', 'approval_status')) {
            $creatorCols[] = 'approval_status';
            $creatorCols[] = 'approved_at';
        }

        $employerCols = ['id', 'user_id', 'company_name', 'created_at'];
        foreach (['country_code', 'entity_region', 'job_preferences', 'prepaid_balance_usd', 'logo_path'] as $col) {
            if (Schema::hasColumn('employers', $col)) {
                $employerCols[] = $col;
            }
        }

        $query = User::query()
            ->with([
                'roles:id,name',
                'creator:'.implode(',', $creatorCols),
                'employer:'.implode(',', $employerCols),
            ]);

        if (Schema::hasColumn('users', 'deleted_at')) {
            $query->whereNull('deleted_at');
        }

        if ($search = $request->string('search')->toString()) {
            $query->where(function ($q) use ($search) {
                $q->where('name', 'like', "%{$search}%")
                    ->orWhere('email', 'like', "%{$search}%")
                    ->orWhereHas('creator', fn ($c) => $c->where('handle', 'like', "%{$search}%"));
            });
        }

        $roleNames = [];
        if ($rolesParam = trim($request->string('roles')->toString())) {
            $roleNames = collect(explode(',', $rolesParam))
                ->map(fn ($r) => strtolower(trim($r)))
                ->filter()
                ->unique()
                ->values()
                ->all();
        } elseif ($role = trim($request->string('role')->toString())) {
            $roleNames = [strtolower($role)];
            // Staff directory: admin includes sub-admin accounts.
            if ($role === 'admin') {
                $roleNames[] = 'sub_admin';
            }
        }

        if ($roleNames !== []) {
            $query->whereHas('roles', fn ($q) => $q->whereIn('name', $roleNames));
        }

        if ($request->has('is_active')) {
            $query->where('is_active', $request->boolean('is_active'));
        }

        if (
            Schema::hasColumn('creators', 'approval_status')
            && ($approval = $request->string('approval_status')->toString())
        ) {
            $query->whereHas('creator', function ($q) use ($approval) {
                $q->where('approval_status', $approval);
                // Pending approval queue = finished profiles waiting on admin.
                if ($approval === 'pending') {
                    $q->whereNotNull('onboarding_completed_at');
                }
            });
        }

        $wantsCreatorEarnings = in_array('creator', $roleNames, true);
        $sort = trim($request->string('sort')->toString());
        if ($sort === '' && $wantsCreatorEarnings) {
            $sort = 'earnings_desc';
        }

        if ($wantsCreatorEarnings && in_array($sort, ['earnings_desc', 'earnings_asc'], true)) {
            $dir = $sort === 'earnings_asc' ? 'asc' : 'desc';
            $query
                ->leftJoin('creators as rank_creators', 'rank_creators.user_id', '=', 'users.id')
                ->leftJoin(
                    DB::raw('(
                        SELECT creator_id, COALESCE(SUM(net_usd), 0) AS net_usd
                        FROM earning_ledgers
                        GROUP BY creator_id
                    ) AS rank_earnings'),
                    'rank_earnings.creator_id',
                    '=',
                    'rank_creators.id',
                )
                ->orderByRaw('COALESCE(rank_earnings.net_usd, 0) '.$dir)
                ->orderBy('users.id')
                ->select('users.*');
        } elseif ($sort === 'joined_asc') {
            $query->orderBy('created_at');
        } else {
            $query->orderByDesc('created_at');
        }

        $users = $query->paginate(min((int) $request->input('per_page', 25), 100));

        $items = $users->items();
        if ($wantsCreatorEarnings) {
            $ranks = $this->creatorEarningsRanks();
            $creatorIds = collect($items)
                ->map(fn (User $user) => (int) ($user->creator?->id ?? 0))
                ->filter(fn (int $id) => $id > 0)
                ->values()
                ->all();
            $periodStats = $this->creatorPeriodStats($creatorIds);
            $items = collect($items)->map(function (User $user) use ($ranks, $periodStats) {
                $creatorId = (int) ($user->creator?->id ?? 0);
                $info = $creatorId > 0
                    ? ($ranks[$creatorId] ?? ['rank' => null, 'net_usd' => 0.0])
                    : ['rank' => null, 'net_usd' => 0.0];
                $stats = $periodStats[$creatorId] ?? [
                    'earnings_month_usd' => 0.0,
                    'earnings_week_usd' => 0.0,
                    'earnings_today_usd' => 0.0,
                    'earnings_yesterday_usd' => 0.0,
                    'clicks_today' => 0,
                    'clicks_total' => 0,
                ];
                $user->setAttribute('earnings_rank', $info['rank']);
                $user->setAttribute('earnings_net_usd', $info['net_usd']);
                $user->setAttribute('earnings_month_usd', $stats['earnings_month_usd']);
                $user->setAttribute('earnings_week_usd', $stats['earnings_week_usd']);
                $user->setAttribute('earnings_today_usd', $stats['earnings_today_usd']);
                $user->setAttribute('earnings_yesterday_usd', $stats['earnings_yesterday_usd']);
                $user->setAttribute('clicks_today', $stats['clicks_today']);
                $user->setAttribute('clicks_total', $stats['clicks_total']);

                return $user;
            })->all();
        }

        return $this->success($items, 200, [
            'current_page' => $users->currentPage(),
            'last_page' => $users->lastPage(),
            'total' => $users->total(),
            'sort' => $sort !== '' ? $sort : 'joined_desc',
        ]);
    }

    /**
     * Period earnings + lifetime clicks for creators on the current list page.
     *
     * @param  list<int>  $creatorIds
     * @return array<int, array{
     *   earnings_month_usd: float,
     *   earnings_week_usd: float,
     *   earnings_today_usd: float,
     *   earnings_yesterday_usd: float,
     *   clicks_today: int,
     *   clicks_total: int
     * }>
     */
    private function creatorPeriodStats(array $creatorIds): array
    {
        $out = [];
        foreach ($creatorIds as $id) {
            $out[$id] = [
                'earnings_month_usd' => 0.0,
                'earnings_week_usd' => 0.0,
                'earnings_today_usd' => 0.0,
                'earnings_yesterday_usd' => 0.0,
                'clicks_today' => 0,
                'clicks_total' => 0,
            ];
        }
        if ($creatorIds === [] || ! Schema::hasTable('earning_ledgers')) {
            return $out;
        }

        $todayStart = now()->startOfDay();
        $yesterdayStart = now()->subDay()->startOfDay();
        $weekStart = now()->startOfWeek();
        $monthStart = now()->startOfMonth();

        $rows = EarningLedger::query()
            ->whereIn('creator_id', $creatorIds)
            ->selectRaw(
                'creator_id,'
                .' COALESCE(SUM(CASE WHEN created_at >= ? THEN net_usd ELSE 0 END), 0) as month_usd,'
                .' COALESCE(SUM(CASE WHEN created_at >= ? THEN net_usd ELSE 0 END), 0) as week_usd,'
                .' COALESCE(SUM(CASE WHEN created_at >= ? THEN net_usd ELSE 0 END), 0) as today_usd,'
                .' COALESCE(SUM(CASE WHEN created_at >= ? AND created_at < ? THEN net_usd ELSE 0 END), 0) as yesterday_usd',
                [
                    $monthStart->toDateTimeString(),
                    $weekStart->toDateTimeString(),
                    $todayStart->toDateTimeString(),
                    $yesterdayStart->toDateTimeString(),
                    $todayStart->toDateTimeString(),
                ],
            )
            ->groupBy('creator_id')
            ->get();

        foreach ($rows as $row) {
            $id = (int) $row->creator_id;
            if (! isset($out[$id])) {
                continue;
            }
            $out[$id]['earnings_month_usd'] = round((float) $row->month_usd, 4);
            $out[$id]['earnings_week_usd'] = round((float) $row->week_usd, 4);
            $out[$id]['earnings_today_usd'] = round((float) $row->today_usd, 4);
            $out[$id]['earnings_yesterday_usd'] = round((float) $row->yesterday_usd, 4);
        }

        if (Schema::hasTable('attribution_events')) {
            $clickRows = AttributionEvent::query()
                ->whereIn('creator_id', $creatorIds)
                ->where('event_type', 'click')
                ->selectRaw(
                    'creator_id,'
                    .' COUNT(*) as clicks_total,'
                    .' COALESCE(SUM(CASE WHEN created_at >= ? THEN 1 ELSE 0 END), 0) as clicks_today',
                    [$todayStart->toDateTimeString()],
                )
                ->groupBy('creator_id')
                ->get();
            foreach ($clickRows as $row) {
                $id = (int) $row->creator_id;
                if (isset($out[$id])) {
                    $out[$id]['clicks_total'] = (int) $row->clicks_total;
                    $out[$id]['clicks_today'] = (int) $row->clicks_today;
                }
            }
        }

        return $out;
    }

    /**
     * Global creator rank by lifetime net earnings (competition rank).
     *
     * @return array<int, array{rank: int, net_usd: float}>
     */
    private function creatorEarningsRanks(): array
    {
        $rows = Creator::query()
            ->leftJoin('earning_ledgers', 'earning_ledgers.creator_id', '=', 'creators.id')
            ->groupBy('creators.id')
            ->orderByDesc(DB::raw('COALESCE(SUM(earning_ledgers.net_usd), 0)'))
            ->orderBy('creators.id')
            ->get([
                'creators.id',
                DB::raw('COALESCE(SUM(earning_ledgers.net_usd), 0) as net_usd'),
            ]);

        $out = [];
        $rank = 0;
        $prev = null;
        $position = 0;
        foreach ($rows as $row) {
            $position++;
            $net = round((float) $row->net_usd, 4);
            if ($prev === null || $net < $prev) {
                $rank = $position;
                $prev = $net;
            }
            $out[(int) $row->id] = [
                'rank' => $rank,
                'net_usd' => $net,
            ];
        }

        return $out;
    }


    /** Event types that count as a lead (PPL). */
    public const LEAD_EVENT_TYPES = ['lead', 'application', 'form_fill', 'call'];

    /**
     * Per pricing-model totals (PPC, PPR, PPL, PPA, PPE) for one creator:
     * how many records there are and what they earned, split by ledger state.
     *
     * @return array<string, array<string, int|float>>
     */
    private function modelsSummary(int $creatorId): array
    {
        $stats = function ($ledger, int $records): array {
            return [
                'records' => $records,
                'ledger_count' => (int) (clone $ledger)->count(),
                'net_usd' => round((float) (clone $ledger)->sum('net_usd'), 4),
                'pending_usd' => round((float) (clone $ledger)->where('state', 'pending')->sum('net_usd'), 4),
                'approved_usd' => round((float) (clone $ledger)->where('state', 'approved')->sum('net_usd'), 4),
                'payable_usd' => round((float) (clone $ledger)->where('state', 'payable')->sum('net_usd'), 4),
                'paid_usd' => round((float) (clone $ledger)->where('state', 'paid')->sum('net_usd'), 4),
            ];
        };

        $ledgerOf = fn (string $type) => EarningLedger::query()
            ->where('creator_id', $creatorId)
            ->where('earning_type', $type);

        $events = fn () => AttributionEvent::query()->where('creator_id', $creatorId);

        $leadLedger = EarningLedger::query()
            ->where('creator_id', $creatorId)
            ->whereHas('attributionEvent', fn ($q) => $q->whereIn('event_type', self::LEAD_EVENT_TYPES));

        return [
            'ppc' => $stats($ledgerOf('ppc'), (int) $events()->verifiedClicks()->count()),
            'ppr' => $stats($ledgerOf('ppr'), (int) PprRegistration::query()->where('creator_id', $creatorId)->count()),
            'ppl' => $stats($leadLedger, (int) $events()->whereIn('event_type', self::LEAD_EVENT_TYPES)->count()),
            'ppa' => $stats($ledgerOf('ppa'), (int) $events()->where('event_type', 'ppa')->count()),
            'ppe' => $stats($ledgerOf('ppe'), (int) $ledgerOf('ppe')->count()),
        ];
    }

    public function show(User $user, CampaignEarningsService $campaignEarnings): JsonResponse
    {
        $user->load([
            'roles:id,name',
            'creator.niches:id,name',
            'employer',
        ]);

        $creator = $user->creator;

        $recentActivity = AttributionEvent::query()
            ->where(function ($q) use ($user) {
                $q->whereHas('creator', fn ($c) => $c->where('user_id', $user->id));
            })
            ->with(['listing:id,title,company_name', 'creator:id,handle'])
            ->orderByDesc('created_at')
            ->limit(30)
            ->get();

        $registrations = PprRegistration::query()
            ->whereHas('creator', fn ($c) => $c->where('user_id', $user->id))
            ->with(['listing:id,title'])
            ->orderByDesc('created_at')
            ->limit(20)
            ->get();

        $activitySummary = [
            'clicks_total' => 0,
            'clicks_counted' => 0,
            'clicks_duplicate' => 0,
            'signups_total' => 0,
            'ppr_total' => $registrations->count(),
        ];

        $earningsSummary = null;
        $earningsByType = null;
        $modelsSummary = null;
        $earningsByCampaign = [];
        $recentEarnings = [];
        $duplicateClicks = [];

        if ($creator) {
            $activitySummary['clicks_total'] = (int) AttributionEvent::query()
                ->where('creator_id', $creator->id)
                ->where('event_type', 'click')
                ->count();
            $activitySummary['clicks_counted'] = (int) AttributionEvent::query()
                ->where('creator_id', $creator->id)
                ->verifiedClicks()
                ->count();
            $activitySummary['clicks_duplicate'] = (int) AttributionEvent::query()
                ->where('creator_id', $creator->id)
                ->whereIn('event_type', ['click', 'job_view', 'job_apply'])
                ->where('fraud_status', 'dedup')
                ->count();
            $activitySummary['signups_total'] = (int) AttributionEvent::query()
                ->where('creator_id', $creator->id)
                ->whereIn('event_type', ['signup', 'ppr', 'registration'])
                ->count();
            $activitySummary['ppr_total'] = (int) PprRegistration::query()
                ->where('creator_id', $creator->id)
                ->count();

            $duplicateClicks = AttributionEvent::query()
                ->where('creator_id', $creator->id)
                ->whereIn('event_type', ['click', 'job_view', 'job_apply'])
                ->where('fraud_status', 'dedup')
                ->with(['listing:id,title,company_name', 'earning:id,attribution_event_id,net_usd,gross_usd,state'])
                ->orderByDesc('created_at')
                ->limit(40)
                ->get()
                ->map(function (AttributionEvent $event) {
                    $meta = is_array($event->meta) ? $event->meta : [];

                    return [
                        'id' => $event->id,
                        'event_type' => $event->event_type,
                        'ip_address' => $event->ip_address,
                        'created_at' => optional($event->created_at)?->toIso8601String(),
                        'job_title' => $event->listing?->title ?: ($meta['title'] ?? 'Job'),
                        'company_name' => $event->listing?->company_name ?: ($meta['company'] ?? null),
                        'reference_id' => $meta['reference_id'] ?? null,
                        'earning_net_usd' => $event->earning ? (float) $event->earning->net_usd : null,
                        'earning_state' => $event->earning?->state,
                    ];
                })
                ->values()
                ->all();

            $period = $this->creatorPeriodStats([$creator->id])[$creator->id] ?? [
                'earnings_month_usd' => 0.0,
                'earnings_week_usd' => 0.0,
                'earnings_today_usd' => 0.0,
                'earnings_yesterday_usd' => 0.0,
                'clicks_today' => 0,
                'clicks_total' => 0,
            ];

            $earningsSummary = [
                'pending_usd' => round((float) EarningLedger::where('creator_id', $creator->id)->where('state', 'pending')->sum('net_usd'), 4),
                'approved_usd' => round((float) EarningLedger::where('creator_id', $creator->id)->where('state', 'approved')->sum('net_usd'), 4),
                'payable_usd' => round((float) EarningLedger::where('creator_id', $creator->id)->where('state', 'payable')->sum('net_usd'), 4),
                'paid_usd' => round((float) EarningLedger::where('creator_id', $creator->id)->where('state', 'paid')->sum('net_usd'), 4),
                'gross_usd' => round((float) EarningLedger::where('creator_id', $creator->id)->sum('gross_usd'), 4),
                'net_usd' => round((float) EarningLedger::where('creator_id', $creator->id)->sum('net_usd'), 4),
                'ledger_count' => (int) EarningLedger::where('creator_id', $creator->id)->count(),
                'month_usd' => $period['earnings_month_usd'],
                'week_usd' => $period['earnings_week_usd'],
                'today_usd' => $period['earnings_today_usd'],
                'yesterday_usd' => $period['earnings_yesterday_usd'],
            ];

            $earningsByType = [];
            foreach (['ppc', 'ppr', 'ppa', 'ref_bonus', 'ref_override'] as $type) {
                $base = EarningLedger::query()->where('creator_id', $creator->id)->where('earning_type', $type);
                $earningsByType[$type] = [
                    'pending_usd' => round((float) (clone $base)->where('state', 'pending')->sum('net_usd'), 4),
                    'approved_usd' => round((float) (clone $base)->where('state', 'approved')->sum('net_usd'), 4),
                    'payable_usd' => round((float) (clone $base)->where('state', 'payable')->sum('net_usd'), 4),
                    'paid_usd' => round((float) (clone $base)->where('state', 'paid')->sum('net_usd'), 4),
                    'net_usd' => round((float) (clone $base)->sum('net_usd'), 4),
                    'count' => (int) (clone $base)->count(),
                ];
            }

            $earningsByCampaign = $campaignEarnings->forCreator($creator->id);
            $modelsSummary = $this->modelsSummary($creator->id);

            $recentEarnings = EarningLedger::query()
                ->where('creator_id', $creator->id)
                ->orderByDesc('id')
                ->limit(25)
                ->get(['id', 'earning_type', 'gross_usd', 'platform_fee_usd', 'net_usd', 'state', 'hold_until', 'approved_at', 'created_at']);
        }

        // Publisher accounts: same cards (earnings / activity / models) built from the publisher tables.
        $publisherBlock = null;
        if (! $creator && ($publisherModel = $user->publishers()->first())) {
            $publisherBlock = app(PublisherAdminData::class)->payload($publisherModel);
            $earningsSummary = $publisherBlock['earnings_summary'];
            $activitySummary = array_merge($activitySummary, $publisherBlock['activity_summary']);
            $modelsSummary = $publisherBlock['models_summary'];
        }

        return $this->success([
            'user' => $user,
            'publisher' => $publisherBlock ? $publisherBlock['profile'] : null,
            'recent_attribution_events' => $recentActivity,
            'ppr_registrations' => $registrations,
            'activity_summary' => $activitySummary,
            'earnings_summary' => $earningsSummary,
            'earnings_by_type' => $earningsByType,
            'models_summary' => $modelsSummary,
            'earnings_by_campaign' => $earningsByCampaign,
            'recent_earnings' => $recentEarnings,
            'duplicate_clicks' => $duplicateClicks,
        ]);
    }

    /** Paged records for a publisher's detail tabs (activity | assignments | ledger | withdrawals). */
    public function publisherRecords(Request $request, User $user): JsonResponse
    {
        $publisher = $user->publishers()->first();
        if (! $publisher) {
            return $this->success([], 200, ['current_page' => 1, 'last_page' => 1, 'total' => 0]);
        }

        $kind = $request->string('kind')->toString() ?: 'activity';
        if (! in_array($kind, ['activity', 'assignments', 'ledger', 'withdrawals'], true)) {
            $kind = 'activity';
        }

        [$rows, $meta] = app(PublisherAdminData::class)->records(
            $publisher,
            $user->id,
            $kind,
            $request->filled('model') ? $request->string('model')->toString() : null,
            $request->integer('page', 1),
            (int) $request->input('per_page', 40),
        );

        return $this->success($rows, 200, $meta + ['kind' => $kind]);
    }

    public function update(Request $request, User $user): JsonResponse
    {
        $data = $request->validate([
            'is_active' => ['sometimes', 'boolean'],
            'name' => ['sometimes', 'string', 'max:120'],
            'creator_approval_status' => ['sometimes', 'string', Rule::in(['incomplete', 'pending', 'approved', 'rejected'])],
            // Optional note shown to the user in the notification / email.
            'reason' => ['sometimes', 'nullable', 'string', 'max:500'],
            // Emergency only: disable without a prior final warning (needs config allow_skip).
            'skip_warning' => ['sometimes', 'boolean'],
            'publisher' => ['sometimes', 'array'],
            'publisher.display_name' => ['sometimes', 'nullable', 'string', 'max:120'],
            'publisher.country_code' => ['sometimes', 'nullable', 'string', 'size:2'],
            'publisher.network_type' => ['sometimes', 'nullable', 'string', Rule::in(Publisher::NETWORK_TYPES)],
            'publisher.social_url' => ['sometimes', 'nullable', 'string', 'max:500'],
            'publisher.website_url' => ['sometimes', 'nullable', 'string', 'max:500'],
            'publisher.integration_preference' => ['sometimes', 'nullable', 'string', Rule::in(Publisher::INTEGRATIONS)],
            'creator' => ['sometimes', 'array'],
            'creator.handle' => ['sometimes', 'nullable', 'string', 'max:64', 'regex:/^[A-Za-z0-9._-]+$/'],
            'creator.bio' => ['sometimes', 'nullable', 'string', 'max:2000'],
            'creator.trust_tier' => ['sometimes', 'nullable', 'string', 'max:32'],
            'creator.accent_color' => ['sometimes', 'nullable', 'string', 'max:32'],
            'creator.audience_size_estimate' => ['sometimes', 'nullable', 'integer', 'min:0', 'max:100000000'],
            'creator.location' => ['sometimes', 'nullable', 'string', 'max:120'],
            'creator.location_country_code' => ['sometimes', 'nullable', 'string', 'size:2'],
            'creator.goals' => ['sometimes', 'nullable', 'array', 'max:20'],
            'creator.goals.*' => ['string', 'max:80'],
            'creator.audience_countries' => ['sometimes', 'nullable', 'array', 'max:60'],
            'creator.audience_countries.*' => ['string', 'size:2'],
            'creator.prefer_remote' => ['sometimes', 'boolean'],
            'creator.social_links' => ['sometimes', 'nullable', 'array'],
            'creator.social_links.instagram' => ['sometimes', 'nullable', 'string', 'max:500'],
            'creator.social_links.youtube' => ['sometimes', 'nullable', 'string', 'max:500'],
            'creator.social_links.telegram' => ['sometimes', 'nullable', 'string', 'max:500'],
            'creator.social_links.linkedin' => ['sometimes', 'nullable', 'string', 'max:500'],
            'creator.social_links.twitter' => ['sometimes', 'nullable', 'string', 'max:500'],
            'creator.social_links.website' => ['sometimes', 'nullable', 'string', 'max:500'],
        ]);

        if ($request->user()->id === $user->id && isset($data['is_active']) && ! $data['is_active']) {
            return $this->error('FORBIDDEN', 'You cannot deactivate your own account.', 403);
        }

        // Disabling a creator / publisher needs a reason, and the user must have been sent
        // a "last warning" (mail + notification) before it.
        $isDisabling = isset($data['is_active']) && ! $data['is_active'] && (bool) $user->is_active;
        if ($isDisabling && ! $user->hasRole('admin')) {
            if (trim((string) ($data['reason'] ?? '')) === '') {
                return $this->error('REASON_REQUIRED', 'Enter the reason for disabling this account. The user will see it.', 422);
            }
            $blocker = $this->finalWarningBlocker($user, $request->boolean('skip_warning'));
            if ($blocker !== null) {
                return $this->error($blocker['code'], $blocker['message'], 409, $blocker['extra']);
            }
        }

        $wasActive = (bool) $user->is_active;
        $oldName = (string) $user->name;
        $reason = $data['reason'] ?? null;

        $userFields = collect($data)->only(['is_active', 'name'])->all();
        if ($userFields !== []) {
            $user->update($userFields);
        }

        $approvalChanged = false;
        if (
            isset($data['creator_approval_status'])
            && Schema::hasColumn('creators', 'approval_status')
            && $user->creator
        ) {
            $approvalChanged = $this->applyCreatorApproval(
                $user->creator,
                $data['creator_approval_status'],
                $request->user()->id,
                $reason,
            );
        }

        if (isset($data['creator']) && $user->creator) {
            $creatorPatch = [];
            $incoming = $data['creator'];

            if (array_key_exists('handle', $incoming)) {
                $handle = strtolower(trim((string) ($incoming['handle'] ?? '')));
                if ($handle === '') {
                    return $this->error('INVALID_HANDLE', 'Creator handle cannot be empty.', 422);
                }
                $taken = Creator::query()
                    ->where('handle', $handle)
                    ->where('id', '!=', $user->creator->id)
                    ->exists();
                if ($taken) {
                    return $this->error('HANDLE_TAKEN', 'That creator handle is already in use.', 422);
                }
                $creatorPatch['handle'] = $handle;
            }
            foreach (['bio', 'trust_tier', 'accent_color'] as $field) {
                if (array_key_exists($field, $incoming)) {
                    $creatorPatch[$field] = $incoming[$field];
                }
            }
            foreach (['location', 'location_country_code', 'goals', 'audience_countries', 'prefer_remote'] as $field) {
                if (array_key_exists($field, $incoming) && Schema::hasColumn('creators', $field)) {
                    $value = $incoming[$field];
                    if ($field === 'location_country_code' && is_string($value)) {
                        $value = strtoupper($value);
                    }
                    $creatorPatch[$field] = $value;
                }
            }
            if (array_key_exists('audience_size_estimate', $incoming)) {
                $creatorPatch['audience_size_estimate'] = $incoming['audience_size_estimate'];
            }
            if (array_key_exists('social_links', $incoming)) {
                $links = is_array($incoming['social_links']) ? $incoming['social_links'] : [];
                $cleaned = [];
                foreach ($links as $key => $value) {
                    $v = trim((string) $value);
                    if ($v !== '') {
                        $cleaned[(string) $key] = $v;
                    }
                }
                $creatorPatch['social_links'] = $cleaned;
            }

            if ($creatorPatch !== []) {
                if (isset($creatorPatch['trust_tier']) && Schema::hasColumn('creators', 'trust_tier_updated_at')) {
                    $creatorPatch['trust_tier_updated_at'] = now();
                }
                $user->creator->update($creatorPatch);
                $user->creator->refresh()->load('niches');
                // Admin profile edits can finish an incomplete creator and put them
                // in the approval queue (or pull them back out if fields were cleared).
                if (! $approvalChanged) {
                    $user->creator->syncApprovalQueueStatus();
                }
            }
        }

        if (isset($data['publisher']) && ($publisherModel = $user->publishers()->first())) {
            $patch = [];
            foreach (['display_name', 'country_code', 'network_type', 'social_url', 'website_url', 'integration_preference'] as $field) {
                if (array_key_exists($field, $data['publisher'])) {
                    $value = $data['publisher'][$field];
                    $patch[$field] = $field === 'country_code' && is_string($value) ? strtoupper($value) : $value;
                }
            }
            if ($patch !== []) {
                $publisherModel->update($patch);
            }
        }

        // Tell the user (in-app + email) about every change an admin makes to their account.
        // An approval / rejection already sends its own message, so no second one for the
        // activation it causes. Admins editing their own account are not notified.
        if ($request->user()->id !== $user->id) {
            $notifier = app(\App\Services\Auth\AccountApprovalNotifier::class);
            $nowActive = (bool) $user->fresh()->is_active;

            if (! $approvalChanged && $nowActive !== $wasActive) {
                $notifier->statusChanged($user, $nowActive ? 'activated' : 'disabled', ['reason' => $reason]);
            }
            // Account is enabled again: the old warning must not count for a future disable.
            if ($nowActive && ! $wasActive && Schema::hasColumn('users', 'final_warning_sent_at')) {
                $user->forceFill([
                    'final_warning_sent_at' => null,
                    'final_warning_reason' => null,
                    'final_warning_by' => null,
                ])->save();
            }
            if (isset($data['name']) && trim((string) $data['name']) !== trim($oldName)) {
                $notifier->statusChanged($user, 'name_changed', [
                    'old_name' => $oldName,
                    'new_name' => (string) $data['name'],
                ]);
            }
        }

        return $this->success($user->fresh()->load('roles:id,name', 'creator', 'employer'));
    }

    /**
     * Last warning before an account is disabled. Sends the user an email and an in-app
     * notification with the reason, and records it so the disable step can check for it.
     */
    public function finalWarning(Request $request, User $user): JsonResponse
    {
        $data = $request->validate([
            'reason' => ['required', 'string', 'min:5', 'max:500'],
        ]);

        if ($request->user()->id === $user->id) {
            return $this->error('FORBIDDEN', 'You cannot send a warning to your own account.', 403);
        }
        if ($user->hasRole('admin')) {
            return $this->error('FORBIDDEN', 'Admin accounts cannot be warned. Use another process for admins.', 403);
        }
        if (Schema::hasColumn('users', 'deleted_at') && $user->deleted_at) {
            return $this->error('ALREADY_DELETED', 'This account is already deleted.', 409);
        }
        if (! $user->is_active) {
            return $this->error('ALREADY_DISABLED', 'This account is already disabled.', 409);
        }
        if (! Schema::hasColumn('users', 'final_warning_sent_at')) {
            return $this->error('MIGRATION_MISSING', 'Run php artisan migrate to enable final warnings.', 500);
        }

        $reason = trim($data['reason']);
        $graceHours = max(0, (int) config('upclift.final_warning.min_hours', 24));

        $user->forceFill([
            'final_warning_sent_at' => now(),
            'final_warning_reason' => $reason,
            'final_warning_by' => $request->user()->id,
        ])->save();

        app(\App\Services\Auth\AccountApprovalNotifier::class)->statusChanged($user, 'final_warning', [
            'reason' => $reason,
            'grace_hours' => $graceHours,
        ]);

        return $this->success([
            'message' => 'Final warning sent by email and notification.',
            'id' => $user->id,
            'final_warning_sent_at' => $user->final_warning_sent_at?->toIso8601String(),
            'can_disable_after' => $user->final_warning_sent_at?->copy()->addHours($graceHours)->toIso8601String(),
        ]);
    }

    /**
     * Returns null when the account may be disabled now, or the error to answer with.
     *
     * @return array{code: string, message: string, extra: array<string, mixed>}|null
     */
    private function finalWarningBlocker(User $user, bool $skipRequested): ?array
    {
        if (! config('upclift.final_warning.required', true)) {
            return null;
        }
        if ($skipRequested && config('upclift.final_warning.allow_skip', false)) {
            return null;
        }
        if (! Schema::hasColumn('users', 'final_warning_sent_at')) {
            return null;
        }

        $sentAt = $user->final_warning_sent_at;
        $validDays = max(1, (int) config('upclift.final_warning.valid_days', 30));

        if (! $sentAt || $sentAt->lt(now()->subDays($validDays))) {
            return [
                'code' => 'FINAL_WARNING_REQUIRED',
                'message' => 'Send the final warning first. The user gets a last warning by email and notification before the account can be disabled.',
                'extra' => ['warning' => ['needs_warning' => true]],
            ];
        }

        $graceHours = max(0, (int) config('upclift.final_warning.min_hours', 24));
        $earliest = $sentAt->copy()->addHours($graceHours);
        if ($earliest->isFuture()) {
            return [
                'code' => 'FINAL_WARNING_WAITING',
                'message' => 'The user was warned on '.$sentAt->format('d M Y H:i T').'. You can disable the account after '.$earliest->format('d M Y H:i T').' so they have time to respond. (Waiting time: '.$graceHours.' hours.)',
                // Nested on purpose: the frontend shows the first plain string in "details" instead of the message.
                'extra' => ['warning' => [
                    'needs_warning' => false,
                    'can_disable_after' => $earliest->toIso8601String(),
                ]],
            ];
        }

        return null;
    }

    /**
     * Admin deletes an account (anonymise + sign out; earnings history is kept).
     * Unpaid balances / active campaigns block it unless force=true.
     */
    public function destroy(Request $request, User $user, AccountDeletionService $deletion): JsonResponse
    {
        $data = $request->validate([
            'force' => ['sometimes', 'boolean'],
            'reason' => ['sometimes', 'nullable', 'string', 'max:500'],
        ]);

        if ($request->user()->id === $user->id) {
            return $this->error('FORBIDDEN', 'You cannot delete your own account.', 403);
        }
        if ($user->hasRole('admin')) {
            return $this->error('FORBIDDEN', 'Admin accounts cannot be deleted. Disable it instead.', 403);
        }
        if (Schema::hasColumn('users', 'deleted_at') && $user->deleted_at) {
            return $this->error('ALREADY_DELETED', 'This account is already deleted.', 409);
        }

        $blockers = $deletion->blockers($user);
        if ($blockers !== [] && ! $request->boolean('force')) {
            return $this->error(
                'ACCOUNT_HAS_OPEN_ITEMS',
                'This account has open items: '.implode(' ', $blockers),
                409,
                ['blockers' => $blockers, 'can_force' => true],
            );
        }

        $deletion->delete($user, $data['reason'] ?? 'Deleted by admin #'.$request->user()->id);

        return $this->success(['message' => 'Account deleted.', 'id' => $user->id]);
    }

    public function bulkApprove(Request $request): JsonResponse
    {
        if (! Schema::hasColumn('creators', 'approval_status')) {
            return $this->error('UNSUPPORTED', 'Creator approval is not available.', 422);
        }

        $data = $request->validate([
            'user_ids' => ['required', 'array', 'min:1', 'max:100'],
            'user_ids.*' => ['integer', 'exists:users,id'],
        ]);

        $adminId = (int) $request->user()->id;
        $users = User::query()
            ->with('creator')
            ->whereIn('id', $data['user_ids'])
            ->whereHas('creator')
            ->get();

        $approved = 0;
        $skipped = 0;
        foreach ($users as $user) {
            if (! $user->creator) {
                $skipped++;
                continue;
            }
            if (($user->creator->approval_status ?? '') === 'approved') {
                $skipped++;
                continue;
            }
            $this->applyCreatorApproval($user->creator, 'approved', $adminId);
            $approved++;
        }

        return $this->success([
            'approved' => $approved,
            'skipped' => $skipped,
            'requested' => count($data['user_ids']),
            'message' => "Approved {$approved} creator(s).",
        ]);
    }

    /** @return bool true when the approval status actually changed */
    private function applyCreatorApproval(Creator $creator, string $status, int $adminId, ?string $reason = null): bool
    {
        $previous = (string) ($creator->approval_status ?? 'pending');
        $wasApproved = $previous === 'approved';
        $payload = ['approval_status' => $status];
        if ($status === 'approved') {
            $payload['approved_at'] = now();
            $payload['approved_by'] = $adminId;
        } else {
            $payload['approved_at'] = null;
            $payload['approved_by'] = null;
        }
        $creator->fill($payload)->save();

        if ($creator->user && $status !== $previous) {
            $notifier = app(\App\Services\Auth\AccountApprovalNotifier::class);
            if ($status === 'approved') {
                $notifier->approved($creator->user, 'creator');
            } else {
                $notifier->statusChanged($creator->user, $status, ['reason' => $reason]);
            }
        }

        // Approved creators can sign in; rejected stay out of the portal.
        if ($creator->user) {
            if ($status === 'approved' && ! $creator->user->is_active) {
                $creator->user->update(['is_active' => true]);
            }
            if ($status === 'rejected' && $creator->user->is_active) {
                $creator->user->update(['is_active' => false]);
            }
        }

        return $status !== $previous;
    }
}
