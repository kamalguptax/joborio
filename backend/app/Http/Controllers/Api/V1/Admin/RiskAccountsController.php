<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Controller;
use App\Services\Fraud\AccountRiskService;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/** Creators / publishers whose traffic looks like misuse, with the reasons. */
class RiskAccountsController extends Controller
{
    use ApiResponse;

    public function index(Request $request, AccountRiskService $risk): JsonResponse
    {
        $data = $request->validate([
            'type' => ['sometimes', 'in:all,creator,publisher'],
            'days' => ['sometimes', 'integer', 'min:1', 'max:180'],
            'level' => ['sometimes', 'in:all,high,medium,low'],
            'include_disabled' => ['sometimes', 'boolean'],
        ]);

        $rows = $risk->scan(
            $data['type'] ?? 'all',
            (int) ($data['days'] ?? 30),
            $request->boolean('include_disabled'),
        );

        $level = $data['level'] ?? 'all';
        $counts = ['high' => 0, 'medium' => 0, 'low' => 0];
        foreach ($rows as $r) {
            $counts[$r['level']]++;
        }
        if ($level !== 'all') {
            $rows = array_values(array_filter($rows, fn (array $r) => $r['level'] === $level));
        }

        return $this->success([
            'items' => $rows,
            'counts' => $counts,
            'days' => (int) ($data['days'] ?? 30),
            'thresholds' => ['high' => AccountRiskService::HIGH, 'medium' => AccountRiskService::MEDIUM],
        ]);
    }
}
