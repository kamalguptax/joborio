<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Controller;
use App\Models\EarningLedger;
use App\Support\ApiResponse;
use Carbon\Carbon;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class AdminLedgerController extends Controller
{
    use ApiResponse;

    /**
     * Platform earning ledger (row-level), distinct from campaign earnings rollup.
     */
    public function index(Request $request): JsonResponse
    {
        $state = strtolower(trim((string) $request->query('state', '')));
        $type = strtolower(trim((string) $request->query('earning_type', '')));
        $search = trim((string) $request->query('search', ''));
        $dateFilter = $this->resolveDateFilter($request);

        $query = EarningLedger::query()
            ->with([
                'creator:id,handle,user_id',
                'creator.user:id,name,email',
                'attributionEvent:id,listing_id,event_type,created_at',
                'attributionEvent.listing:id,title,company_name',
            ])
            ->orderByDesc('id');

        $this->applyDateFilter($query, $dateFilter);

        if (in_array($state, ['pending', 'approved', 'payable', 'paid', 'reversed', 'held'], true)) {
            $query->where('state', $state);
        }

        if ($type !== '') {
            $query->where('earning_type', $type);
        }

        if ($search !== '') {
            $like = '%'.$search.'%';
            $query->where(function ($q) use ($like) {
                $q->whereHas('creator', function ($cq) use ($like) {
                    $cq->where('handle', 'like', $like)
                        ->orWhereHas('user', function ($uq) use ($like) {
                            $uq->where('name', 'like', $like)
                                ->orWhere('email', 'like', $like);
                        });
                })->orWhere('earning_type', 'like', $like);
            });
        }

        $summaryBase = EarningLedger::query();
        $this->applyDateFilter($summaryBase, $dateFilter);
        $byState = (clone $summaryBase)
            ->selectRaw('state, COUNT(*) as count, COALESCE(SUM(gross_usd),0) as gross_usd, COALESCE(SUM(platform_fee_usd),0) as platform_fee_usd, COALESCE(SUM(net_usd),0) as net_usd')
            ->groupBy('state')
            ->get()
            ->keyBy('state');

        $totals = [
            'count' => (int) (clone $summaryBase)->count(),
            'gross_usd' => round((float) (clone $summaryBase)->sum('gross_usd'), 4),
            'platform_fee_usd' => round((float) (clone $summaryBase)->sum('platform_fee_usd'), 4),
            'net_usd' => round((float) (clone $summaryBase)->sum('net_usd'), 4),
            'pending_usd' => round((float) (clone $summaryBase)->where('state', 'pending')->sum('net_usd'), 4),
            'approved_usd' => round((float) (clone $summaryBase)->where('state', 'approved')->sum('net_usd'), 4),
            'payable_usd' => round((float) (clone $summaryBase)->where('state', 'payable')->sum('net_usd'), 4),
            'paid_usd' => round((float) (clone $summaryBase)->where('state', 'paid')->sum('net_usd'), 4),
        ];

        $page = $query->paginate(min((int) $request->input('per_page', 40), 100));

        $items = collect($page->items())->map(function (EarningLedger $row) {
            $event = $row->attributionEvent;

            return [
                'id' => $row->id,
                'earning_type' => $row->earning_type,
                'gross_usd' => round((float) $row->gross_usd, 4),
                'platform_fee_usd' => round((float) $row->platform_fee_usd, 4),
                'net_usd' => round((float) $row->net_usd, 4),
                'state' => $row->state,
                'hold_until' => optional($row->hold_until)?->toIso8601String(),
                'approved_at' => optional($row->approved_at)?->toIso8601String(),
                'paid_at' => optional($row->paid_at)?->toIso8601String(),
                'created_at' => optional($row->created_at)?->toIso8601String(),
                'creator' => $row->creator ? [
                    'id' => $row->creator->id,
                    'handle' => $row->creator->handle,
                    'user_id' => $row->creator->user_id,
                    'name' => $row->creator->user?->name,
                    'email' => $row->creator->user?->email,
                ] : null,
                'listing' => $event?->listing ? [
                    'id' => $event->listing->id,
                    'title' => $event->listing->title,
                    'company_name' => $event->listing->company_name,
                ] : null,
                'event_type' => $event?->event_type,
            ];
        })->values();

        return $this->success([
            'items' => $items,
            'totals' => $totals,
            'by_state' => $byState->map(fn ($r) => [
                'state' => $r->state,
                'count' => (int) $r->count,
                'gross_usd' => round((float) $r->gross_usd, 4),
                'platform_fee_usd' => round((float) $r->platform_fee_usd, 4),
                'net_usd' => round((float) $r->net_usd, 4),
            ])->values(),
            'filters' => [
                'range' => $dateFilter['range'],
                'date_from' => $dateFilter['date_from'],
                'date_to' => $dateFilter['date_to'],
                'label' => $dateFilter['label'],
            ],
        ], 200, [
            'current_page' => $page->currentPage(),
            'last_page' => $page->lastPage(),
            'total' => $page->total(),
        ]);
    }

    /**
     * @return array{
     *   range: string,
     *   date_from: string|null,
     *   date_to: string|null,
     *   from: \Carbon\CarbonInterface|null,
     *   to: \Carbon\CarbonInterface|null,
     *   label: string
     * }
     */
    private function resolveDateFilter(Request $request): array
    {
        $tz = (string) config('app.timezone', 'UTC');
        $now = now($tz);
        $range = strtolower(trim((string) $request->input('range', 'today')));
        if (! in_array($range, ['today', 'yesterday', 'week', 'month', 'custom', 'all'], true)) {
            $range = 'today';
        }

        if ($range === 'all') {
            return [
                'range' => 'all',
                'date_from' => null,
                'date_to' => null,
                'from' => null,
                'to' => null,
                'label' => 'All time',
            ];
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
            'label' => $label,
        ];
    }

    /**
     * @param  array{
     *   range: string,
     *   date_from: string|null,
     *   date_to: string|null,
     *   from: \Carbon\CarbonInterface|null,
     *   to: \Carbon\CarbonInterface|null,
     *   label: string
     * }  $dateFilter
     */
    private function applyDateFilter(Builder $query, array $dateFilter): void
    {
        if ($dateFilter['from'] === null || $dateFilter['to'] === null) {
            return;
        }

        $query->whereBetween('created_at', [$dateFilter['from'], $dateFilter['to']]);
    }
}
