<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Controller;
use App\Models\AttributionEvent;
use App\Models\Creator;
use App\Models\EarningLedger;
use App\Models\MemberActivityEvent;
use App\Models\PprRegistration;
use App\Models\User;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

class AdminActivityController extends Controller
{
    use ApiResponse;

    /** Event types that count as a conversion (not a raw click). */
    private const CONVERSION_EVENT_TYPES = [
        'job_apply',
        'ppr',
        'ppa',
        'signup',
        'registration',
        'application',
        'conversion',
    ];

    public function index(Request $request): JsonResponse
    {
        $type = $request->string('type')->toString() ?: 'clicks';

        if ($type === 'signups') {
            return $this->signups($request);
        }

        if ($type === 'model') {
            return $this->modelRecords($request);
        }

        return $this->clicks($request);
    }

    private function clicks(Request $request): JsonResponse
    {
        $view = $request->string('view')->toString();
        if ($view === 'users') {
            return $this->clicksByUser($request);
        }
        if ($view === 'jobs') {
            return $this->clicksByJob($request);
        }
        if ($view === 'job_detail') {
            return $this->jobDetail($request);
        }
        if ($view === 'conversions') {
            return $this->conversions($request);
        }
        if ($view === 'publisher_clicks') {
            return $this->publisherClicks($request);
        }

        // creator_clicks (and plain clicks) = AttributionEvent rows attributed to creators.
        $query = AttributionEvent::query()
            ->with([
                'creator:id,handle,user_id',
                'creator.user:id,name,email,public_code',
                'creator.programs' => fn ($q) => $q
                    ->wherePivot('status', 'active')
                    ->select('programs.id', 'programs.title', 'programs.status', 'programs.promotion_type', 'programs.pricing_model'),
                'listing:id,title,company_name,type,category,program_id,destination_url',
                'listing.program:id,title,promotion_type,status,pricing_model,post_url',
                'trackingToken:id,token,creator_id,listing_id',
                'earning:id,attribution_event_id,net_usd,gross_usd,state,earning_type',
            ]);

        if ($request->filled('event_type')) {
            $query->where('event_type', $request->string('event_type')->toString());
        } else {
            $query->whereIn('event_type', ['click', 'job_view', 'job_apply']);
        }

        if ($request->filled('fraud_status')) {
            $query->where('fraud_status', $request->string('fraud_status')->toString());
        }

        if ($request->has('is_counted')) {
            $query->where('is_counted', $request->boolean('is_counted'));
        }

        if ($listingId = $request->integer('listing_id')) {
            $query->where('listing_id', $listingId);
        }

        if ($request->filled('program_id')) {
            $this->applyProgramIdFilter($query, $request->string('program_id')->toString());
        }

        if ($jobKey = trim($request->string('job_key')->toString())) {
            $this->applyJobKeyFilter($query, $jobKey);
        }

        if ($creatorId = $request->integer('creator_id')) {
            $query->where('creator_id', $creatorId);
        }

        if ($userId = $request->integer('user_id')) {
            $query->whereHas('creator', fn ($creator) => $creator->where('user_id', $userId));
        }

        if ($request->filled('date_from')) {
            $query->whereDate('created_at', '>=', $request->string('date_from')->toString());
        }

        if ($request->filled('date_to')) {
            $query->whereDate('created_at', '<=', $request->string('date_to')->toString());
        }

        if ($request->filled('earning')) {
            $earning = $request->string('earning')->toString();
            if ($earning === 'with') {
                $query->whereHas('earning');
            } elseif ($earning === 'without') {
                $query->whereDoesntHave('earning');
            } elseif (in_array($earning, ['pending', 'approved', 'payable', 'paid'], true)) {
                $query->whereHas('earning', fn ($q) => $q->where('state', $earning));
            }
        }

        if ($category = trim($request->string('category')->toString())) {
            $query->where(function ($inner) use ($category) {
                $inner->whereHas('listing', function ($listing) use ($category) {
                    $listing->where('type', $category)
                        ->orWhere('category', 'like', '%'.$category.'%')
                        ->orWhereHas('program', function ($program) use ($category) {
                            $program->where('promotion_type', $category)
                                ->orWhere('title', 'like', '%'.$category.'%');
                        });
                })
                    ->orWhere('meta->category', 'like', '%'.$category.'%')
                    ->orWhere('meta->source', 'like', '%'.$category.'%');
            });
        }

        if ($search = trim($request->string('search')->toString())) {
            $this->applySearch($query, $search);
        }

        $sort = $request->string('sort')->toString() ?: 'date_desc';
        if ($sort === 'earning_desc' || $sort === 'earning_asc') {
            $query->leftJoin('earning_ledgers', 'earning_ledgers.attribution_event_id', '=', 'attribution_events.id')
                ->select('attribution_events.*')
                ->orderBy('earning_ledgers.net_usd', $sort === 'earning_asc' ? 'asc' : 'desc')
                ->orderByDesc('attribution_events.created_at');
        } elseif ($sort === 'date_asc') {
            $query->orderBy('created_at');
        } else {
            $query->orderByDesc('created_at');
        }

        $rows = $query->paginate(min((int) $request->input('per_page', 40), 100));
        $items = collect($rows->items())->map(fn (AttributionEvent $event) => $this->presentClick($event))->all();

        return $this->success($items, 200, [
            'type' => 'clicks',
            'partner' => 'creator',
            'current_page' => $rows->currentPage(),
            'last_page' => $rows->lastPage(),
            'total' => $rows->total(),
        ]);
    }

    /**
     * Full conversion records (apply / PPR / PPA / ledger-backed), not a creator list.
     */
    private function conversions(Request $request): JsonResponse
    {
        $partner = strtolower(trim((string) $request->input('partner', 'all')));
        if (! in_array($partner, ['all', 'creator', 'publisher'], true)) {
            $partner = 'all';
        }

        if ($partner === 'publisher') {
            return $this->publisherConversions($request);
        }

        $query = AttributionEvent::query()
            ->with([
                'creator:id,handle,user_id',
                'creator.user:id,name,email,public_code',
                'listing:id,title,company_name,type,category,program_id,destination_url',
                'listing.program:id,title,promotion_type,status,pricing_model,post_url',
                'trackingToken:id,token,creator_id,listing_id',
                'earning:id,attribution_event_id,net_usd,gross_usd,state,earning_type',
            ])
            ->where(function ($inner) {
                $inner->whereIn('event_type', self::CONVERSION_EVENT_TYPES)
                    ->orWhereHas('earning');
            });

        if ($partner === 'creator') {
            // Creator conversions only — exclude pure publisher member-activity rows (separate view).
            $query->whereNotNull('creator_id');
        }

        if ($request->filled('fraud_status')) {
            $query->where('fraud_status', $request->string('fraud_status')->toString());
        }
        if ($request->filled('date_from')) {
            $query->whereDate('created_at', '>=', $request->string('date_from')->toString());
        }
        if ($request->filled('date_to')) {
            $query->whereDate('created_at', '<=', $request->string('date_to')->toString());
        }
        if ($request->filled('earning')) {
            $earning = $request->string('earning')->toString();
            if ($earning === 'with') {
                $query->whereHas('earning');
            } elseif ($earning === 'without') {
                $query->whereDoesntHave('earning');
            } elseif (in_array($earning, ['pending', 'approved', 'payable', 'paid'], true)) {
                $query->whereHas('earning', fn ($q) => $q->where('state', $earning));
            }
        }
        if ($category = trim($request->string('category')->toString())) {
            $query->where(function ($inner) use ($category) {
                $inner->whereHas('listing', function ($listing) use ($category) {
                    $listing->where('type', $category)
                        ->orWhere('category', 'like', '%'.$category.'%')
                        ->orWhereHas('program', function ($program) use ($category) {
                            $program->where('promotion_type', $category)
                                ->orWhere('title', 'like', '%'.$category.'%');
                        });
                })->orWhere('meta->category', 'like', '%'.$category.'%');
            });
        }
        if ($search = trim($request->string('search')->toString())) {
            $this->applySearch($query, $search);
        }

        $sort = $request->string('sort')->toString() ?: 'date_desc';
        if ($sort === 'earning_desc' || $sort === 'earning_asc') {
            $query->leftJoin('earning_ledgers', 'earning_ledgers.attribution_event_id', '=', 'attribution_events.id')
                ->select('attribution_events.*')
                ->orderBy('earning_ledgers.net_usd', $sort === 'earning_asc' ? 'asc' : 'desc')
                ->orderByDesc('attribution_events.created_at');
        } elseif ($sort === 'date_asc') {
            $query->orderBy('created_at');
        } else {
            $query->orderByDesc('created_at');
        }

        $rows = $query->paginate(min((int) $request->input('per_page', 40), 100));
        $items = collect($rows->items())
            ->map(fn (AttributionEvent $event) => $this->presentConversion($event))
            ->all();

        return $this->success($items, 200, [
            'type' => 'conversions',
            'partner' => $partner,
            'current_page' => $rows->currentPage(),
            'last_page' => $rows->lastPage(),
            'total' => $rows->total(),
        ]);
    }

    /**
     * Publisher / network-member click stream (member_activity_events).
     */
    private function publisherClicks(Request $request): JsonResponse
    {
        $query = MemberActivityEvent::query()
            ->with([
                'publisher:id,code,display_name,username,status',
                'networkMember:id,user_id,publisher_id,status,display_name',
                'networkMember.user:id,name,email,public_code',
            ])
            ->whereIn('activity_type', ['click', 'click_valid'])
            ->orderByDesc('occurred_at')
            ->orderByDesc('id');

        if ($request->filled('date_from')) {
            $query->whereDate('occurred_at', '>=', $request->string('date_from')->toString());
        }
        if ($request->filled('date_to')) {
            $query->whereDate('occurred_at', '<=', $request->string('date_to')->toString());
        }
        if ($search = trim($request->string('search')->toString())) {
            $like = '%'.$search.'%';
            $query->where(function ($inner) use ($like, $search) {
                $inner->where('tracking_id', 'like', $like)
                    ->orWhere('meta->title', 'like', $like)
                    ->orWhere('meta->destination', 'like', $like)
                    ->orWhere('meta->ip_address', 'like', $like)
                    ->orWhere('meta->reference_id', 'like', $like)
                    ->orWhereHas('publisher', function ($p) use ($like) {
                        $p->where('display_name', 'like', $like)
                            ->orWhere('username', 'like', $like)
                            ->orWhere('code', 'like', $like);
                    })
                    ->orWhereHas('networkMember', function ($m) use ($like) {
                        $m->where('display_name', 'like', $like)
                            ->orWhereHas('user', fn ($u) => $u->where('name', 'like', $like)->orWhere('email', 'like', $like));
                    });
                if (ctype_digit($search)) {
                    $inner->orWhere('id', (int) $search)
                        ->orWhere('publisher_id', (int) $search);
                }
            });
        }

        $rows = $query->paginate(min((int) $request->input('per_page', 40), 100));
        $items = collect($rows->items())
            ->map(fn (MemberActivityEvent $row) => $this->presentPublisherActivity($row))
            ->all();

        return $this->success($items, 200, [
            'type' => 'publisher_clicks',
            'partner' => 'publisher',
            'current_page' => $rows->currentPage(),
            'last_page' => $rows->lastPage(),
            'total' => $rows->total(),
        ]);
    }

    private function publisherConversions(Request $request): JsonResponse
    {
        $query = MemberActivityEvent::query()
            ->with([
                'publisher:id,code,display_name,username,status',
                'networkMember:id,user_id,publisher_id,status,display_name',
                'networkMember.user:id,name,email,public_code',
            ])
            ->whereIn('activity_type', [
                'signup',
                'application',
                'lead',
                'conversion',
                'action_approved',
                'action_pending',
                'action_rejected',
            ])
            ->orderByDesc('occurred_at')
            ->orderByDesc('id');

        if ($request->filled('date_from')) {
            $query->whereDate('occurred_at', '>=', $request->string('date_from')->toString());
        }
        if ($request->filled('date_to')) {
            $query->whereDate('occurred_at', '<=', $request->string('date_to')->toString());
        }
        if ($search = trim($request->string('search')->toString())) {
            $like = '%'.$search.'%';
            $query->where(function ($inner) use ($like) {
                $inner->where('tracking_id', 'like', $like)
                    ->orWhere('meta->title', 'like', $like)
                    ->orWhereHas('publisher', function ($p) use ($like) {
                        $p->where('display_name', 'like', $like)
                            ->orWhere('username', 'like', $like)
                            ->orWhere('code', 'like', $like);
                    });
            });
        }

        $rows = $query->paginate(min((int) $request->input('per_page', 40), 100));
        $items = collect($rows->items())
            ->map(fn (MemberActivityEvent $row) => $this->presentPublisherActivity($row, true))
            ->all();

        return $this->success($items, 200, [
            'type' => 'conversions',
            'partner' => 'publisher',
            'current_page' => $rows->currentPage(),
            'last_page' => $rows->lastPage(),
            'total' => $rows->total(),
        ]);
    }

    /**
     * Aggregate conversions by job / campaign (listing or XML reference), not by creator.
     */
    private function clicksByJob(Request $request): JsonResponse
    {
        $jobKeySql = $this->jobKeySql('attribution_events');

        // Inner query materializes job_key as a column so outer GROUP BY
        // satisfies MySQL ONLY_FULL_GROUP_BY (1055).
        $inner = AttributionEvent::query()
            ->from('attribution_events')
            ->leftJoin('listings', 'listings.id', '=', 'attribution_events.listing_id')
            ->leftJoin('programs', 'programs.id', '=', 'listings.program_id')
            ->leftJoin('earning_ledgers', 'earning_ledgers.attribution_event_id', '=', 'attribution_events.id')
            ->whereIn('attribution_events.event_type', ['click', 'job_view', 'job_apply']);

        if ($request->filled('date_from')) {
            $inner->whereDate('attribution_events.created_at', '>=', $request->string('date_from')->toString());
        }
        if ($request->filled('date_to')) {
            $inner->whereDate('attribution_events.created_at', '<=', $request->string('date_to')->toString());
        }
        if ($request->filled('fraud_status')) {
            $inner->where('attribution_events.fraud_status', $request->string('fraud_status')->toString());
        }
        if ($category = trim($request->string('category')->toString())) {
            $inner->where(function ($q) use ($category) {
                $q->where('listings.type', $category)
                    ->orWhere('listings.category', 'like', '%'.$category.'%')
                    ->orWhere('programs.promotion_type', $category)
                    ->orWhere('programs.title', 'like', '%'.$category.'%')
                    ->orWhere('attribution_events.meta->category', 'like', '%'.$category.'%');
            });
        }
        if ($search = trim($request->string('search')->toString())) {
            $like = '%'.$search.'%';
            $inner->where(function ($q) use ($like) {
                $q->where('listings.title', 'like', $like)
                    ->orWhere('listings.company_name', 'like', $like)
                    ->orWhere('programs.title', 'like', $like)
                    ->orWhere('attribution_events.meta->title', 'like', $like)
                    ->orWhere('attribution_events.meta->reference_id', 'like', $like)
                    ->orWhere('attribution_events.meta->company', 'like', $like);
            });
        }

        if ($creatorId = $request->integer('creator_id')) {
            $inner->where('attribution_events.creator_id', $creatorId);
        }

        if ($userId = $request->integer('user_id')) {
            $inner->whereExists(function ($q) use ($userId) {
                $q->selectRaw('1')
                    ->from('creators')
                    ->whereColumn('creators.id', 'attribution_events.creator_id')
                    ->where('creators.user_id', $userId);
            });
        }

        if ($request->filled('program_id')) {
            $programId = trim($request->string('program_id')->toString());
            if ($programId === 'organic') {
                $inner->whereNull('listings.program_id');
            } elseif ((int) $programId > 0) {
                $inner->where('listings.program_id', (int) $programId);
            }
        }

        $inner
            ->selectRaw("{$jobKeySql} as job_key")
            ->selectRaw('attribution_events.id as event_id')
            ->selectRaw('attribution_events.listing_id as listing_id')
            ->selectRaw('listings.program_id as program_id')
            ->selectRaw('COALESCE(listings.title, JSON_UNQUOTE(JSON_EXTRACT(attribution_events.meta, \'$.title\')), \'Job\') as job_title')
            ->selectRaw('COALESCE(listings.company_name, JSON_UNQUOTE(JSON_EXTRACT(attribution_events.meta, \'$.company\'))) as company_name')
            ->selectRaw('programs.title as program_title')
            ->selectRaw('programs.promotion_type as promotion_type')
            ->selectRaw('programs.pricing_model as pricing_model')
            ->selectRaw('COALESCE(programs.promotion_type, listings.type, listings.category, JSON_UNQUOTE(JSON_EXTRACT(attribution_events.meta, \'$.category\'))) as work_category')
            ->selectRaw('attribution_events.is_counted as is_counted')
            ->selectRaw('attribution_events.fraud_status as fraud_status')
            ->selectRaw('attribution_events.event_type as event_type')
            ->selectRaw('attribution_events.creator_id as creator_id')
            ->selectRaw('earning_ledgers.net_usd as net_usd')
            ->selectRaw('earning_ledgers.gross_usd as gross_usd')
            ->selectRaw('attribution_events.created_at as created_at');

        $all = DB::query()
            ->fromSub($inner, 'job_rows')
            ->selectRaw('job_key')
            ->selectRaw('MAX(listing_id) as listing_id')
            ->selectRaw('MAX(program_id) as program_id')
            ->selectRaw('MAX(job_title) as job_title')
            ->selectRaw('MAX(company_name) as company_name')
            ->selectRaw('MAX(program_title) as campaign_title')
            ->selectRaw('MAX(promotion_type) as promotion_type')
            ->selectRaw('MAX(pricing_model) as pricing_model')
            ->selectRaw('MAX(work_category) as work_category')
            ->selectRaw('COUNT(DISTINCT event_id) as clicks')
            ->selectRaw('COUNT(DISTINCT CASE WHEN is_counted THEN event_id END) as counted_clicks')
            ->selectRaw("COUNT(DISTINCT CASE WHEN fraud_status = 'dedup' THEN event_id END) as duplicate_clicks")
            ->selectRaw("COUNT(DISTINCT CASE WHEN event_type IN ('job_apply','ppr','ppa') THEN event_id END) as conversions")
            ->selectRaw('COUNT(DISTINCT creator_id) as creators')
            ->selectRaw('COALESCE(SUM(net_usd), 0) as earned_usd')
            ->selectRaw('COALESCE(SUM(gross_usd), 0) as gross_usd')
            ->selectRaw('MAX(created_at) as last_click_at')
            ->groupBy('job_key')
            ->orderByDesc('clicks')
            ->get();

        $total = $all->count();
        $page = max(1, (int) $request->input('page', 1));
        $perPage = min(max(1, (int) $request->input('per_page', 40)), 2000);
        $slice = $all->slice(($page - 1) * $perPage, $perPage)->values()->map(function ($row) {
            $clicks = (int) $row->clicks;
            $conversions = (int) $row->conversions;
            $convRate = $clicks > 0 ? round(($conversions / $clicks) * 100, 1) : 0.0;

            return [
                'job_key' => (string) $row->job_key,
                'listing_id' => $row->listing_id ? (int) $row->listing_id : null,
                'program_id' => $row->program_id ? (int) $row->program_id : null,
                'job_title' => (string) ($row->job_title ?: 'Job'),
                'company_name' => $row->company_name ? (string) $row->company_name : null,
                'campaign_title' => (string) ($row->campaign_title ?: 'Organic / XML'),
                'promotion_type' => $row->promotion_type ? (string) $row->promotion_type : null,
                'pricing_model' => $row->pricing_model ? (string) $row->pricing_model : null,
                'work_category' => $row->work_category ? (string) $row->work_category : null,
                'clicks' => $clicks,
                'counted_clicks' => (int) $row->counted_clicks,
                'duplicate_clicks' => (int) $row->duplicate_clicks,
                'conversions' => $conversions,
                'conversion_rate' => $convRate,
                'creators' => (int) $row->creators,
                'earned_usd' => round((float) $row->earned_usd, 4),
                'gross_usd' => round((float) $row->gross_usd, 4),
                'last_click_at' => $row->last_click_at
                    ? (string) $row->last_click_at
                    : null,
            ];
        });

        return $this->success($slice, 200, [
            'type' => 'jobs',
            'current_page' => $page,
            'last_page' => max(1, (int) ceil($total / $perPage)),
            'total' => $total,
        ]);
    }

    /**
     * One job/campaign: totals + who drove the traffic (by creator).
     */
    private function jobDetail(Request $request): JsonResponse
    {
        $jobKey = trim($request->string('job_key')->toString());
        $listingId = $request->integer('listing_id');
        if ($jobKey === '' && ! $listingId) {
            return $this->error('VALIDATION', 'job_key or listing_id is required.', 422);
        }
        if ($jobKey === '' && $listingId) {
            $jobKey = 'l:'.$listingId;
        }

        $base = AttributionEvent::query()
            ->from('attribution_events')
            ->leftJoin('listings', 'listings.id', '=', 'attribution_events.listing_id')
            ->leftJoin('programs', 'programs.id', '=', 'listings.program_id')
            ->leftJoin('earning_ledgers', 'earning_ledgers.attribution_event_id', '=', 'attribution_events.id')
            ->whereIn('attribution_events.event_type', ['click', 'job_view', 'job_apply']);

        $this->applyJobKeyFilter($base, $jobKey);

        if ($request->filled('date_from')) {
            $base->whereDate('attribution_events.created_at', '>=', $request->string('date_from')->toString());
        }
        if ($request->filled('date_to')) {
            $base->whereDate('attribution_events.created_at', '<=', $request->string('date_to')->toString());
        }

        $summary = (clone $base)
            ->selectRaw('MAX(attribution_events.listing_id) as listing_id')
            ->selectRaw('MAX(listings.program_id) as program_id')
            ->selectRaw('MAX(COALESCE(listings.title, JSON_UNQUOTE(JSON_EXTRACT(attribution_events.meta, \'$.title\')), \'Job\')) as job_title')
            ->selectRaw('MAX(COALESCE(listings.company_name, JSON_UNQUOTE(JSON_EXTRACT(attribution_events.meta, \'$.company\')))) as company_name')
            ->selectRaw('MAX(COALESCE(programs.title, CASE WHEN listings.program_id IS NULL THEN \'Organic / XML\' ELSE NULL END)) as campaign_title')
            ->selectRaw('MAX(programs.promotion_type) as promotion_type')
            ->selectRaw('MAX(programs.pricing_model) as pricing_model')
            ->selectRaw('MAX(COALESCE(programs.promotion_type, listings.type, listings.category)) as work_category')
            ->selectRaw('COUNT(DISTINCT attribution_events.id) as clicks')
            ->selectRaw('COUNT(DISTINCT CASE WHEN attribution_events.is_counted THEN attribution_events.id END) as counted_clicks')
            ->selectRaw("COUNT(DISTINCT CASE WHEN attribution_events.fraud_status = 'dedup' THEN attribution_events.id END) as duplicate_clicks")
            ->selectRaw("COUNT(DISTINCT CASE WHEN attribution_events.event_type IN ('job_apply','ppr','ppa') THEN attribution_events.id END) as conversions")
            ->selectRaw('COUNT(DISTINCT attribution_events.creator_id) as creators')
            ->selectRaw('COALESCE(SUM(earning_ledgers.net_usd), 0) as earned_usd')
            ->selectRaw('COALESCE(SUM(earning_ledgers.gross_usd), 0) as gross_usd')
            ->selectRaw('MAX(attribution_events.created_at) as last_click_at')
            ->first();

        $clicks = (int) ($summary->clicks ?? 0);
        $conversions = (int) ($summary->conversions ?? 0);

        $byCreator = (clone $base)
            ->whereNotNull('attribution_events.creator_id')
            ->selectRaw('attribution_events.creator_id')
            ->selectRaw('COUNT(DISTINCT attribution_events.id) as clicks')
            ->selectRaw('COUNT(DISTINCT CASE WHEN attribution_events.is_counted THEN attribution_events.id END) as counted_clicks')
            ->selectRaw("COUNT(DISTINCT CASE WHEN attribution_events.event_type IN ('job_apply','ppr','ppa') THEN attribution_events.id END) as conversions")
            ->selectRaw('COALESCE(SUM(earning_ledgers.net_usd), 0) as earned_usd')
            ->selectRaw('MAX(attribution_events.created_at) as last_click_at')
            ->groupBy('attribution_events.creator_id')
            ->orderByDesc('clicks')
            ->limit(100)
            ->get();

        $creators = Creator::query()
            ->with('user:id,name,email,public_code')
            ->whereIn('id', $byCreator->pluck('creator_id')->all())
            ->get(['id', 'handle', 'user_id'])
            ->keyBy('id');

        $byCreatorOut = $byCreator->map(function ($row) use ($creators) {
            $creator = $creators->get((int) $row->creator_id);
            $user = $creator?->user;
            $cClicks = (int) $row->clicks;
            $cConv = (int) $row->conversions;

            return [
                'creator_id' => (int) $row->creator_id,
                'user_id' => $user?->id,
                'creator_name' => $user?->name,
                'creator_email' => $user?->email,
                'creator_handle' => $creator?->handle,
                'public_code' => $user?->public_code ?: ($user ? User::codeForId((int) $user->id) : null),
                'clicks' => $cClicks,
                'counted_clicks' => (int) $row->counted_clicks,
                'conversions' => $cConv,
                'conversion_rate' => $cClicks > 0 ? round(($cConv / $cClicks) * 100, 1) : 0.0,
                'earned_usd' => round((float) $row->earned_usd, 4),
                'last_click_at' => $row->last_click_at ? (string) $row->last_click_at : null,
            ];
        })->values();

        // Every click / apply for this job (newest first) so admins see full activity.
        $eventRows = (clone $base)
            ->leftJoin('creators', 'creators.id', '=', 'attribution_events.creator_id')
            ->leftJoin('users', 'users.id', '=', 'creators.user_id')
            ->orderByDesc('attribution_events.created_at')
            ->limit(100)
            ->get([
                'attribution_events.id',
                'attribution_events.event_type',
                'attribution_events.is_counted',
                'attribution_events.fraud_status',
                'attribution_events.ip_address',
                'attribution_events.created_at',
                'attribution_events.creator_id',
                'attribution_events.meta',
                'earning_ledgers.net_usd as earning_net_usd',
                'earning_ledgers.state as earning_state',
                'earning_ledgers.earning_type',
                'creators.handle as creator_handle',
                'users.id as user_id',
                'users.name as creator_name',
                'users.email as creator_email',
            ]);

        $recentEvents = $eventRows->map(function ($row) {
            $meta = [];
            if (is_string($row->meta ?? null)) {
                $decoded = json_decode($row->meta, true);
                $meta = is_array($decoded) ? $decoded : [];
            } elseif (is_array($row->meta ?? null)) {
                $meta = $row->meta;
            }

            return [
                'id' => (int) $row->id,
                'event_type' => (string) $row->event_type,
                'is_counted' => (bool) $row->is_counted,
                'fraud_status' => $row->fraud_status ? (string) $row->fraud_status : null,
                'ip_address' => $row->ip_address ? (string) $row->ip_address : null,
                'created_at' => $row->created_at ? (string) $row->created_at : null,
                'creator_id' => $row->creator_id ? (int) $row->creator_id : null,
                'user_id' => $row->user_id ? (int) $row->user_id : null,
                'creator_name' => $row->creator_name ? (string) $row->creator_name : null,
                'creator_email' => $row->creator_email ? (string) $row->creator_email : null,
                'creator_handle' => $row->creator_handle ? (string) $row->creator_handle : null,
                'earning_net_usd' => $row->earning_net_usd !== null ? round((float) $row->earning_net_usd, 4) : null,
                'earning_state' => $row->earning_state ? (string) $row->earning_state : null,
                'earning_type' => $row->earning_type ? (string) $row->earning_type : null,
                'reference_id' => isset($meta['reference_id']) ? (string) $meta['reference_id'] : null,
            ];
        })->values()->all();

        return $this->success([
            'job_key' => $jobKey,
            'listing_id' => $summary?->listing_id ? (int) $summary->listing_id : null,
            'program_id' => $summary?->program_id ? (int) $summary->program_id : null,
            'job_title' => (string) ($summary?->job_title ?: 'Job'),
            'company_name' => $summary?->company_name ? (string) $summary->company_name : null,
            'campaign_title' => (string) ($summary?->campaign_title ?: 'Organic / XML'),
            'promotion_type' => $summary?->promotion_type ? (string) $summary->promotion_type : null,
            'pricing_model' => $summary?->pricing_model ? (string) $summary->pricing_model : null,
            'work_category' => $summary?->work_category ? (string) $summary->work_category : null,
            'clicks' => $clicks,
            'counted_clicks' => (int) ($summary?->counted_clicks ?? 0),
            'duplicate_clicks' => (int) ($summary?->duplicate_clicks ?? 0),
            'conversions' => $conversions,
            'conversion_rate' => $clicks > 0 ? round(($conversions / $clicks) * 100, 1) : 0.0,
            'creators' => (int) ($summary?->creators ?? 0),
            'earned_usd' => round((float) ($summary?->earned_usd ?? 0), 4),
            'gross_usd' => round((float) ($summary?->gross_usd ?? 0), 4),
            'last_click_at' => $summary?->last_click_at ? (string) $summary->last_click_at : null,
            'by_creator' => $byCreatorOut,
            'recent_events' => $recentEvents,
        ]);
    }

    private function jobKeySql(string $alias = 'attribution_events'): string
    {
        // Prefer marketplace listing id, then title+company (merge same XML jobs),
        // then stable feed reference_id, then title alone.
        $title = "COALESCE(NULLIF(JSON_UNQUOTE(JSON_EXTRACT({$alias}.meta, '$.title')), ''), listings.title, 'unknown')";
        $company = "COALESCE(NULLIF(JSON_UNQUOTE(JSON_EXTRACT({$alias}.meta, '$.company')), ''), listings.company_name, '')";

        return "COALESCE("
            ."IF({$alias}.listing_id IS NOT NULL, CONCAT('l:', {$alias}.listing_id), NULL),"
            ."IF(NULLIF({$title}, 'unknown') IS NOT NULL AND NULLIF({$company}, '') IS NOT NULL,"
            ." CONCAT('tc:', LOWER({$title}), '|', LOWER({$company})), NULL),"
            ."IF(NULLIF(JSON_UNQUOTE(JSON_EXTRACT({$alias}.meta, '$.reference_id')), '') IS NOT NULL,"
            ." CONCAT('r:', JSON_UNQUOTE(JSON_EXTRACT({$alias}.meta, '$.reference_id'))), NULL),"
            ."CONCAT('t:', LOWER({$title}))"
            .')';
    }

    /**
     * @param  \Illuminate\Database\Eloquent\Builder<\App\Models\AttributionEvent>  $query
     */
    private function applyProgramIdFilter($query, string $programId): void
    {
        $programId = trim($programId);
        if ($programId === '' || $programId === 'all') {
            return;
        }

        if ($programId === 'organic') {
            $query->where(function ($inner) {
                $inner->whereDoesntHave('listing')
                    ->orWhereHas('listing', fn ($listing) => $listing->whereNull('program_id'));
            });

            return;
        }

        $id = (int) $programId;
        if ($id > 0) {
            $query->whereHas('listing', fn ($listing) => $listing->where('program_id', $id));
        }
    }

    /**
     * @param  \Illuminate\Database\Eloquent\Builder<\App\Models\AttributionEvent>  $query
     */
    private function applyJobKeyFilter($query, string $jobKey): void
    {
        if (str_starts_with($jobKey, 'l:')) {
            $id = (int) substr($jobKey, 2);
            $query->where('attribution_events.listing_id', $id);

            return;
        }
        if (str_starts_with($jobKey, 'tc:')) {
            $rest = substr($jobKey, 3);
            $parts = explode('|', $rest, 2);
            $title = strtolower(trim($parts[0] ?? ''));
            $company = strtolower(trim($parts[1] ?? ''));
            $query->whereNull('attribution_events.listing_id')
                ->whereRaw(
                    "LOWER(COALESCE(NULLIF(JSON_UNQUOTE(JSON_EXTRACT(attribution_events.meta, '$.title')), ''), listings.title, 'unknown')) = ?",
                    [$title],
                )
                ->whereRaw(
                    "LOWER(COALESCE(NULLIF(JSON_UNQUOTE(JSON_EXTRACT(attribution_events.meta, '$.company')), ''), listings.company_name, '')) = ?",
                    [$company],
                );

            return;
        }
        if (str_starts_with($jobKey, 'r:')) {
            $ref = substr($jobKey, 2);
            $query->where('attribution_events.meta->reference_id', $ref)
                ->whereNull('attribution_events.listing_id');

            return;
        }
        if (str_starts_with($jobKey, 't:')) {
            $title = strtolower(substr($jobKey, 2));
            $query->whereNull('attribution_events.listing_id')
                ->whereRaw(
                    "LOWER(COALESCE(NULLIF(JSON_UNQUOTE(JSON_EXTRACT(attribution_events.meta, '$.title')), ''), listings.title, 'unknown')) = ?",
                    [$title],
                );

            return;
        }

        $query->whereRaw($this->jobKeySql('attribution_events').' = ?', [$jobKey]);
    }

    private function clicksByUser(Request $request): JsonResponse
    {
        $query = AttributionEvent::query()
            ->whereIn('event_type', ['click', 'job_view', 'job_apply']);

        if ($request->filled('date_from')) {
            $query->whereDate('created_at', '>=', $request->string('date_from')->toString());
        }
        if ($request->filled('date_to')) {
            $query->whereDate('created_at', '<=', $request->string('date_to')->toString());
        }
        if ($search = trim($request->string('search')->toString())) {
            $this->applySearch($query, $search);
        }

        // Aggregate rows only (cheap). The creator / user / programs relations are loaded
        // below for the ONE page being returned, not for every creator in the table.
        $all = $query
            ->select('creator_id')
            ->selectRaw('COUNT(*) as clicks')
            ->selectRaw('SUM(CASE WHEN is_counted THEN 1 ELSE 0 END) as counted_clicks')
            ->selectRaw("SUM(CASE WHEN fraud_status = 'dedup' THEN 1 ELSE 0 END) as duplicate_clicks")
            ->selectRaw('MAX(created_at) as last_click_at')
            ->groupBy('creator_id')
            ->orderByDesc('clicks')
            ->get();

        $total = $all->count();
        $page = max(1, (int) $request->input('page', 1));
        $perPage = min(max(1, (int) $request->input('per_page', 40)), 100);
        $pageRows = $all->slice(($page - 1) * $perPage, $perPage)->values();
        $pageRows->load([
            'creator:id,handle,user_id',
            'creator.user:id,name,email,public_code',
            'creator.programs' => fn ($q) => $q->wherePivot('status', 'active')->select('programs.id', 'programs.title', 'programs.status', 'programs.promotion_type'),
        ]);

        $slice = $pageRows
            ->map(function ($row) {
                $user = $row->creator?->user;
                $campaigns = $row->creator?->programs?->map(fn ($p) => [
                    'id' => $p->id,
                    'title' => $p->title,
                    'promotion_type' => $p->promotion_type ?? null,
                    'status' => $p->status,
                ])->values()->all() ?? [];

                return [
                    'creator_id' => $row->creator_id,
                    'user_id' => $user?->id,
                    'creator_name' => $user?->name,
                    'creator_email' => $user?->email,
                    'creator_handle' => $row->creator?->handle,
                    'public_code' => $user?->public_code ?: ($user ? User::codeForId((int) $user->id) : null),
                    'clicks' => (int) $row->clicks,
                    'counted_clicks' => (int) $row->counted_clicks,
                    'duplicate_clicks' => (int) $row->duplicate_clicks,
                    'last_click_at' => $row->last_click_at,
                    'running_campaigns' => $campaigns,
                    'running_campaign_count' => count($campaigns),
                    'creator' => $row->creator,
                ];
            })
            ->values();

        return $this->success($slice, 200, [
            'type' => 'users',
            'current_page' => $page,
            'last_page' => max(1, (int) ceil($total / $perPage)),
            'total' => $total,
        ]);
    }


    /**
     * Records behind one pricing model (ppc | ppr | ppl | ppa | ppe) for one user,
     * in one common row shape so a single table can show any model.
     */
    private function modelRecords(Request $request): JsonResponse
    {
        $model = strtolower($request->string('model')->toString());
        $userId = $request->integer('user_id');
        $perPage = min((int) $request->input('per_page', 40), 100);
        $creatorIds = fn ($q) => $q->whereHas('creator', fn ($c) => $c->where('user_id', $userId));

        // Publisher accounts have no creator row: read their numbers from the publisher tables.
        if ($userId > 0 && in_array($model, ['ppc', 'ppr', 'ppl', 'ppa', 'ppe'], true)) {
            $owner = \App\Models\User::query()->find($userId);
            $publisher = $owner && ! $owner->creator ? $owner->publishers()->first() : null;
            if ($publisher) {
                [$rows, $meta] = app(\App\Services\Admin\PublisherAdminData::class)
                    ->records($publisher, $userId, 'activity', $model, $request->integer('page', 1), $perPage);

                return $this->success($rows, 200, $meta + ['type' => 'model', 'model' => $model]);
            }
        }

        if (! in_array($model, ['ppc', 'ppr', 'ppl', 'ppa', 'ppe'], true) || $userId <= 0) {
            return $this->success([], 200, ['type' => 'model', 'current_page' => 1, 'last_page' => 1, 'total' => 0]);
        }

        if ($model === 'ppr') {
            $paginator = $creatorIds(PprRegistration::query())
                ->with(['listing:id,title,company_name'])
                ->orderByDesc('created_at')
                ->paginate($perPage);
            $rows = collect($paginator->items())->map(fn ($r) => [
                'id' => $r->id,
                'title' => $r->listing?->title ?: 'Registration',
                'detail' => (string) $r->email,
                'status' => (string) $r->status,
                'amount_usd' => null,
                'created_at' => optional($r->created_at)?->toIso8601String(),
            ]);
        } elseif ($model === 'ppe') {
            $paginator = EarningLedger::query()
                ->whereHas('creator', fn ($c) => $c->where('user_id', $userId))
                ->where('earning_type', 'ppe')
                ->orderByDesc('id')
                ->paginate($perPage);
            $rows = collect($paginator->items())->map(fn ($r) => [
                'id' => $r->id,
                'title' => 'Post promote earning',
                'detail' => '',
                'status' => (string) $r->state,
                'amount_usd' => (float) $r->net_usd,
                'created_at' => optional($r->created_at)?->toIso8601String(),
            ]);
        } else {
            $query = $creatorIds(AttributionEvent::query())
                ->with(['listing:id,title,company_name', 'earning:id,attribution_event_id,net_usd,state'])
                ->orderByDesc('created_at');

            if ($model === 'ppc') {
                $query->verifiedClicks();
            } elseif ($model === 'ppl') {
                $query->whereIn('event_type', AdminUserController::LEAD_EVENT_TYPES);
            } else {
                $query->where('event_type', 'ppa');
            }

            $paginator = $query->paginate($perPage);
            $rows = collect($paginator->items())->map(function ($e) {
                $meta = is_array($e->meta) ? $e->meta : [];

                return [
                    'id' => $e->id,
                    'title' => $e->listing?->title ?: ($meta['title'] ?? 'Job'),
                    'detail' => (string) ($e->ip_address ?? ''),
                    'status' => $e->earning?->state ?: (string) ($e->fraud_status ?: $e->event_type),
                    'amount_usd' => $e->earning ? (float) $e->earning->net_usd : null,
                    'created_at' => optional($e->created_at)?->toIso8601String(),
                ];
            });
        }

        return $this->success($rows->values()->all(), 200, [
            'type' => 'model',
            'model' => $model,
            'current_page' => $paginator->currentPage(),
            'last_page' => $paginator->lastPage(),
            'total' => $paginator->total(),
        ]);
    }

    private function signups(Request $request): JsonResponse
    {
        $query = PprRegistration::query()
            ->with([
                'creator:id,handle,user_id',
                'creator.user:id,name,email,public_code',
                'listing:id,title,company_name',
            ])
            ->orderByDesc('created_at');

        // Only this user's registrations when a user is given (was returning everyone's).
        if ($userId = $request->integer('user_id')) {
            $query->whereHas('creator', fn ($creator) => $creator->where('user_id', $userId));
        }

        if ($request->filled('status')) {
            $query->where('status', $request->string('status')->toString());
        }

        if ($request->filled('date_from')) {
            $query->whereDate('created_at', '>=', $request->string('date_from')->toString());
        }
        if ($request->filled('date_to')) {
            $query->whereDate('created_at', '<=', $request->string('date_to')->toString());
        }

        $rows = $query->paginate(min((int) $request->input('per_page', 40), 100));

        return $this->success($rows->items(), 200, [
            'type' => 'signups',
            'current_page' => $rows->currentPage(),
            'last_page' => $rows->lastPage(),
            'total' => $rows->total(),
        ]);
    }

    /**
     * @param  \Illuminate\Database\Eloquent\Builder<\App\Models\AttributionEvent>  $query
     */
    private function applySearch($query, string $search): void
    {
        $like = '%'.$search.'%';
        $digits = preg_replace('/\D+/', '', $search) ?: '';
        $code = strtoupper(trim($search));

        $query->where(function ($inner) use ($like, $search, $digits, $code) {
            $inner->where('ip_address', 'like', $like)
                ->orWhere('meta->title', 'like', $like)
                ->orWhere('meta->reference_id', 'like', $like)
                ->orWhere('meta->subid', 'like', $like)
                ->orWhereHas('listing', fn ($listing) => $listing->where('title', 'like', $like)
                    ->orWhere('company_name', 'like', $like)
                    ->orWhere('category', 'like', $like))
                ->orWhereHas('creator', function ($creator) use ($like, $digits, $code) {
                    $creator->where('handle', 'like', $like)
                        ->orWhereHas('user', function ($user) use ($like, $digits, $code) {
                            $user->where('name', 'like', $like)
                                ->orWhere('email', 'like', $like);
                            if (Schema::hasColumn('users', 'public_code')) {
                                $user->orWhere('public_code', 'like', $like)
                                    ->orWhere('public_code', $code);
                            }
                            if ($digits !== '') {
                                $user->orWhere('id', (int) $digits);
                            }
                        });
                    if ($digits !== '') {
                        $creator->orWhere('id', (int) $digits)
                            ->orWhere('user_id', (int) $digits);
                    }
                });

            if ($digits !== '' && ctype_digit($search)) {
                $inner->orWhere('id', (int) $digits)
                    ->orWhere('creator_id', (int) $digits);
            }
        });
    }

    /**
     * @return array<string, mixed>
     */
    private function presentClick(AttributionEvent $event): array
    {
        $user = $event->creator?->user;
        $listing = $event->listing;
        $program = $listing?->program;
        $earning = $event->earning;
        $token = $event->trackingToken;
        $meta = is_array($event->meta) ? $event->meta : [];

        $creatorCampaigns = $event->creator?->programs?->map(fn ($p) => [
            'id' => $p->id,
            'title' => $p->title,
            'status' => $p->status,
            'promotion_type' => $p->promotion_type,
            'pricing_model' => $p->pricing_model,
        ])->values()->all() ?? [];

        $runningCampaign = $program ? [
            'id' => $program->id,
            'title' => $program->title,
            'status' => $program->status,
            'promotion_type' => $program->promotion_type,
            'pricing_model' => $program->pricing_model,
        ] : ($creatorCampaigns[0] ?? null);

        $clickId = $meta['reference_id']
            ?? $meta['subid']
            ?? ($token?->token ? (string) $token->token : null)
            ?? ($user?->public_code ?: null);

        $destination = $meta['destination']
            ?? $meta['destination_url']
            ?? $program?->post_url
            ?? $listing?->destination_url
            ?? null;

        return [
            'id' => $event->id,
            'event_type' => $event->event_type,
            'is_counted' => (bool) $event->is_counted,
            'fraud_status' => $event->fraud_status,
            'is_duplicate' => $event->fraud_status === 'dedup',
            'ip_address' => $event->ip_address,
            'created_at' => optional($event->created_at)?->toIso8601String(),
            'geo_country' => $event->geo_country,
            'geo_city' => $event->geo_city,
            'latitude' => $event->latitude !== null ? (float) $event->latitude : null,
            'longitude' => $event->longitude !== null ? (float) $event->longitude : null,
            'referrer' => $event->referrer ?: ($meta['referrer'] ?? null),
            'device_fingerprint' => $event->device_fingerprint,
            'user_agent' => $meta['user_agent'] ?? $meta['ua'] ?? null,
            'click_id' => $clickId,
            'subid' => $meta['subid'] ?? null,
            'destination' => $destination,
            'tracking_token_id' => $event->tracking_token_id,
            'tracking_token' => $token ? [
                'id' => $token->id,
                'token' => $token->token,
            ] : null,
            'utm' => [
                'source' => $meta['utm_source'] ?? null,
                'medium' => $meta['utm_medium'] ?? null,
                'campaign' => $meta['utm_campaign'] ?? null,
                'content' => $meta['utm_content'] ?? null,
                'term' => $meta['utm_term'] ?? null,
            ],
            'duplicate_of_event_id' => $meta['duplicate_of_event_id'] ?? null,
            'meta' => $meta,
            'source' => $meta['source'] ?? null,
            'partner_type' => 'creator',
            'creator_id' => $event->creator_id,
            'user_id' => $user?->id,
            'creator_name' => $user?->name,
            'creator_email' => $user?->email,
            'creator_handle' => $event->creator?->handle,
            'public_code' => $user?->public_code ?: ($user ? User::codeForId((int) $user->id) : null),
            'job_title' => $listing?->title ?: ($meta['title'] ?? 'Job'),
            'company_name' => $listing?->company_name ?: ($meta['company'] ?? null),
            'work_category' => $program?->promotion_type
                ?: $listing?->type
                ?: $listing?->category
                ?: ($meta['category'] ?? null),
            'running_campaign' => $runningCampaign,
            'running_campaigns' => $creatorCampaigns,
            'earning' => $earning ? [
                'id' => $earning->id,
                'net_usd' => (float) $earning->net_usd,
                'gross_usd' => (float) $earning->gross_usd,
                'state' => $earning->state,
                'earning_type' => $earning->earning_type,
            ] : null,
            'listing' => $listing,
            'creator' => $event->creator,
        ];
    }

    /**
     * Conversion-first payload: job / campaign / earning first; partner is secondary.
     *
     * @return array<string, mixed>
     */
    private function presentConversion(AttributionEvent $event): array
    {
        $base = $this->presentClick($event);
        $earning = $base['earning'];

        return array_merge($base, [
            'id' => $base['id'],
            'record_kind' => 'conversion',
            'partner_type' => 'creator',
            'campaign_title' => $base['running_campaign']['title'] ?? 'Organic / XML',
            'status' => $earning['state'] ?? $base['fraud_status'],
            'partner_name' => $base['creator_name'],
            'partner_email' => $base['creator_email'],
            'partner_handle' => $base['creator_handle'],
            'partner_code' => $base['public_code'],
        ]);
    }

    /**
     * @return array<string, mixed>
     */
    private function presentPublisherActivity(MemberActivityEvent $row, bool $asConversion = false): array
    {
        $meta = is_array($row->meta) ? $row->meta : [];
        $publisher = $row->publisher;
        $member = $row->networkMember;
        $user = $member?->user;
        $name = $publisher?->display_name
            ?: $publisher?->username
            ?: $member?->display_name
            ?: $user?->name
            ?: 'Publisher';
        $email = $user?->email;

        $payload = [
            'id' => $row->id,
            'record_kind' => $asConversion ? 'conversion' : 'click',
            'partner_type' => 'publisher',
            'event_type' => $row->activity_type,
            'activity_type' => $row->activity_type,
            'status' => $row->status,
            'is_counted' => $row->status === 'counted',
            'fraud_status' => $row->status === 'rejected' ? 'rejected' : 'clean',
            'job_title' => $meta['title'] ?? 'Job / link',
            'company_name' => $meta['company'] ?? null,
            'work_category' => $meta['category'] ?? null,
            'campaign_title' => $row->campaign_assignment_id
                ? 'Assignment #'.$row->campaign_assignment_id
                : 'Publisher share',
            'running_campaign' => $row->campaign_assignment_id ? [
                'id' => (int) $row->campaign_assignment_id,
                'title' => 'Assignment #'.$row->campaign_assignment_id,
            ] : null,
            'earning' => null,
            'partner_name' => $name,
            'partner_email' => $email,
            'partner_handle' => $publisher?->username,
            'partner_code' => $publisher?->code,
            'publisher_id' => $row->publisher_id,
            'network_member_id' => $row->network_member_id,
            'tracking_id' => $row->tracking_id,
            'ip_address' => $meta['ip_address'] ?? null,
            'created_at' => optional($row->occurred_at ?? $row->created_at)?->toIso8601String(),
            'meta' => $meta,
            'source' => $meta['source'] ?? 'network_share',
            'destination' => $meta['destination'] ?? null,
            'publisher' => $publisher ? [
                'id' => $publisher->id,
                'code' => $publisher->code,
                'display_name' => $publisher->display_name,
                'username' => $publisher->username,
            ] : null,
        ];

        return $payload;
    }
}
