<?php

namespace App\Services\Programs;

use App\Models\Creator;
use App\Models\Program;
use Illuminate\Support\Collection;

class ProgramMatchingService
{
    /**
     * @return array{matched_count: int, avg_fit_score: float, sample_tiers: array<string, int>}
     */
    public function preview(Program $program): array
    {
        $creators = $this->matchedCreators($program);
        $scores = $creators->map(fn (Creator $c) => $this->fitScore($program, $c));

        $tierCounts = $creators->groupBy('trust_tier')->map->count()->all();

        return [
            'matched_count' => $creators->count(),
            'avg_fit_score' => $scores->isEmpty() ? 0 : round($scores->avg(), 1),
            'sample_tiers' => $tierCounts,
        ];
    }

    /**
     * @return Collection<int, Creator>
     */
    public function matchedCreators(Program $program): Collection
    {
        $query = Creator::query()->whereHas('user', fn ($q) => $q->where('is_active', true));

        $nicheIds = collect($program->target_niche_ids ?? [])->filter();
        if ($nicheIds->isNotEmpty()) {
            // Strict: only creators who opted into one of the campaign categories.
            $query->whereHas('niches', fn ($q) => $q->whereIn('niches.id', $nicheIds));
        }

        $countries = collect($program->target_countries ?? [])->filter()->map(fn ($c) => strtoupper((string) $c));
        if ($countries->isNotEmpty()) {
            $query->where(function ($q) use ($countries) {
                foreach ($countries as $i => $code) {
                    if ($i === 0) {
                        $q->whereJsonContains('audience_countries', $code);
                    } else {
                        $q->orWhereJsonContains('audience_countries', $code);
                    }
                }
            });
        }

        return $query->limit(500)->get();
    }

    /**
     * Every launched (active) campaign is visible to every creator. Niche / country targeting
     * only affects fit score and brand-side reach previews, never visibility.
     */
    public function creatorEligible(Program $program, Creator $creator): bool
    {
        if ($program->status !== 'active') {
            return false;
        }

        return $program->isWithinSchedule();
    }

    public function fitScore(Program $program, Creator $creator): float
    {
        $score = 50.0;
        $nicheIds = collect($program->target_niche_ids ?? []);
        if ($nicheIds->isNotEmpty()) {
            $overlap = $creator->niches()->whereIn('niches.id', $nicheIds)->count();
            $score += min(30, $overlap * 15);
        }

        $countries = collect($program->target_countries ?? [])->map(fn ($c) => strtoupper((string) $c));
        $audience = collect($creator->audience_countries ?? [])->map(fn ($c) => strtoupper((string) $c));
        if ($countries->isNotEmpty() && $audience->intersect($countries)->isNotEmpty()) {
            $score += 20;
        }

        return min(100, $score);
    }

    /**
     * @return list<string>
     */
    private function tiersAtOrAbove(string $tier): array
    {
        $order = ['nano', 'micro', 'mid', 'macro'];
        $idx = array_search($tier, $order, true);

        return $idx === false ? $order : array_slice($order, $idx);
    }
}
