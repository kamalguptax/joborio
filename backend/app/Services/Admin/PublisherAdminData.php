<?php

namespace App\Services\Admin;

use App\Models\MemberActivityEvent;
use App\Models\NetworkMember;
use App\Models\Publisher;
use App\Models\PublisherCampaignAssignment;
use App\Models\PublisherCommission;
use App\Models\PublisherCommunity;
use App\Models\PublisherLedgerEntry;
use App\Models\WithdrawalRequest;
use App\Services\Publishers\PublisherLedgerService;
use Illuminate\Support\Facades\DB;

/**
 * Everything the admin user-detail page needs for a PUBLISHER account, shaped like the
 * creator payload (earnings_summary / activity_summary / models_summary) so the same cards work.
 */
class PublisherAdminData
{
    public const MODELS = ['ppc', 'ppr', 'ppl', 'ppa', 'ppe'];

    private const SIGNED_NET = "CASE WHEN entry_type IN ('debit','reversal') THEN -ABS(net_usd) ELSE net_usd END";

    public function __construct(private PublisherLedgerService $ledger) {}

    /** @return array<string, mixed> */
    public function payload(Publisher $publisher): array
    {
        $balances = $this->ledger->balances($publisher);

        $commission = PublisherCommission::query()
            ->where('publisher_id', $publisher->id)
            ->where('status', 'active')
            ->orderByDesc('version')
            ->first();

        return [
            'profile' => [
                'id' => $publisher->id,
                'code' => $publisher->code,
                'username' => $publisher->username,
                'display_name' => $publisher->display_name,
                'country_code' => $publisher->country_code,
                'network_type' => $publisher->network_type,
                'social_url' => $publisher->social_url,
                'website_url' => $publisher->website_url,
                'integration_preference' => $publisher->integration_preference,
                'status' => $publisher->status,
                'email_verified_at' => optional($publisher->email_verified_at)?->toIso8601String(),
                'onboarding_completed_at' => optional($publisher->onboarding_completed_at)?->toIso8601String(),
                'activated_at' => optional($publisher->activated_at)?->toIso8601String(),
                'review_notes' => $publisher->review_notes,
                'payout_method' => $publisher->payout_method,
                'commission_percent' => $commission ? (float) $commission->commission_percent : null,
                'communities_count' => (int) PublisherCommunity::query()->where('publisher_id', $publisher->id)->count(),
                'members_count' => (int) NetworkMember::query()->where('publisher_id', $publisher->id)->count(),
                'assignments_count' => (int) PublisherCampaignAssignment::query()->where('publisher_id', $publisher->id)->count(),
            ],
            'earnings_summary' => $this->earningsSummary($publisher, $balances),
            'activity_summary' => $this->activitySummary($publisher),
            'models_summary' => $this->modelsSummary($publisher),
        ];
    }

    /** @param array<string, mixed> $balances */
    private function earningsSummary(Publisher $publisher, array $balances): array
    {
        $signed = self::SIGNED_NET;
        $period = function (callable $where) use ($publisher, $signed): float {
            $q = PublisherLedgerEntry::query()
                ->where('publisher_id', $publisher->id)
                ->whereIn('state', ['pending', 'approved', 'payable', 'paid']);
            $where($q);

            return round((float) $q->sum(DB::raw($signed)), 4);
        };
        $day = fn (string $d) => fn ($q) => $q->whereRaw('DATE(COALESCE(occurred_at, created_at)) = ?', [$d]);
        $today = now()->toDateString();
        $weekStart = now()->startOfWeek()->toDateString();
        $monthStart = now()->startOfMonth()->toDateString();

        return [
            'pending_usd' => round((float) ($balances['pending_usd'] ?? 0), 4),
            'approved_usd' => round((float) ($balances['approved_usd'] ?? 0), 4),
            'payable_usd' => round((float) ($balances['payable_usd'] ?? 0), 4),
            'paid_usd' => round((float) ($balances['paid_usd'] ?? 0), 4),
            'net_usd' => round((float) ($balances['lifetime_net_usd'] ?? 0), 4),
            'ledger_count' => (int) ($balances['entry_count'] ?? 0),
            'today_usd' => $period($day($today)),
            'yesterday_usd' => $period($day(now()->subDay()->toDateString())),
            'week_usd' => $period(fn ($q) => $q->whereRaw('DATE(COALESCE(occurred_at, created_at)) >= ?', [$weekStart])),
            'month_usd' => $period(fn ($q) => $q->whereRaw('DATE(COALESCE(occurred_at, created_at)) >= ?', [$monthStart])),
        ];
    }

    /** @return array<string, int> */
    private function activitySummary(Publisher $publisher): array
    {
        $by = MemberActivityEvent::query()
            ->where('publisher_id', $publisher->id)
            ->selectRaw('activity_type, COUNT(*) as c')
            ->groupBy('activity_type')
            ->pluck('c', 'activity_type');

        return [
            'clicks_total' => (int) ($by['click'] ?? 0) + (int) ($by['click_valid'] ?? 0),
            'clicks_counted' => (int) ($by['click_valid'] ?? 0),
            'clicks_duplicate' => 0,
            'signups_total' => (int) ($by['signup'] ?? 0),
            'ppr_total' => (int) ($by['signup'] ?? 0),
        ];
    }

    /** @return array<string, array<string, int|float>> */
    private function modelsSummary(Publisher $publisher): array
    {
        $assignmentModel = PublisherCampaignAssignment::query()
            ->where('publisher_id', $publisher->id)
            ->with('program:id,pricing_model')
            ->get()
            ->mapWithKeys(function ($a) {
                $m = strtolower((string) ($a->pricing_model ?: $a->program?->pricing_model ?: ''));

                return [$a->id => $m];
            });

        $out = [];
        foreach (self::MODELS as $m) {
            $out[$m] = [
                'records' => 0, 'ledger_count' => 0, 'net_usd' => 0.0,
                'pending_usd' => 0.0, 'approved_usd' => 0.0, 'payable_usd' => 0.0, 'paid_usd' => 0.0,
            ];
        }

        $rows = PublisherLedgerEntry::query()
            ->where('publisher_id', $publisher->id)
            ->selectRaw('campaign_assignment_id, state, entry_type, COALESCE(SUM(net_usd),0) as total, COUNT(*) as cnt')
            ->groupBy('campaign_assignment_id', 'state', 'entry_type')
            ->get();

        foreach ($rows as $row) {
            $m = $assignmentModel[$row->campaign_assignment_id] ?? '';
            if (! isset($out[$m])) {
                continue;
            }
            $amount = (float) $row->total;
            $signed = in_array($row->entry_type, ['debit', 'reversal'], true) ? -abs($amount) : $amount;
            $out[$m]['ledger_count'] += (int) $row->cnt;
            if (in_array($row->state, ['pending', 'approved', 'payable', 'paid'], true)) {
                $out[$m]['net_usd'] = round($out[$m]['net_usd'] + $signed, 4);
                $out[$m][$row->state.'_usd'] = round($out[$m][$row->state.'_usd'] + $signed, 4);
            }
        }

        $by = MemberActivityEvent::query()
            ->where('publisher_id', $publisher->id)
            ->selectRaw('activity_type, COUNT(*) as c')
            ->groupBy('activity_type')
            ->pluck('c', 'activity_type');

        $out['ppc']['records'] = (int) ($by['click_valid'] ?? 0);
        $out['ppr']['records'] = (int) ($by['signup'] ?? 0);
        $out['ppl']['records'] = (int) ($by['lead'] ?? 0) + (int) ($by['application'] ?? 0);
        $out['ppa']['records'] = (int) ($by['action_approved'] ?? 0) + (int) ($by['action_pending'] ?? 0);
        $out['ppe']['records'] = $out['ppe']['ledger_count'];

        return $out;
    }

    /** Activity types that belong to each pricing model. */
    private function typesFor(string $model): array
    {
        return match ($model) {
            'ppc' => ['click_valid'],
            'ppr' => ['signup'],
            'ppl' => ['lead', 'application'],
            'ppa' => ['action_approved', 'action_pending', 'action_rejected'],
            default => [],
        };
    }

    /**
     * One page of records in a common row shape.
     *
     * @param  string  $kind  activity | assignments | ledger | withdrawals
     * @return array{0: array<int, array<string, mixed>>, 1: array<string, int>}
     */
    public function records(Publisher $publisher, int $userId, string $kind, ?string $model, int $page, int $perPage): array
    {
        $perPage = max(1, min($perPage, 100));
        $page = max(1, $page);
        $model = $model ? strtolower($model) : null;

        if ($model === 'ppe') {
            $kind = 'ledger';
        } elseif ($model !== null) {
            $kind = 'activity';
        }

        if ($kind === 'assignments') {
            $p = PublisherCampaignAssignment::query()
                ->where('publisher_id', $publisher->id)
                ->with(['program:id,title,pricing_model', 'community:id,name'])
                ->orderByDesc('id')
                ->paginate($perPage, ['*'], 'page', $page);
            $rows = collect($p->items())->map(fn ($a) => [
                'id' => $a->id,
                'title' => $a->program?->title ?: 'Campaign',
                'detail' => trim(strtoupper((string) ($a->pricing_model ?: $a->program?->pricing_model)).' · '.($a->community?->name ?: 'All members').' · $'.number_format((float) $a->accepted_rate_usd, 2)),
                'status' => (string) $a->status,
                'amount_usd' => null,
                'created_at' => optional($a->created_at)?->toIso8601String(),
            ]);
        } elseif ($kind === 'ledger') {
            $q = PublisherLedgerEntry::query()
                ->where('publisher_id', $publisher->id)
                ->with(['community:id,name', 'campaignAssignment:id,pricing_model,program_id', 'campaignAssignment.program:id,title,pricing_model'])
                ->orderByDesc('id');
            if ($model === 'ppe') {
                $q->whereHas('campaignAssignment', function ($a) {
                    $a->where('pricing_model', 'ppe')
                        ->orWhere(fn ($x) => $x->where(fn ($y) => $y->whereNull('pricing_model')->orWhere('pricing_model', ''))
                            ->whereHas('program', fn ($pr) => $pr->where('pricing_model', 'ppe')));
                });
            }
            $p = $q->paginate($perPage, ['*'], 'page', $page);
            $rows = collect($p->items())->map(function ($e) {
                $net = (float) $e->net_usd;
                $signed = in_array($e->entry_type, ['debit', 'reversal'], true) ? -abs($net) : $net;

                return [
                    'id' => $e->id,
                    'title' => $e->campaignAssignment?->program?->title ?: ucfirst((string) $e->entry_type),
                    'detail' => trim(ucfirst((string) $e->entry_type).' · '.($e->community?->name ?: 'All members').($e->reference ? ' · '.$e->reference : '')),
                    'status' => (string) $e->state,
                    'amount_usd' => $signed,
                    'created_at' => optional($e->occurred_at ?? $e->created_at)?->toIso8601String(),
                ];
            });
        } elseif ($kind === 'withdrawals') {
            $p = WithdrawalRequest::query()
                ->where('user_id', $userId)
                ->where('role', 'publisher')
                ->orderByDesc('id')
                ->paginate($perPage, ['*'], 'page', $page);
            $rows = collect($p->items())->map(fn ($w) => [
                'id' => $w->id,
                'title' => 'Withdrawal'.($w->payout_method ? ' · '.strtoupper((string) $w->payout_method) : ''),
                'detail' => (string) ($w->external_reference ?? ''),
                'status' => (string) $w->status,
                'amount_usd' => (float) $w->amount_usd,
                'created_at' => optional($w->created_at)?->toIso8601String(),
            ]);
        } else {
            $q = MemberActivityEvent::query()
                ->where('publisher_id', $publisher->id)
                ->with('networkMember:id,display_name')
                ->orderByDesc('occurred_at')
                ->orderByDesc('id');
            if ($model !== null) {
                $q->whereIn('activity_type', $this->typesFor($model));
            }
            $p = $q->paginate($perPage, ['*'], 'page', $page);
            $rows = collect($p->items())->map(fn ($e) => [
                'id' => $e->id,
                'title' => str_replace('_', ' ', (string) $e->activity_type),
                'detail' => (string) ($e->networkMember?->display_name ?: $e->tracking_id ?: ''),
                'status' => (string) $e->status,
                'amount_usd' => null,
                'created_at' => optional($e->occurred_at ?? $e->created_at)?->toIso8601String(),
            ]);
        }

        return [
            $rows->values()->all(),
            ['current_page' => $p->currentPage(), 'last_page' => $p->lastPage(), 'total' => $p->total()],
        ];
    }
}
