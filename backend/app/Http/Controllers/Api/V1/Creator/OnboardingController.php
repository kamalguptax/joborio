<?php

namespace App\Http\Controllers\Api\V1\Creator;

use App\Http\Controllers\Controller;
use App\Models\Creator;
use App\Services\Creators\CreatorOnboardingService;
use App\Support\ApiResponse;
use App\Support\PromoteJobTypes;
use Illuminate\Validation\Rule;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;

class OnboardingController extends Controller
{
    use ApiResponse;

    public function __construct(private CreatorOnboardingService $onboarding) {}

    /** Live uniqueness check while the user types / leaves the handle field. */
    public function checkHandle(Request $request): JsonResponse
    {
        $data = $request->validate([
            'handle' => ['required', 'string', 'max:30'],
        ]);

        $handle = Str::lower(trim($data['handle']));
        $handle = preg_replace('/[^a-z0-9_]/', '', $handle) ?? '';

        if (strlen($handle) < 3 || ! preg_match('/^[a-z0-9_]+$/', $handle)) {
            return $this->success([
                'handle' => $handle,
                'available' => false,
                'valid' => false,
                'message' => 'Use 3–30 characters: lowercase letters, numbers, underscore.',
            ]);
        }

        $ownId = $request->user()?->creator?->id;

        $taken = Creator::query()
            ->where('handle', $handle)
            ->when($ownId, fn ($q) => $q->where('id', '!=', $ownId))
            ->exists();

        return $this->success([
            'handle' => $handle,
            'available' => ! $taken,
            'valid' => true,
            'message' => $taken
                ? 'This handle is already taken. Choose another.'
                : 'Handle is available.',
        ]);
    }

    public function store(Request $request): JsonResponse
    {
        $data = $request->validate([
            'handle' => ['required', 'string', 'min:3', 'max:30', 'regex:/^[a-z0-9_]+$/'],
            'bio' => ['required', 'string', 'min:20', 'max:500'],
            'social_links' => ['required', 'array'],
            'social_links.linkedin' => ['nullable', 'string', 'max:500'],
            'social_links.instagram' => ['nullable', 'string', 'max:500'],
            'social_links.youtube' => ['nullable', 'string', 'max:500'],
            'social_links.tiktok' => ['nullable', 'string', 'max:500'],
            'social_links.telegram' => ['nullable', 'string', 'max:500'],
            'social_links.whatsapp' => ['nullable', 'string', 'max:500'],
            'social_links.community' => ['nullable', 'string', 'max:500'],
            'social_links.website' => ['nullable', 'string', 'max:500'],
            'niche_ids' => ['nullable', 'array'],
            'niche_ids.*' => ['integer', 'exists:niches,id'],
            'audience_countries' => ['array'],
            'audience_countries.*' => ['string', 'size:2'],
            'audience_size_estimate' => ['nullable', 'integer', 'min:0'],
            'referral_code' => ['nullable', 'string', 'max:32'],
            'promote_job_types' => ['array'],
            'promote_job_types.*' => ['string', Rule::in(PromoteJobTypes::IDS)],
            'location' => ['nullable', 'string', 'max:160'],
            'location_country_code' => ['nullable', 'string', 'size:2'],
            'goals' => ['nullable', 'array'],
            'goals.*' => ['string', Rule::in(\App\Services\Creators\CreatorOnboardingService::GOALS)],
        ]);

        $creator = $this->onboarding->register($request->user(), $data);

        // register() refuses a second completion, so this goes out once per account.
        app(\App\Services\Auth\AccountApprovalNotifier::class)
            ->onboardingComplete($request->user(), $creator->handle);

        return $this->success([
            'creator' => $creator,
            'public_url' => $creator->publicUrl(),
        ], 201);
    }

    public function update(Request $request): JsonResponse
    {
        $creator = $request->user()->creator;
        if (! $creator) {
            return $this->error('NOT_A_CREATOR', 'Complete creator registration first.', 404);
        }

        $data = $request->validate([
            'bio' => ['nullable', 'string', 'max:500'],
            'profile_photo_path' => ['nullable', 'string', 'max:500'],
            'accent_color' => ['nullable', 'regex:/^#[0-9A-Fa-f]{6}$/'],
            'social_links' => ['sometimes', 'array'],
            'social_links.linkedin' => ['nullable', 'string', 'max:500'],
            'social_links.instagram' => ['nullable', 'string', 'max:500'],
            'social_links.youtube' => ['nullable', 'string', 'max:500'],
            'social_links.tiktok' => ['nullable', 'string', 'max:500'],
            'social_links.telegram' => ['nullable', 'string', 'max:500'],
            'social_links.whatsapp' => ['nullable', 'string', 'max:500'],
            'social_links.community' => ['nullable', 'string', 'max:500'],
            'social_links.website' => ['nullable', 'string', 'max:500'],
            'niche_ids' => ['array'],
            'niche_ids.*' => ['integer', 'exists:niches,id'],
            'audience_countries' => ['array'],
            'audience_countries.*' => ['string', 'size:2'],
            'audience_size_estimate' => ['nullable', 'integer', 'min:0'],
            'location' => ['nullable', 'string', 'max:160'],
            'location_country_code' => ['nullable', 'string', 'size:2'],
            'goals' => ['nullable', 'array'],
            'goals.*' => ['string', Rule::in(\App\Services\Creators\CreatorOnboardingService::GOALS)],
        ]);

        $creator = $this->onboarding->completeOnboarding($creator, $data);

        return $this->success([
            'creator' => $creator,
            'public_url' => $creator->publicUrl(),
            'link_live' => (bool) $creator->onboarding_completed_at,
        ]);
    }
}
