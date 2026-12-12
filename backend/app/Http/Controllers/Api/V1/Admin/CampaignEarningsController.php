<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Controller;
use App\Services\Earnings\CampaignEarningsService;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class CampaignEarningsController extends Controller
{
    use ApiResponse;

    public function __construct(private CampaignEarningsService $earnings) {}

    public function index(): JsonResponse
    {
        return $this->success($this->earnings->adminOverview());
    }

    /**
     * Creators + amounts for one campaign (or organic).
     * Use program_id=organic or omit / null for XML organic jobs.
     */
    public function creators(Request $request): JsonResponse
    {
        $programId = $this->resolveProgramId($request->input('program_id'));

        return $this->success($this->earnings->creatorsForProgram($programId));
    }

    /**
     * Push approved earnings for this campaign into creator wallets (payable).
     * Body: { program_id: number|"organic", creator_ids?: number[] }
     */
    public function pushToWallet(Request $request): JsonResponse
    {
        $data = $request->validate([
            'program_id' => ['nullable'],
            'creator_ids' => ['sometimes', 'array'],
            'creator_ids.*' => ['integer', 'min:1'],
        ]);

        $programId = $this->resolveProgramId($data['program_id'] ?? $request->input('program_id'));
        $creatorIds = isset($data['creator_ids']) ? array_values($data['creator_ids']) : null;

        $result = $this->earnings->pushCampaignToWallets($programId, $creatorIds);

        return $this->success($result);
    }

    private function resolveProgramId(mixed $raw): ?int
    {
        if ($raw === null || $raw === '' || $raw === 'organic' || $raw === '0') {
            return null;
        }

        return (int) $raw;
    }
}
