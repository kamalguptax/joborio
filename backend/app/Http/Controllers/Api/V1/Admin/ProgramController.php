<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Controller;
use App\Models\AttributionEvent;
use App\Models\Creator;
use App\Models\EarningLedger;
use App\Models\Employer;
use App\Models\PostPromoteSubmission;
use App\Models\PpaApplication;
use App\Models\PprRegistration;
use App\Models\Program;
use App\Models\PublisherCampaignAssignment;
use App\Models\User;
use App\Services\Programs\ProgramService;
use App\Support\ApiResponse;
use App\Support\CampaignTypes;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Schema;
use Illuminate\Validation\Rule;

class ProgramController extends Controller
{
    use ApiResponse;

    public function __construct(private ProgramService $programs) {}

    public function index(Request $request): JsonResponse
    {
        $query = Program::query()
            ->with(['employer.user:id,avatar_path', 'listing'])
            ->latest();

        if (
            Schema::hasColumn('programs', 'promotion_type')
            && $request->filled('promotion_type')
            && CampaignTypes::isValid($request->string('promotion_type')->toString())
        ) {
            $query->where('promotion_type', $request->string('promotion_type')->toString());
        }

        // Listing filters: brand, pricing (PPC/PPR/PPE), company, course/other category.
        if ($request->filled('employer_id')) {
            $query->where('employer_id', (int) $request->input('employer_id'));
        }

        if ($request->filled('pricing_model')) {
            $pricing = strtolower(trim((string) $request->input('pricing_model')));
            if (in_array($pricing, ['ppc', 'ppr', 'ppa', 'ppe'], true)) {
                $query->where('pricing_model', $pricing);
            }
        }

        if ($company = trim((string) $request->input('company', ''))) {
            $like = '%'.$company.'%';
            $query->where(function ($inner) use ($like) {
                $inner->whereHas('listing', fn ($q) => $q->where('company_name', 'like', $like))
                    ->orWhereHas('employer', function ($q) use ($like) {
                        $q->where('company_name', 'like', $like)
                            ->orWhere('trading_name', 'like', $like);
                    });
            });
        }

        // category=job|course|tool|other (other = branding + post_promote + other)
        if ($category = strtolower(trim((string) $request->input('category', '')))) {
            if (Schema::hasColumn('programs', 'promotion_type')) {
                if ($category === 'other') {
                    $query->whereIn('promotion_type', ['other', 'branding', 'post_promote']);
                } elseif (in_array($category, ['job', 'course', 'tool'], true)) {
                    $query->where('promotion_type', $category);
                } elseif (CampaignTypes::isValid($category)) {
                    $query->where('promotion_type', $category);
                }
            }
        }

        if ($search = trim((string) $request->input('search', ''))) {
            $like = '%'.$search.'%';
            $query->where(function ($inner) use ($like) {
                $inner->where('title', 'like', $like)
                    ->orWhere('description', 'like', $like)
                    ->orWhereHas('listing', fn ($q) => $q->where('company_name', 'like', $like))
                    ->orWhereHas('employer', function ($q) use ($like) {
                        $q->where('company_name', 'like', $like)
                            ->orWhere('trading_name', 'like', $like);
                    });
            });
        }

        // Country filter: a 2-letter code, or ALL for worldwide campaigns (no country set).
        if ($country = strtoupper(trim((string) $request->input('country', '')))) {
            if ($country === 'ALL') {
                $worldwideIds = Program::query()
                    ->get(['id', 'target_countries'])
                    ->filter(fn ($p) => collect($p->target_countries ?? [])->filter()->isEmpty())
                    ->pluck('id');
                $query->whereIn('id', $worldwideIds);
            } elseif (preg_match('/^[A-Z]{2}$/', $country)) {
                $query->whereJsonContains('target_countries', $country);
            }
        }

        if ($status = strtolower(trim((string) $request->input('status', '')))) {
            if (preg_match('/^[a-z_]{3,32}$/', $status)) {
                $query->where('status', $status);
            }
        }

        $items = $query->paginate(50);

        return $this->success($items->items(), 200, [
            'current_page' => $items->currentPage(),
            'last_page' => $items->lastPage(),
            'total' => $items->total(),
            'promotion_types' => CampaignTypes::LABELS,
        ]);
    }

    /**
     * Which campaigns run in which country. A campaign with no target country is
     * worldwide (code ALL). Counts cover every campaign, not just one page.
     */
    public function countrySummary(): JsonResponse
    {
        $columns = ['id', 'employer_id', 'title', 'status', 'pricing_model', 'target_countries',
            'budget_total_usd', 'budget_spent_usd'];
        foreach (['promotion_type'] as $optional) {
            if (Schema::hasColumn('programs', $optional)) {
                $columns[] = $optional;
            }
        }

        $programs = Program::query()
            ->with(['employer:id,company_name,trading_name'])
            ->get($columns);

        $map = [];
        foreach ($programs as $p) {
            $codes = collect($p->target_countries ?? [])
                ->filter()
                ->map(fn ($c) => strtoupper(trim((string) $c)))
                ->unique()
                ->values();
            if ($codes->isEmpty()) {
                $codes = collect(['ALL']);
            }

            $status = (string) $p->status;
            foreach ($codes as $code) {
                $map[$code] ??= [
                    'code' => $code,
                    'total' => 0,
                    'running' => 0,
                    'paused' => 0,
                    'other' => 0,
                    'budget_total_usd' => 0.0,
                    'budget_spent_usd' => 0.0,
                    'campaigns' => [],
                ];
                $map[$code]['total']++;
                if ($status === 'active') {
                    $map[$code]['running']++;
                } elseif ($status === 'paused') {
                    $map[$code]['paused']++;
                } else {
                    $map[$code]['other']++;
                }
                $map[$code]['budget_total_usd'] += (float) $p->budget_total_usd;
                $map[$code]['budget_spent_usd'] += (float) $p->budget_spent_usd;
                $map[$code]['campaigns'][] = [
                    'id' => $p->id,
                    'title' => $p->title,
                    'status' => $status,
                    'pricing_model' => $p->pricing_model,
                    'brand' => $p->employer?->trading_name ?: $p->employer?->company_name,
                ];
            }
        }

        $countries = collect($map)->map(function (array $c) {
            // Running campaigns first, then the rest; cap the list to keep the payload small.
            usort($c['campaigns'], fn ($a, $b) => ($b['status'] === 'active') <=> ($a['status'] === 'active'));
            $c['campaigns'] = array_slice($c['campaigns'], 0, 60);
            $c['budget_total_usd'] = round($c['budget_total_usd'], 2);
            $c['budget_spent_usd'] = round($c['budget_spent_usd'], 2);

            return $c;
        })->sort(function (array $a, array $b) {
            return [$b['running'], $b['total']] <=> [$a['running'], $a['total']];
        })->values();

        return $this->success([
            'countries' => $countries,
            'running_total' => $programs->where('status', 'active')->count(),
            'campaigns_total' => $programs->count(),
        ]);
    }

    public function store(Request $request): JsonResponse
    {
        $data = $request->validate([
            'employer_id' => ['required', 'integer', 'exists:employers,id'],
            'wallet_topup_usd' => ['nullable', 'numeric', 'min:0', 'max:1000000'],
            'title' => ['required', 'string', 'max:255'],
            'description' => ['nullable', 'string'],
            'destination_url' => ['required', 'url', 'max:2000'],
            'company_name' => ['nullable', 'string', 'max:255'],
            'promotion_type' => ['required', Rule::in(CampaignTypes::IDS)],
            'pricing_model' => ['required', 'in:ppc,ppr,ppa,ppe'],
            'rate_usd' => ['required', 'numeric', 'min:0'],
            'budget_total_usd' => ['required', 'numeric', 'min:0'],
            'trial_without_ip' => ['sometimes', 'boolean'],
            'target_niche_ids' => ['nullable', 'array'],
            'target_niche_ids.*' => ['integer', 'exists:niches,id'],
            'target_countries' => ['nullable', 'array'],
            'target_countries.*' => ['string', 'size:2'],
            'country_code' => ['nullable', 'string', 'size:2'],
            'is_remote' => ['nullable', 'boolean'],
            'category' => ['nullable', 'string', 'max:120'],
            'post_url' => ['nullable', 'url', 'max:2000'],
            'engagement_actions' => ['nullable', 'array'],
            'engagement_actions.*' => ['string', Rule::in(CampaignTypes::ENGAGEMENT_ACTIONS)],
            'engage_brief' => ['nullable', 'string', 'max:2000'],
            'starts_at' => ['nullable', 'date'],
            'ends_at' => ['nullable', 'date', 'after:starts_at'],
            'lead_type' => ['nullable', Rule::in(CampaignTypes::LEAD_TYPES)],
            'required_fields' => ['nullable', 'array'],
            'required_fields.*' => ['string', Rule::in(CampaignTypes::REQUIRED_FIELD_OPTIONS)],
            'qualification_rules' => ['nullable', 'string', 'max:5000'],
            'auto_pause_on_budget' => ['sometimes', 'boolean'],
        ]);

        if (($data['promotion_type'] ?? null) === 'post_promote' || ($data['pricing_model'] ?? null) === 'ppe') {
            if (empty($data['post_url'])) {
                return $this->error('VALIDATION', 'Post promote (PPE) campaigns need the social post URL.', 422);
            }
            $data['pricing_model'] = 'ppe';
            $data['promotion_type'] = 'post_promote';
            $data['engagement_actions'] = $data['engagement_actions'] ?? CampaignTypes::ENGAGEMENT_ACTIONS;
        }

        if ($scheduleError = $this->scheduleValidationError($data['pricing_model'] ?? null, $data)) {
            return $this->error('VALIDATION', $scheduleError, 422);
        }

        $isTrial = (bool) ($data['trial_without_ip'] ?? false);
        if (! $isTrial && (float) $data['budget_total_usd'] < 10) {
            return $this->error('VALIDATION', 'Budget must be at least 10 for paid campaigns.', 422);
        }
        if (! $isTrial && (float) $data['rate_usd'] < 0.01) {
            return $this->error('VALIDATION', 'Rate must be at least 0.01 for paid campaigns.', 422);
        }

        $employer = Employer::query()->with('user:id,email,name')->findOrFail((int) $data['employer_id']);
        unset($data['employer_id']);

        if (empty($data['company_name'])) {
            $data['company_name'] = $employer->company_name
                ?: ($employer->trading_name ?? null)
                ?: $employer->user?->name;
        }

        $walletTopup = round((float) ($data['wallet_topup_usd'] ?? 0), 4);
        unset($data['wallet_topup_usd']);

        $data['source'] = 'manual';
        $data['force_active'] = true;
        $data['skip_billing_gate'] = true;

        $program = $this->programs->create($employer, $data);

        $wallet = null;
        if ($walletTopup > 0) {
            $wallet = $employer->creditPrepaid(
                $walletTopup,
                'Admin campaign launch top-up',
                'admin:'.$request->user()->id.':program:'.$program->id,
            );
        }

        return $this->success([
            'program' => $program->load(['employer', 'listing']),
            'wallet_credit_usd' => $walletTopup > 0 ? $walletTopup : null,
            'prepaid_balance_usd' => round((float) ($employer->fresh()?->prepaid_balance_usd ?? 0), 4),
            'ledger_entry' => $wallet,
        ], 201);
    }

    public function show(Program $program): JsonResponse
    {
        return $this->success([
            'program' => $program->load(['listing', 'employer.user:id,avatar_path']),
            'stats' => $this->campaignStats($program),
        ]);
    }

    /**
     * Numbers for the campaign detail drawer: who joined, traffic, results and money.
     * Every block is optional - a failing query must never stop the drawer from opening.
     *
     * @return array<string, mixed>
     */
    private function campaignStats(Program $program): array
    {
        $stats = [
            'creators_joined' => 0,
            'publishers_assigned' => 0,
            'communities_assigned' => 0,
            'events' => [],
            'registrations' => [],
            'applications' => [],
            'post_promote' => [],
            'earnings' => null,
            'top_creators' => [],
        ];

        $guard = function (callable $fn) {
            try {
                $fn();
            } catch (\Throwable $e) {
                report($e);
            }
        };

        $guard(function () use ($program, &$stats) {
            $stats['creators_joined'] = $program->creators()->wherePivot('status', 'active')->count();
        });

        $guard(function () use ($program, &$stats) {
            $rows = PublisherCampaignAssignment::query()
                ->where('program_id', $program->id)
                ->where('status', 'active')
                ->get(['publisher_id', 'community_id']);
            $stats['publishers_assigned'] = $rows->pluck('publisher_id')->filter()->unique()->count();
            $stats['communities_assigned'] = $rows->pluck('community_id')->filter()->unique()->count();
        });

        $listingId = $program->listing_id;

        if ($listingId) {
            $guard(function () use ($listingId, &$stats) {
                $stats['events'] = AttributionEvent::query()
                    ->where('listing_id', $listingId)
                    ->selectRaw("event_type, COUNT(*) as total, SUM(CASE WHEN is_counted = 1 THEN 1 ELSE 0 END) as counted, SUM(CASE WHEN fraud_status <> 'clean' THEN 1 ELSE 0 END) as flagged")
                    ->groupBy('event_type')
                    ->get()
                    ->map(fn ($r) => [
                        'type' => (string) $r->event_type,
                        'total' => (int) $r->total,
                        'counted' => (int) $r->counted,
                        'flagged' => (int) $r->flagged,
                    ])
                    ->values()
                    ->all();
            });

            $guard(function () use ($listingId, &$stats) {
                $stats['registrations'] = PprRegistration::query()
                    ->where('listing_id', $listingId)
                    ->selectRaw('status, COUNT(*) as c')
                    ->groupBy('status')
                    ->pluck('c', 'status')
                    ->map(fn ($c) => (int) $c)
                    ->all();
            });

            $guard(function () use ($listingId, &$stats) {
                $ledger = EarningLedger::query()
                    ->join('attribution_events', 'attribution_events.id', '=', 'earning_ledgers.attribution_event_id')
                    ->where('attribution_events.listing_id', $listingId);

                $row = (clone $ledger)
                    ->selectRaw('COUNT(earning_ledgers.id) as earning_count')
                    ->selectRaw('COALESCE(SUM(earning_ledgers.gross_usd), 0) as gross_usd')
                    ->selectRaw('COALESCE(SUM(earning_ledgers.platform_fee_usd), 0) as platform_fee_usd')
                    ->selectRaw('COALESCE(SUM(earning_ledgers.net_usd), 0) as net_usd')
                    ->selectRaw("COALESCE(SUM(CASE WHEN earning_ledgers.state = 'pending' THEN earning_ledgers.net_usd ELSE 0 END), 0) as pending_usd")
                    ->selectRaw("COALESCE(SUM(CASE WHEN earning_ledgers.state = 'approved' THEN earning_ledgers.net_usd ELSE 0 END), 0) as approved_usd")
                    ->selectRaw("COALESCE(SUM(CASE WHEN earning_ledgers.state = 'payable' THEN earning_ledgers.net_usd ELSE 0 END), 0) as payable_usd")
                    ->selectRaw("COALESCE(SUM(CASE WHEN earning_ledgers.state = 'paid' THEN earning_ledgers.net_usd ELSE 0 END), 0) as paid_usd")
                    ->first();

                $stats['earnings'] = [
                    'count' => (int) ($row->earning_count ?? 0),
                    'gross_usd' => round((float) ($row->gross_usd ?? 0), 4),
                    'platform_fee_usd' => round((float) ($row->platform_fee_usd ?? 0), 4),
                    'net_usd' => round((float) ($row->net_usd ?? 0), 4),
                    'pending_usd' => round((float) ($row->pending_usd ?? 0), 4),
                    'approved_usd' => round((float) ($row->approved_usd ?? 0), 4),
                    'payable_usd' => round((float) ($row->payable_usd ?? 0), 4),
                    'paid_usd' => round((float) ($row->paid_usd ?? 0), 4),
                ];

                $top = (clone $ledger)
                    ->selectRaw('earning_ledgers.creator_id as creator_id')
                    ->selectRaw('COUNT(earning_ledgers.id) as results')
                    ->selectRaw('COALESCE(SUM(earning_ledgers.net_usd), 0) as net_usd')
                    ->groupBy('earning_ledgers.creator_id')
                    ->orderByDesc('net_usd')
                    ->limit(5)
                    ->get();
                $handles = Creator::query()
                    ->whereIn('id', $top->pluck('creator_id')->all())
                    ->pluck('handle', 'id');
                $stats['top_creators'] = $top->map(fn ($r) => [
                    'creator_id' => (int) $r->creator_id,
                    'handle' => (string) ($handles[$r->creator_id] ?? ('#'.$r->creator_id)),
                    'results' => (int) $r->results,
                    'net_usd' => round((float) $r->net_usd, 4),
                ])->values()->all();
            });
        }

        $guard(function () use ($program, &$stats) {
            $stats['applications'] = PpaApplication::query()
                ->where('program_id', $program->id)
                ->selectRaw('status, COUNT(*) as c')
                ->groupBy('status')
                ->pluck('c', 'status')
                ->map(fn ($c) => (int) $c)
                ->all();
        });

        $guard(function () use ($program, &$stats) {
            $stats['post_promote'] = PostPromoteSubmission::query()
                ->where('program_id', $program->id)
                ->selectRaw('status, COUNT(*) as c')
                ->groupBy('status')
                ->pluck('c', 'status')
                ->map(fn ($c) => (int) $c)
                ->all();
        });

        return $stats;
    }

    public function update(Request $request, Program $program): JsonResponse
    {
        $data = $request->validate([
            'title' => ['sometimes', 'string', 'max:255'],
            'description' => ['nullable', 'string'],
            'destination_url' => ['sometimes', 'url', 'max:2000'],
            'company_name' => ['nullable', 'string', 'max:255'],
            'promotion_type' => ['sometimes', Rule::in(CampaignTypes::IDS)],
            'pricing_model' => ['sometimes', 'in:ppc,ppr,ppa,ppe'],
            'rate_usd' => ['sometimes', 'numeric', 'min:0'],
            'budget_total_usd' => ['sometimes', 'numeric', 'min:0'],
            'trial_without_ip' => ['sometimes', 'boolean'],
            'target_niche_ids' => ['nullable', 'array'],
            'target_niche_ids.*' => ['integer', 'exists:niches,id'],
            'target_countries' => ['nullable', 'array'],
            'target_countries.*' => ['string', 'size:2'],
            'country_code' => ['nullable', 'string', 'size:2'],
            'is_remote' => ['nullable', 'boolean'],
            'category' => ['nullable', 'string', 'max:120'],
            'post_url' => ['nullable', 'url', 'max:2000'],
            'engagement_actions' => ['nullable', 'array'],
            'engagement_actions.*' => ['string', Rule::in(CampaignTypes::ENGAGEMENT_ACTIONS)],
            'engage_brief' => ['nullable', 'string', 'max:2000'],
            'starts_at' => ['nullable', 'date'],
            'ends_at' => ['nullable', 'date', 'after:starts_at'],
            'lead_type' => ['nullable', Rule::in(CampaignTypes::LEAD_TYPES)],
            'required_fields' => ['nullable', 'array'],
            'required_fields.*' => ['string', Rule::in(CampaignTypes::REQUIRED_FIELD_OPTIONS)],
            'qualification_rules' => ['nullable', 'string', 'max:5000'],
            'auto_pause_on_budget' => ['sometimes', 'boolean'],
        ]);

        $promo = $data['promotion_type'] ?? $program->promotion_type;
        $pricing = $data['pricing_model'] ?? $program->pricing_model;
        if ($promo === 'post_promote' || $pricing === 'ppe') {
            $postUrl = $data['post_url'] ?? $program->post_url;
            if (empty($postUrl)) {
                return $this->error('VALIDATION', 'Post promote (PPE) campaigns need the social post URL.', 422);
            }
            $data['pricing_model'] = 'ppe';
            $data['promotion_type'] = 'post_promote';
            $data['post_url'] = $postUrl;
        }

        $schedulePayload = [
            'starts_at' => array_key_exists('starts_at', $data) ? $data['starts_at'] : $program->starts_at,
            'ends_at' => array_key_exists('ends_at', $data) ? $data['ends_at'] : $program->ends_at,
        ];
        if ($scheduleError = $this->scheduleValidationError($pricing, $schedulePayload)) {
            return $this->error('VALIDATION', $scheduleError, 422);
        }

        $isTrial = array_key_exists('trial_without_ip', $data)
            ? (bool) $data['trial_without_ip']
            : $program->isTrialWithoutIp();
        $budget = (float) ($data['budget_total_usd'] ?? $program->budget_total_usd);
        $rate = (float) ($data['rate_usd'] ?? $program->rate_usd);
        if (! $isTrial && $budget < 10) {
            return $this->error('VALIDATION', 'Budget must be at least 10 for paid campaigns.', 422);
        }
        if (! $isTrial && $rate < 0.01) {
            return $this->error('VALIDATION', 'Rate must be at least 0.01 for paid campaigns.', 422);
        }

        return $this->success([
            'program' => $this->programs->update($program, $data),
        ]);
    }

    private function scheduleValidationError(?string $pricingModel, array $data): ?string
    {
        if (! in_array((string) $pricingModel, ['ppc', 'ppr', 'ppa', 'ppe'], true)) {
            return null;
        }

        if (empty($data['starts_at']) || empty($data['ends_at'])) {
            return 'Campaigns need a start date and end date.';
        }

        if (strtotime((string) $data['ends_at']) <= strtotime((string) $data['starts_at'])) {
            return 'End date must be after the start date.';
        }

        return null;
    }

    public function exportLeads(Request $request, Program $program): \Symfony\Component\HttpFoundation\StreamedResponse
    {
        $format = strtolower($request->string('format', 'csv')->toString());
        if (! in_array($format, ['csv', 'xlsx', 'excel'], true)) {
            $format = 'csv';
        }

        $filename = 'campaign-'.$program->id.'-leads-'.now()->format('Ymd-His').'.csv';

        $rows = [];
        $rows[] = [
            'type', 'id', 'status', 'email', 'name', 'phone', 'creator_handle',
            'external_id', 'created_at', 'meta',
        ];

        $ppa = \App\Models\PpaApplication::query()
            ->where('program_id', $program->id)
            ->with(['creator:id,handle'])
            ->orderBy('id')
            ->get();

        foreach ($ppa as $app) {
            $meta = is_array($app->meta) ? $app->meta : [];
            $rows[] = [
                'application',
                $app->id,
                $app->status,
                $app->email ?? ($meta['email'] ?? ''),
                $meta['name'] ?? '',
                $meta['phone'] ?? '',
                $app->creator?->handle ?? '',
                $app->external_application_id ?? '',
                optional($app->created_at)?->toDateTimeString() ?? '',
                json_encode($meta),
            ];
        }

        if ($program->listing_id) {
            $regs = \App\Models\PprRegistration::query()
                ->where('listing_id', $program->listing_id)
                ->with(['creator:id,handle'])
                ->orderBy('id')
                ->get();
            foreach ($regs as $reg) {
                $meta = is_array($reg->meta) ? $reg->meta : [];
                $rows[] = [
                    'signup',
                    $reg->id,
                    $reg->status,
                    $reg->email ?? ($meta['email'] ?? ''),
                    $meta['name'] ?? '',
                    $meta['phone'] ?? '',
                    $reg->creator?->handle ?? '',
                    '',
                    optional($reg->created_at)?->toDateTimeString() ?? '',
                    json_encode($meta),
                ];
            }
        }

        return response()->streamDownload(function () use ($rows) {
            $out = fopen('php://output', 'w');
            foreach ($rows as $row) {
                fputcsv($out, $row);
            }
            fclose($out);
        }, $filename, [
            'Content-Type' => 'text/csv; charset=UTF-8',
        ]);
    }

    private function platformEmployer(User $admin): Employer
    {
        $existing = Employer::query()
            ->whereIn('company_name', ['Upclift Platform', 'Upclift Platform'])
            ->first();
        if ($existing) {
            return $existing;
        }

        if ($admin->employer) {
            return $admin->employer;
        }

        $any = Employer::query()->first();
        if ($any) {
            return $any;
        }

        return Employer::create([
            'user_id' => $admin->id,
            'company_name' => 'Upclift Platform',
            'website' => 'https://upclift.com',
            'country_code' => 'IN',
        ]);
    }

    public function activate(Program $program): JsonResponse
    {
        if (! in_array($program->status, ['pending_review', 'paused', 'budget_exhausted'], true)) {
            return $this->error('INVALID_STATE', 'Program cannot be activated.', 422);
        }

        if ($program->status === 'budget_exhausted' && $program->budgetRemaining() <= 0) {
            return $this->error(
                'BUDGET_EXHAUSTED',
                'Add budget before reactivating this campaign.',
                422,
            );
        }

        return $this->success(['program' => $this->programs->activate($program)]);
    }

    public function pause(Program $program): JsonResponse
    {
        if (! in_array($program->status, ['active', 'budget_exhausted'], true)) {
            return $this->error('INVALID_STATE', 'Only active programs can be paused.', 422);
        }

        return $this->success(['program' => $this->programs->pause($program)]);
    }
}