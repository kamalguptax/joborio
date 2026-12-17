<?php

namespace App\Services\Programs;

use App\Models\Creator;
use App\Models\Program;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class CreatorProgramService
{
    /**
     * Only brand fields safe to show creators (never billing / payout details).
     * Columns are checked so a server that has not run every migration cannot 500.
     *
     * @return list<string>
     */
    public static function relations(): array
    {
        $cols = ['id', 'user_id', 'company_name'];
        foreach (['trading_name', 'logo_path'] as $col) {
            if (\Illuminate\Support\Facades\Schema::hasColumn('employers', $col)) {
                $cols[] = $col;
            }
        }

        return [
            'listing',
            'employer:'.implode(',', $cols),
            'employer.user:id,avatar_path',
        ];
    }

    /**
     * Brand logo + campaign creative URLs for creator / publisher campaign cards.
     *
     * @return array{brand_name: string|null, brand_logo_url: string|null, creative_url: string|null}
     */
    public static function mediaPayload(Program $program): array
    {
        $employer = $program->relationLoaded('employer') ? $program->employer : null;
        $listing = $program->relationLoaded('listing') ? $program->listing : null;
        $brand = trim((string) (
            $employer?->trading_name
            ?: $employer?->company_name
            ?: $listing?->company_name
            ?: ''
        ));

        return [
            'brand_name' => $brand !== '' ? $brand : null,
            'brand_logo_url' => $employer?->logo_url,
            'creative_url' => $program->creative_url,
        ];
    }

    public function __construct(private ProgramMatchingService $matching) {}

    /**
     * @return \Illuminate\Support\Collection<int, Program>
     */
    public function availableFor(Creator $creator)
    {
        $programs = Program::query()
            ->where('status', 'active')
            ->with(self::relations())
            ->latest('id')
            ->get()
            ->filter(fn (Program $p) => $this->matching->creatorEligible($p, $creator))
            ->values();

        $this->attachCampaignListings($creator, $programs);

        return $programs;
    }

    /**
     * Put every active campaign on this creator without clearing pins or hides.
     *
     * @param  \Illuminate\Support\Collection<int, Program>  $programs
     */
    private function attachCampaignListings(Creator $creator, $programs): void
    {
        $rows = [];
        foreach ($programs as $program) {
            if (! $program->listing_id) {
                continue;
            }
            $rows[] = [
                'creator_id' => $creator->id,
                'listing_id' => $program->listing_id,
                'is_pinned' => false,
                'is_hidden' => false,
            ];
        }
        if ($rows !== []) {
            DB::table('creator_listing')->insertOrIgnore($rows);
        }
    }

    public function optIn(Creator $creator, Program $program): void
    {
        if ($program->status !== 'active') {
            throw ValidationException::withMessages(['program' => ['Program is not active.']]);
        }

        if (! $this->matching->creatorEligible($program, $creator)) {
            throw ValidationException::withMessages(['program' => ['You do not match this campaign.']]);
        }

        $program->creators()->syncWithoutDetaching([
            $creator->id => [
                'opted_in_at' => now(),
                'status' => 'active',
            ],
        ]);
    }

    public function optOut(Creator $creator, Program $program): void
    {
        $program->creators()->updateExistingPivot($creator->id, ['status' => 'left']);
    }

    /**
     * @return list<string>
     */
    private function allowedTiers(Program $program): array
    {
        $order = ['nano', 'micro', 'mid', 'macro'];
        if (! $program->min_trust_tier) {
            return $order;
        }
        $idx = array_search($program->min_trust_tier, $order, true);

        return $idx === false ? $order : array_slice($order, $idx);
    }
}
