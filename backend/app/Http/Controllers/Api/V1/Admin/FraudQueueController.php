<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Controller;
use App\Models\AttributionEvent;
use App\Models\Creator;
use App\Models\FraudReview;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Schema;

class FraudQueueController extends Controller
{
    use ApiResponse;

    /** Statuses that mean the click/signup was not paid / was suspicious. */
    private const FLAGGED = [
        'dedup',
        'self_click',
        'datacenter_ip',
        'velocity_spike',
        'ppr_velocity',
        'dedup_abuse',
        'program_ineligible',
    ];

    public function index(Request $request): JsonResponse
    {
        $page = max(1, (int) $request->query('page', 1));

        $reviews = FraudReview::with([
            'event:id,event_type,ip_address,fraud_status,listing_id,created_at',
            'creator:id,handle,user_id',
            'creator.user:id,name,email',
        ])
            ->where('status', 'open')
            ->latest()
            ->paginate(30, ['*'], 'page', $page);

        $since = now()->subDays(30);

        $byReason = AttributionEvent::query()
            ->where('created_at', '>=', $since)
            ->whereIn('fraud_status', self::FLAGGED)
            ->selectRaw('fraud_status as reason, COUNT(*) as count')
            ->groupBy('fraud_status')
            ->orderByDesc('count')
            ->get()
            ->map(fn ($r) => [
                'reason' => $r->reason,
                'count' => (int) $r->count,
            ])
            ->values();

        $recentFlagged = AttributionEvent::query()
            ->with([
                'creator:id,handle,user_id',
                'creator.user:id,name,email',
                'listing:id,title,company_name',
            ])
            ->where('created_at', '>=', $since)
            ->whereIn('fraud_status', self::FLAGGED)
            ->orderByDesc('id')
            ->limit(100)
            ->get()
            ->map(fn (AttributionEvent $e) => [
                'id' => $e->id,
                'event_type' => $e->event_type,
                'fraud_status' => $e->fraud_status,
                'is_counted' => (bool) $e->is_counted,
                'ip_address' => $e->ip_address,
                'created_at' => optional($e->created_at)?->toIso8601String(),
                'creator' => $e->creator ? [
                    'id' => $e->creator->id,
                    'handle' => $e->creator->handle,
                    'name' => $e->creator->user?->name,
                    'email' => $e->creator->user?->email,
                ] : null,
                'listing' => $e->listing ? [
                    'id' => $e->listing->id,
                    'title' => $e->listing->title,
                    'company_name' => $e->listing->company_name,
                ] : null,
            ])
            ->values();

        $byCreatorRows = AttributionEvent::query()
            ->where('created_at', '>=', $since)
            ->whereIn('fraud_status', self::FLAGGED)
            ->whereNotNull('creator_id')
            ->selectRaw(
                'creator_id,'
                .' COUNT(*) as spam_count,'
                .' COUNT(DISTINCT ip_address) as unique_ips,'
                .' MAX(created_at) as last_seen_at',
            )
            ->groupBy('creator_id')
            ->orderByDesc('spam_count')
            ->limit(50)
            ->get();

        $creatorCols = ['id', 'handle', 'user_id'];
        if (Schema::hasColumn('creators', 'approval_status')) {
            $creatorCols[] = 'approval_status';
        }
        $creatorsById = Creator::query()
            ->with('user:id,name,email')
            ->whereIn('id', $byCreatorRows->pluck('creator_id')->all())
            ->get($creatorCols)
            ->keyBy('id');

        $byCreator = $byCreatorRows->map(function ($row) use ($creatorsById) {
            $creator = $creatorsById->get((int) $row->creator_id);
            $last = $row->last_seen_at
                ? (string) $row->last_seen_at
                : null;

            return [
                'creator_id' => (int) $row->creator_id,
                'spam_count' => (int) $row->spam_count,
                'unique_ips' => (int) $row->unique_ips,
                'last_seen_at' => $last,
                'creator' => $creator ? [
                    'id' => $creator->id,
                    'user_id' => $creator->user_id,
                    'handle' => $creator->handle,
                    'name' => $creator->user?->name,
                    'email' => $creator->user?->email,
                    'approval_status' => $creator->approval_status ?? null,
                ] : null,
            ];
        })->values();

        $items = collect($reviews->items())->map(function (FraudReview $row) {
            return [
                'id' => $row->id,
                'reason' => $row->reason,
                'status' => $row->status,
                'created_at' => optional($row->created_at)?->toIso8601String(),
                'creator' => $row->creator ? [
                    'id' => $row->creator->id,
                    'handle' => $row->creator->handle,
                    'name' => $row->creator->user?->name,
                    'email' => $row->creator->user?->email,
                ] : null,
                'event' => $row->event ? [
                    'id' => $row->event->id,
                    'event_type' => $row->event->event_type,
                    'ip_address' => $row->event->ip_address,
                    'fraud_status' => $row->event->fraud_status,
                    'created_at' => optional($row->event->created_at)?->toIso8601String(),
                ] : null,
            ];
        })->values();

        return $this->success([
            'items' => $items,
            'stats' => [
                'open_reviews' => (int) FraudReview::where('status', 'open')->count(),
                'flagged_30d' => (int) AttributionEvent::query()
                    ->where('created_at', '>=', $since)
                    ->whereIn('fraud_status', self::FLAGGED)
                    ->count(),
                'spam_traffic_30d' => (int) AttributionEvent::query()
                    ->where('created_at', '>=', $since)
                    ->whereIn('fraud_status', self::FLAGGED)
                    ->count(),
                'uncounted_30d' => (int) AttributionEvent::query()
                    ->where('created_at', '>=', $since)
                    ->where('is_counted', false)
                    ->count(),
                'by_reason' => $byReason,
            ],
            'by_creator' => $byCreator,
            'recent_flagged' => $recentFlagged,
            'note' => 'Duplicate clicks are blocked automatically (dedup) and usually do not open a review. Reviews open for self-clicks, velocity spikes, datacenter IPs, and repeat dedup abuse.',
        ], 200, [
            'current_page' => $reviews->currentPage(),
            'last_page' => $reviews->lastPage(),
            'total' => $reviews->total(),
        ]);
    }

    public function resolve(Request $request, FraudReview $fraudReview): JsonResponse
    {
        $data = $request->validate([
            'status' => ['required', 'in:resolved,dismissed'],
            'admin_notes' => ['nullable', 'string'],
        ]);

        $fraudReview->update([
            'status' => $data['status'],
            'admin_notes' => $data['admin_notes'] ?? null,
            'reviewed_by' => $request->user()->id,
            'reviewed_at' => now(),
        ]);

        return $this->success($fraudReview->fresh());
    }
}
