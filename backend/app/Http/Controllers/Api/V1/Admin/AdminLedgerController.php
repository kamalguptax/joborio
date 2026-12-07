<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Controller;
use App\Models\EarningLedger;
use App\Support\ApiResponse;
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

        $query = EarningLedger::query()
            ->with([
                'creator:id,handle,user_id',
                'creator.user:id,name,email',
                'attributionEvent:id,listing_id,event_type,created_at',
                'attributionEvent.listing:id,title,company_name',
            ])
            ->orderByDesc('id');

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
        ], 200, [
            'current_page' => $page->currentPage(),
            'last_page' => $page->lastPage(),
            'total' => $page->total(),
        ]);
    }
}
