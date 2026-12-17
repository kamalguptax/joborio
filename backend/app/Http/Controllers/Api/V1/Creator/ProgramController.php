<?php

namespace App\Http\Controllers\Api\V1\Creator;

use App\Http\Controllers\Controller;
use App\Models\Program;
use App\Services\Programs\CreatorProgramService;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class ProgramController extends Controller
{
    use ApiResponse;

    public function __construct(private CreatorProgramService $programs) {}

    public function index(Request $request): JsonResponse
    {
        $creator = $request->user()->creator;
        if (! $creator) {
            return $this->error('NOT_A_CREATOR', 'Complete creator registration first.', 404);
        }

        $available = $this->programs->availableFor($creator);
        $joined = $creator->programs()
            ->where('programs.status', 'active')
            ->wherePivot('status', 'active')
            ->with(CreatorProgramService::relations())
            ->get();
        $campaigns = $available->concat($joined)->unique('id')->values();
        $joinedIds = $joined->pluck('id');

        return $this->success([
            'campaigns' => $campaigns->map(function (Program $p) use ($joinedIds) {
                $listing = $p->listing;
                $payload = $p->toArray();
                $media = CreatorProgramService::mediaPayload($p);
                // Always surface media fields (APP_URL / accessors can be easy to miss on clients).
                $payload['creative_url'] = $media['creative_url'];
                $payload['brand_logo_url'] = $media['brand_logo_url'];
                $payload['brand_name'] = $media['brand_name'];
                if ($listing) {
                    $payload['listing'] = array_merge(
                        is_array($payload['listing'] ?? null) ? $payload['listing'] : [
                            'id' => $listing->id,
                            'title' => $listing->title,
                        ],
                        [
                            'ppc_rate_usd' => $listing->ppc_rate_usd,
                            'ppr_rate_usd' => $listing->ppr_rate_usd,
                            'ppa_rate_usd' => $listing->ppa_rate_usd,
                        ],
                    );
                }
                if (is_array($payload['employer'] ?? null)) {
                    $payload['employer']['logo_url'] = $media['brand_logo_url'];
                    if ($media['brand_name'] && empty($payload['employer']['company_name'])) {
                        $payload['employer']['company_name'] = $media['brand_name'];
                    }
                }

                return [
                    'program' => $payload,
                    'joined' => $joinedIds->contains($p->id),
                ];
            }),
        ]);
    }

    public function optIn(Request $request, Program $program): JsonResponse
    {
        $creator = $request->user()->creator;
        if (! $creator) {
            return $this->error('NOT_A_CREATOR', 'Complete creator registration first.', 404);
        }

        $this->programs->optIn($creator, $program);

        return $this->success(['joined' => true], 201);
    }

    public function optOut(Request $request, Program $program): JsonResponse
    {
        $creator = $request->user()->creator;
        if (! $creator) {
            return $this->error('NOT_A_CREATOR', 'Complete creator registration first.', 404);
        }

        $this->programs->optOut($creator, $program);

        return $this->success(['joined' => false]);
    }
}
