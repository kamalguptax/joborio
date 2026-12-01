<?php

namespace App\Http\Controllers\Api\V1\Public;

use App\Http\Controllers\Controller;
use App\Services\Creators\TopPerformersService;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class LeaderboardController extends Controller
{
    use ApiResponse;

    public function index(Request $request, TopPerformersService $topPerformers): JsonResponse
    {
        $viewerCreatorId = null;
        $user = $request->user('sanctum') ?? $request->user();
        if ($user && method_exists($user, 'creator')) {
            $creator = $user->creator;
            if ($creator?->id) {
                $viewerCreatorId = (int) $creator->id;
            }
        }

        $board = $topPerformers->forPeriod(30, $viewerCreatorId, 25);

        $leaderboard = collect($board['leaders'])->map(fn (array $row) => [
            'rank' => $row['rank'],
            'handle' => $row['handle'],
            'trust_tier' => $row['trust_tier'],
            'verified_clicks_30d' => $row['verified_clicks'],
            'earnings_usd_30d' => $row['earnings_usd'],
            'is_you' => (bool) ($row['is_you'] ?? false),
        ])->values();

        $you = null;
        if ($viewerCreatorId) {
            $you = [
                'rank' => $board['your_rank'],
                'verified_clicks_30d' => $board['your_clicks'],
                'earnings_usd_30d' => $board['your_earnings_usd'],
            ];
        }

        return $this->success([
            'period_days' => $board['period_days'],
            'leaderboard' => $leaderboard,
            'you' => $you,
        ]);
    }
}
