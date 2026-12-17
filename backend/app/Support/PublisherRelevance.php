<?php

namespace App\Support;

use App\Models\Niche;
use App\Models\Program;
use App\Models\Publisher;

/**
 * Match marketplace programs / XML jobs to a publisher's saved niche_ids + job_preferences.
 * Mirrors CreatorRelevance but reads the flat publisher profile shape.
 */
class PublisherRelevance
{
    /**
     * @param  list<array<string, mixed>>  $jobs
     * @param  list<string>  $typeOverride
     * @return list<array<string, mixed>>
     */
    public static function filterJobs(array $jobs, Publisher $publisher, array $typeOverride = []): array
    {
        [$names, $types, $preferRemote] = self::criteria($publisher, $typeOverride);

        if ($names === [] && $types === [] && ! $preferRemote) {
            return $jobs;
        }

        return array_values(array_filter(
            $jobs,
            fn (array $job): bool => CreatorRelevance::jobMatches(
                $job,
                $names,
                $types,
                [],
                $preferRemote,
            ),
        ));
    }

    /**
     * PPC / PPE / PPR are shown to every publisher — preferences only gate jobs.
     */
    public static function isPreferenceExempt(Program $program): bool
    {
        $pricing = strtolower((string) ($program->pricing_model ?? ''));
        if (in_array($pricing, ['ppc', 'ppr', 'ppe'], true)) {
            return true;
        }

        return strtolower((string) ($program->promotion_type ?? '')) === 'post_promote';
    }

    public static function programMatches(Program $program, Publisher $publisher): bool
    {
        // Paid campaign models are never preference-gated.
        if (self::isPreferenceExempt($program)) {
            return true;
        }

        [$names, $types, $preferRemote] = self::criteria($publisher);

        if ($names === [] && $types === [] && ! $preferRemote) {
            return true;
        }

        $listing = $program->listing;
        $promo = strtolower((string) ($program->promotion_type ?? ''));
        $hayParts = [
            $program->title,
            $program->description,
            $listing?->title,
            $listing?->category,
            $listing?->description,
            $listing?->location_label,
            $listing?->company_name,
            $listing?->type,
            $promo,
        ];
        if ($listing?->is_remote) {
            $hayParts[] = 'remote work from home';
        }

        $job = [
            'title' => $program->title ?? $listing?->title ?? '',
            'category' => $listing?->category ?? $promo,
            'jobtype' => $listing?->type ?? '',
            'description_text' => implode(' ', array_filter($hayParts)),
            'location' => $listing?->location_label ?? '',
            'location_label' => $listing?->location_label ?? '',
            'company' => $listing?->company_name ?? '',
            'country' => $listing?->country_code ?? '',
        ];

        // Preferences only apply to job-shaped rows.
        $isJob = $promo === 'job' || $promo === '' || $promo === 'other';
        if (! $isJob) {
            return true;
        }

        return CreatorRelevance::jobMatches($job, $names, $types, [], $preferRemote);
    }

    /**
     * @param  list<string>  $typeOverride
     * @return array{0: list<string>, 1: list<string>, 2: bool}
     */
    public static function criteria(Publisher $publisher, array $typeOverride = []): array
    {
        $nicheIds = array_values(array_unique(array_filter(array_map(
            'intval',
            is_array($publisher->niche_ids) ? $publisher->niche_ids : [],
        ))));

        $names = [];
        if ($nicheIds !== []) {
            $names = Niche::query()
                ->whereIn('id', $nicheIds)
                ->pluck('name')
                ->map(fn ($name) => trim((string) $name))
                ->filter()
                ->values()
                ->all();
        }

        $rawPrefs = array_values(array_filter(array_map(
            'strval',
            is_array($publisher->job_preferences) ? $publisher->job_preferences : [],
        )));

        $preferRemote = in_array('remote', $rawPrefs, true)
            || in_array('work_from_home', $rawPrefs, true)
            || in_array('wfh', $rawPrefs, true);

        $types = $typeOverride !== []
            ? PromoteJobTypes::clean($typeOverride)
            : PromoteJobTypes::clean($rawPrefs);

        return [$names, $types, $preferRemote];
    }

    /**
     * @return array{niche_names: list<string>, job_types: list<string>, prefer_remote: bool}
     */
    public static function summarize(Publisher $publisher): array
    {
        [$names, $types, $preferRemote] = self::criteria($publisher);

        return [
            'niche_names' => $names,
            'job_types' => $types,
            'prefer_remote' => $preferRemote,
        ];
    }
}
