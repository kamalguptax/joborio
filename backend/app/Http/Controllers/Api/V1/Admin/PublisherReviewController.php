<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Controller;
use App\Models\MemberActivityEvent;
use App\Models\Publisher;
use App\Models\PublisherLedgerEntry;
use App\Models\PublisherUser;
use App\Services\Publishers\PublisherLedgerService;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

class PublisherReviewController extends Controller
{
    use ApiResponse;

    public function __construct(private PublisherLedgerService $ledger) {}

    public function index(Request $request): JsonResponse
    {
        $status = $request->query('status');
        $search = trim((string) $request->query('search', ''));
        $query = Publisher::query()
            ->withCount([
                'communities as communities_count',
                'networkMembers as members_count' => fn ($q) => $q->where('status', 'active'),
            ]);

        $this->excludeDeleted($query);

        if (is_string($status) && $status !== '' && $status !== 'all') {
            if ($status === 'under_review') {
                // Only publishers who finished onboarding are waiting for admin review.
                $query->whereNotNull('onboarding_completed_at')->whereIn('status', [
                    Publisher::STATUS_SUBMITTED,
                    Publisher::STATUS_EMAIL_VERIFIED,
                    Publisher::STATUS_SOCIAL_REVIEWED,
                    Publisher::STATUS_COMMERCIAL_APPROVED,
                ]);
            } elseif ($status === 'incomplete') {
                // Registered but onboarding not finished: not in the approval queue yet.
                $query->whereNull('onboarding_completed_at')
                    ->whereNotIn('status', [Publisher::STATUS_ACTIVATED, Publisher::STATUS_REJECTED]);
            } else {
                $query->where('status', $status);
            }
        }

        if ($request->has('is_active') && $request->query('is_active') !== '') {
            $wantActive = $request->boolean('is_active');
            $query->whereIn('id', PublisherUser::query()
                ->where('role', 'owner')
                ->where('is_active', true)
                ->whereHas('user', fn ($q) => $q->where('is_active', $wantActive))
                ->select('publisher_id'));
        }

        if ($search !== '') {
            $term = '%'.$search.'%';
            $query->where(function ($q) use ($term) {
                $q->where('display_name', 'like', $term)
                    ->orWhere('username', 'like', $term)
                    ->orWhere('code', 'like', $term)
                    ->orWhereHas('users', fn ($u) => $u->where('publisher_users.role', 'owner')
                        ->where(fn ($w) => $w->where('users.name', 'like', $term)
                            ->orWhere('users.email', 'like', $term)));
            });
        }

        $total = (clone $query)->count();

        // Callers that send no per_page keep the old 150 row list.
        $perPage = max(1, min((int) $request->query('per_page', 150), 150));
        $lastPage = max(1, (int) ceil($total / $perPage));
        $page = max(1, min((int) $request->query('page', 1), $lastPage));

        $sort = (string) $request->query('sort', 'joined_desc');
        if (in_array($sort, ['earnings_desc', 'earnings_asc'], true)) {
            $query->leftJoinSub($this->netByPublisher(), 'rank_earnings', 'rank_earnings.publisher_id', '=', 'publishers.id')
                ->orderByRaw('COALESCE(rank_earnings.net_usd, 0) '.($sort === 'earnings_asc' ? 'asc' : 'desc'))
                ->orderBy('publishers.id');
        } elseif ($sort === 'joined_asc') {
            $query->orderBy('publishers.created_at')->orderBy('publishers.id');
        } else {
            $query->orderByDesc('publishers.created_at')->orderByDesc('publishers.id');
        }

        $publishers = $query->forPage($page, $perPage)->get();
        $ids = $publishers->modelKeys();
        $owners = PublisherUser::query()
            ->whereIn('publisher_id', $ids)
            ->where('role', 'owner')
            ->where('is_active', true)
            ->with('user:'.(\Illuminate\Support\Facades\Schema::hasColumn('users', 'final_warning_sent_at')
                ? 'id,name,email,is_active,final_warning_sent_at'
                : 'id,name,email,is_active'))
            ->orderByDesc('id')
            ->get()
            ->keyBy('publisher_id');
        $allBalances = $this->ledger->balancesFor($ids);
        $periodStats = $this->periodStats($ids);
        $ranks = $this->earningsRanks();

        $rows = $publishers->map(function (Publisher $p) use ($owners, $allBalances, $periodStats, $ranks) {
            $owner = $owners->get($p->id);
            $balances = $allBalances[$p->id];

            return $periodStats[$p->id] + [
                'earnings_rank' => $ranks[$p->id] ?? null,
                'id' => $p->id,
                'code' => $p->code,
                'username' => $p->username,
                'display_name' => $p->display_name,
                'country_code' => $p->country_code,
                'network_type' => $p->network_type,
                'status' => $p->status,
                'status_label' => $this->labelFor($p),
                'onboarding_completed' => $p->onboarding_completed_at !== null,
                'is_active' => $owner?->user ? (bool) $owner->user->is_active : true,
                'onboarding_completed_at' => optional($p->onboarding_completed_at)?->toIso8601String(),
                'social_url' => $p->social_url,
                'website_url' => $p->website_url,
                'communities_count' => (int) ($p->communities_count ?? 0),
                'members_count' => (int) ($p->members_count ?? 0),
                'payable_usd' => round((float) ($balances['payable_usd'] ?? 0), 4),
                'paid_usd' => round((float) ($balances['paid_usd'] ?? 0), 4),
                'lifetime_net_usd' => round((float) ($balances['lifetime_net_usd'] ?? 0), 4),
                'owner' => $owner?->user ? [
                    'id' => $owner->user->id,
                    'name' => $owner->user->name,
                    'email' => $owner->user->email,
                    'is_active' => (bool) $owner->user->is_active,
                    'final_warning_sent_at' => $owner->user->final_warning_sent_at
                        ? \Illuminate\Support\Carbon::parse($owner->user->final_warning_sent_at)->toIso8601String()
                        : null,
                ] : null,
                'created_at' => optional($p->created_at)?->toIso8601String(),
                'activated_at' => optional($p->activated_at)?->toIso8601String(),
            ];
        });

        return $this->success([
            'publishers' => $rows,
            'total' => $total,
            'current_page' => $page,
            'last_page' => $lastPage,
        ]);
    }

    /** Hides publishers whose owner account was deleted (the row is kept for ledger history). */
    private function excludeDeleted($query): void
    {
        if (! Schema::hasColumn('users', 'deleted_at')) {
            return;
        }

        $query->whereNotIn('publishers.id', PublisherUser::query()
            ->where('role', 'owner')
            ->whereHas('user', fn ($q) => $q->whereNotNull('deleted_at'))
            ->select('publisher_id'));
    }

    /** Debits and reversals count against earnings, same as PublisherLedgerService. */
    private function signedNet(): string
    {
        return "CASE WHEN entry_type IN ('debit', 'reversal') THEN -ABS(net_usd) ELSE net_usd END";
    }

    private function netByPublisher()
    {
        return PublisherLedgerEntry::query()
            ->where('state', '!=', 'reversed')
            ->selectRaw('publisher_id, SUM('.$this->signedNet().') as net_usd')
            ->groupBy('publisher_id');
    }

    /**
     * Rank of every approved publisher by lifetime net earnings (ties share a rank).
     *
     * @return array<int, int>
     */
    private function earningsRanks(): array
    {
        $query = Publisher::query()
            ->where('publishers.status', Publisher::STATUS_ACTIVATED)
            ->leftJoinSub($this->netByPublisher(), 'net', 'net.publisher_id', '=', 'publishers.id')
            ->orderByRaw('COALESCE(net.net_usd, 0) desc')
            ->orderBy('publishers.id');
        $this->excludeDeleted($query);

        $ranks = [];
        $rank = 0;
        $position = 0;
        $prev = null;
        foreach ($query->get(['publishers.id', DB::raw('COALESCE(net.net_usd, 0) as net_usd')]) as $row) {
            $position++;
            $net = round((float) $row->net_usd, 4);
            if ($prev === null || $net < $prev) {
                $rank = $position;
                $prev = $net;
            }
            $ranks[(int) $row->id] = $rank;
        }

        return $ranks;
    }

    /** Period earnings and member clicks for the publishers on the current page. */
    private function periodStats(array $ids): array
    {
        $out = array_fill_keys($ids, [
            'earnings_month_usd' => 0.0,
            'earnings_week_usd' => 0.0,
            'earnings_today_usd' => 0.0,
            'earnings_yesterday_usd' => 0.0,
            'clicks_today' => 0,
            'clicks_total' => 0,
        ]);
        if ($ids === []) {
            return $out;
        }

        $today = now()->startOfDay()->toDateTimeString();
        $yesterday = now()->subDay()->startOfDay()->toDateTimeString();
        $week = now()->startOfWeek()->toDateTimeString();
        $month = now()->startOfMonth()->toDateTimeString();
        $at = 'COALESCE(occurred_at, created_at)';
        $net = $this->signedNet();

        $rows = PublisherLedgerEntry::query()
            ->whereIn('publisher_id', $ids)
            ->where('state', '!=', 'reversed')
            ->selectRaw(
                'publisher_id,'
                ." SUM(CASE WHEN $at >= ? THEN $net ELSE 0 END) as month_usd,"
                ." SUM(CASE WHEN $at >= ? THEN $net ELSE 0 END) as week_usd,"
                ." SUM(CASE WHEN $at >= ? THEN $net ELSE 0 END) as today_usd,"
                ." SUM(CASE WHEN $at >= ? AND $at < ? THEN $net ELSE 0 END) as yesterday_usd",
                [$month, $week, $today, $yesterday, $today],
            )
            ->groupBy('publisher_id')
            ->get();
        foreach ($rows as $row) {
            foreach (['month', 'week', 'today', 'yesterday'] as $period) {
                $out[$row->publisher_id]["earnings_{$period}_usd"] = round((float) $row->{"{$period}_usd"}, 4);
            }
        }

        $clicks = MemberActivityEvent::query()
            ->whereIn('publisher_id', $ids)
            ->whereIn('activity_type', ['click', 'click_valid'])
            ->where('status', 'counted')
            ->selectRaw(
                "publisher_id, COUNT(*) as total, SUM(CASE WHEN $at >= ? THEN 1 ELSE 0 END) as today",
                [$today],
            )
            ->groupBy('publisher_id')
            ->get();
        foreach ($clicks as $row) {
            $out[$row->publisher_id]['clicks_total'] = (int) $row->total;
            $out[$row->publisher_id]['clicks_today'] = (int) $row->today;
        }

        return $out;
    }

    /** Status text for the admin list: an unfinished onboarding is shown as such. */
    private function labelFor(Publisher $p): string
    {
        if (
            $p->onboarding_completed_at === null
            && ! in_array($p->status, [Publisher::STATUS_ACTIVATED, Publisher::STATUS_REJECTED], true)
        ) {
            return 'Onboarding incomplete';
        }

        return $p->statusLabel();
    }

    /** @return bool true when the publisher was activated by this call */
    private function activateOne(Publisher $publisher): bool
    {
        $wasActivated = $publisher->isActivated();
        $publisher->update([
            'status' => Publisher::STATUS_ACTIVATED,
            'activated_at' => now(),
            'commercial_approved_at' => $publisher->commercial_approved_at ?? now(),
            'social_reviewed_at' => $publisher->social_reviewed_at ?? now(),
        ]);

        if (! $wasActivated) {
            $owner = PublisherUser::query()
                ->where('publisher_id', $publisher->id)
                ->where('role', 'owner')
                ->where('is_active', true)
                ->with('user')
                ->first();
            if ($owner?->user) {
                app(\App\Services\Auth\AccountApprovalNotifier::class)->approved($owner->user, 'publisher');
            }
        }

        return ! $wasActivated;
    }

    public function activate(Publisher $publisher): JsonResponse
    {
        if ($publisher->onboarding_completed_at === null && ! $publisher->isActivated()) {
            return $this->error(
                'ONBOARDING_INCOMPLETE',
                'This publisher has not finished onboarding yet, so it cannot be approved.',
                422,
            );
        }

        $this->activateOne($publisher);

        return $this->success([
            'publisher' => [
                'id' => $publisher->id,
                'status' => $publisher->status,
                'status_label' => $publisher->statusLabel(),
                'activated_at' => optional($publisher->activated_at)?->toIso8601String(),
            ],
        ]);
    }

    /** Approve several publishers at once (only those that finished onboarding). */
    public function bulkActivate(Request $request): JsonResponse
    {
        $data = $request->validate([
            'publisher_ids' => ['required', 'array', 'min:1', 'max:100'],
            'publisher_ids.*' => ['integer', 'exists:publishers,id'],
        ]);

        $approved = 0;
        $skipped = 0;
        foreach (Publisher::query()->whereIn('id', $data['publisher_ids'])->get() as $publisher) {
            if ($publisher->isActivated() || $publisher->status === Publisher::STATUS_REJECTED
                || $publisher->onboarding_completed_at === null) {
                $skipped++;
                continue;
            }
            $this->activateOne($publisher) ? $approved++ : $skipped++;
        }

        return $this->success([
            'approved' => $approved,
            'skipped' => $skipped,
            'requested' => count($data['publisher_ids']),
            'message' => "Approved {$approved} publisher(s).",
        ]);
    }
}
