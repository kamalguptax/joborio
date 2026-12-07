<?php

namespace App\Http\Controllers\Api\V1\Creator;

use App\Http\Controllers\Controller;
use App\Models\UserNotification;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * In-app notifications for creators and publishers (both are scoped by user).
 *
 * Retention rule: an UNREAD notification stays in the dashboard until the person
 * reads it. Once read, it stays visible for N days (default 15) and is then removed.
 */
class NotificationController extends Controller
{
    use ApiResponse;

    public function index(Request $request): JsonResponse
    {
        $user = $request->user();
        $retentionDays = $this->retentionDays();
        $perPage = max(1, min(50, (int) $request->query('per_page', 20)));

        $visible = fn () => UserNotification::query()
            ->where('user_id', $user->id)
            ->where(function ($q) use ($retentionDays) {
                $q->whereNull('read_at')
                    ->orWhere('read_at', '>=', now()->subDays($retentionDays));
            });

        $query = $visible();

        if ($request->boolean('unread')) {
            $query->whereNull('read_at');
        }

        // Unread first (never pushed out by newer, already-read items), newest first inside each group.
        $page = $query
            ->orderByRaw('CASE WHEN read_at IS NULL THEN 0 ELSE 1 END')
            ->orderByDesc('id')
            ->paginate($perPage);

        return $this->success($page->items(), 200, [
            'unread_count' => UserNotification::where('user_id', $user->id)->whereNull('read_at')->count(),
            'total' => $page->total(),
            'page' => $page->currentPage(),
            'last_page' => $page->lastPage(),
            'per_page' => $page->perPage(),
            'retention_days' => $retentionDays,
        ]);
    }

    public function markRead(Request $request, UserNotification $userNotification): JsonResponse
    {
        if ($userNotification->user_id !== $request->user()->id) {
            return $this->error('FORBIDDEN', 'Not your notification.', 403);
        }

        if ($userNotification->read_at === null) {
            $userNotification->update(['read_at' => now()]);
        }

        return $this->success($userNotification);
    }

    public function markAllRead(Request $request): JsonResponse
    {
        UserNotification::query()
            ->where('user_id', $request->user()->id)
            ->whereNull('read_at')
            ->update(['read_at' => now()]);

        return $this->success(['ok' => true]);
    }

    private function retentionDays(): int
    {
        return max(1, (int) config('upclift.notifications.read_retention_days', 15));
    }
}
