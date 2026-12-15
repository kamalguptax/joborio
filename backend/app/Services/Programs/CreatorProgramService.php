<?php

namespace App\Services\Programs;

use App\Models\Creator;
use App\Models\Program;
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

    public function __construct(private ProgramMatchingService $matching) {}

    /**
     * @return \Illuminate\Support\Collection<int, Program>
     */
    public function availableFor(Creator $creator)
    {
        return Program::query()
            ->where('status', 'active')
            ->with(self::relations())
            ->latest('id')
            ->get()
            ->filter(fn (Program $p) => $this->matching->creatorEligible($p, $creator))
            ->values();
    }

    public function optIn(Creator $creator, Program $program): void
    {
        if ($program->status !== 'active') {
            throw ValidationException::withMessages(['program' => ['Program is not active.']]);
        }

        if (! $program->isWithinSchedule()) {
            throw ValidationException::withMessages([
                'program' => ['This campaign is outside its start/expiry window.'],
            ]);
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
