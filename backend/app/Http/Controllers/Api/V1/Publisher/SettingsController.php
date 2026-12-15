<?php

namespace App\Http\Controllers\Api\V1\Publisher;

use App\Http\Controllers\Controller;
use App\Models\Publisher;
use App\Services\Auth\PasswordChangeOtpService;
use App\Services\Listings\JobPreferenceMatchingService;
use App\Support\ApiResponse;
use App\Support\PublisherAccess;
use App\Support\PublisherRelevance;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Rules\Password;
use Laravel\Sanctum\PersonalAccessToken;

class SettingsController extends Controller
{
    use ApiResponse;

    public function show(Request $request): JsonResponse
    {
        $membership = PublisherAccess::membership($request->user());
        $publisher = $membership->publisher;
        $user = $request->user();

        return $this->success([
            'user' => [
                'id' => $user->id,
                'name' => $user->name,
                'email' => $user->email,
            ],
            'membership' => [
                'role' => $membership->role,
            ],
            'publisher' => $this->serializePublisher($publisher),
            'sessions' => $this->sessionsFor($user, $request),
        ]);
    }

    public function updateProfile(Request $request): JsonResponse
    {
        PublisherAccess::assertOwner($request->user(), 'Only the publisher owner can update account settings.');
        $membership = PublisherAccess::membership($request->user());
        $publisher = $membership->publisher;
        $user = $request->user();

        $data = $request->validate([
            'full_name' => ['sometimes', 'string', 'max:120'],
            'country_code' => ['sometimes', 'string', Rule::in(Publisher::COUNTRIES)],
            'network_type' => ['sometimes', 'string', Rule::in(Publisher::NETWORK_TYPES)],
            'social_url' => ['sometimes', 'url', 'max:500'],
            'website_url' => ['sometimes', 'url', 'max:500'],
            'niche_ids' => ['sometimes', 'array', 'min:1'],
            'niche_ids.*' => ['integer', 'exists:niches,id'],
            'job_preferences' => ['sometimes', 'array', 'min:1'],
            'job_preferences.*' => ['string', 'in:full_time,part_time,remote,internship,fresher'],
            'notification_preferences' => ['sometimes', 'array'],
            'notification_preferences.email_invites' => ['sometimes', 'boolean'],
            'notification_preferences.email_campaigns' => ['sometimes', 'boolean'],
            'notification_preferences.email_settlements' => ['sometimes', 'boolean'],
            'notification_preferences.email_security' => ['sometimes', 'boolean'],
        ]);

        if (isset($data['full_name'])) {
            $user->name = $data['full_name'];
            $user->save();
            $publisher->display_name = $data['full_name'];
        }

        foreach (['country_code', 'network_type', 'social_url', 'website_url', 'niche_ids', 'job_preferences'] as $field) {
            if (array_key_exists($field, $data)) {
                $publisher->{$field} = $data[$field];
            }
        }

        if (isset($data['notification_preferences'])) {
            $current = is_array($publisher->notification_preferences)
                ? $publisher->notification_preferences
                : $this->defaultNotifications();
            $publisher->notification_preferences = array_merge(
                $current,
                $data['notification_preferences'],
            );
        }

        $publisher->save();

        return $this->success([
            'publisher' => $this->serializePublisher($publisher->fresh()),
            'user' => [
                'id' => $user->id,
                'name' => $user->name,
                'email' => $user->email,
            ],
            'message' => 'Profile updated.',
        ]);
    }

    /**
     * Final onboarding step. Only now does the publisher enter the admin approval queue.
     * Requires the profile basics and at least one social media link.
     */
    public function completeOnboarding(Request $request): JsonResponse
    {
        PublisherAccess::assertOwner($request->user(), 'Only the publisher owner can complete onboarding.');
        $publisher = PublisherAccess::membership($request->user())->publisher;

        $errors = [];
        if (! $publisher->country_code) {
            $errors['country_code'] = ['Select a country.'];
        }
        if (! $publisher->network_type) {
            $errors['network_type'] = ['Select a network type.'];
        }
        if (empty($publisher->niche_ids)) {
            $errors['niche_ids'] = ['Select at least one audience niche.'];
        }
        if (empty($publisher->job_preferences)) {
            $errors['job_preferences'] = ['Select at least one job preference.'];
        }
        if (! filled($publisher->social_url)) {
            $errors['social_url'] = ['Add your social media link.'];
        }
        if ($errors !== []) {
            return $this->error('VALIDATION_ERROR', 'Complete your profile before finishing onboarding.', 422, $errors);
        }

        if ($publisher->onboarding_completed_at === null) {
            $publisher->onboarding_completed_at = now();
            $publisher->save();
        }

        return $this->success([
            'publisher' => $this->serializePublisher($publisher->fresh()),
            'message' => 'Onboarding complete. Your account is now under review.',
        ]);
    }

    /** Platform listings matching this publisher's niches + job preferences. */
    public function preferredJobs(Request $request, JobPreferenceMatchingService $matching): JsonResponse
    {
        $publisher = PublisherAccess::publisher($request->user());
        [$names, $types, $preferRemote] = PublisherRelevance::criteria($publisher);
        $nicheIds = array_values(array_unique(array_filter(array_map(
            'intval',
            is_array($publisher->niche_ids) ? $publisher->niche_ids : [],
        ))));

        $jobs = $matching->preferredListings(
            $nicheIds,
            [],
            $preferRemote,
            24,
            $types,
        );

        return $this->success([
            'jobs' => $jobs,
            'preference_filter' => [
                'niche_names' => $names,
                'job_types' => $types,
                'prefer_remote' => $preferRemote,
            ],
        ]);
    }

    public function sendPasswordOtp(Request $request, PasswordChangeOtpService $otp): JsonResponse
    {
        $user = $request->user();
        PublisherAccess::membership($user);

        $result = $otp->issue($user);
        if (! $result['sent']) {
            return $this->error('OTP_NOT_SENT', 'We could not email the code. Please try again shortly.', 503);
        }

        $payload = [
            'message' => 'We sent a 6-digit code to your email.',
            'otp_sent' => true,
        ];
        if ($result['debug_otp'] !== null) {
            $payload['debug_otp'] = $result['debug_otp'];
        }

        return $this->success($payload);
    }

    public function updatePassword(Request $request, PasswordChangeOtpService $otp): JsonResponse
    {
        $user = $request->user();
        // Any publisher team member may change their own login password.
        PublisherAccess::membership($user);

        $data = $request->validate([
            'otp' => ['required', 'string', 'size:6'],
            'current_password' => ['required', 'string'],
            'password' => ['required', 'confirmed', Password::defaults()],
        ]);

        if (! Hash::check($data['current_password'], $user->password)) {
            return $this->error('INVALID_PASSWORD', 'Current password is incorrect.', 422);
        }

        $otp->assertValid($user, $data['otp']);

        $user->password = Hash::make($data['password']);
        $user->save();

        // Invalidate other sessions after password change.
        $currentId = $user->currentAccessToken()?->id;
        $user->tokens()->when($currentId, fn ($q) => $q->where('id', '!=', $currentId))->delete();

        return $this->success(['message' => 'Password updated. Other sessions were signed out.']);
    }

    public function revokeOtherSessions(Request $request): JsonResponse
    {
        $user = $request->user();
        PublisherAccess::publisher($user);

        $currentId = $user->currentAccessToken()?->id;
        $deleted = $user->tokens()
            ->when($currentId, fn ($q) => $q->where('id', '!=', $currentId))
            ->delete();

        return $this->success([
            'revoked' => $deleted,
            'sessions' => $this->sessionsFor($user->fresh(), $request),
            'message' => 'Other sessions signed out.',
        ]);
    }

    private function serializePublisher(Publisher $publisher): array
    {
        $prefs = is_array($publisher->notification_preferences)
            ? array_merge($this->defaultNotifications(), $publisher->notification_preferences)
            : $this->defaultNotifications();

        return [
            'id' => $publisher->id,
            'code' => $publisher->code,
            'username' => $publisher->username,
            'display_name' => $publisher->display_name,
            'country_code' => $publisher->country_code,
            'network_type' => $publisher->network_type,
            'social_url' => $publisher->social_url,
            'website_url' => $publisher->website_url,
            'integration_preference' => $publisher->integration_preference,
            'niche_ids' => $publisher->niche_ids ?? [],
            'job_preferences' => $publisher->job_preferences ?? [],
            'notification_preferences' => $prefs,
            'status' => $publisher->status,
            'status_label' => $publisher->statusLabel(),
            'onboarding_completed_at' => optional($publisher->onboarding_completed_at)?->toIso8601String(),
            'is_activated' => $publisher->isActivated(),
        ];
    }

    /**
     * @return array{email_invites: bool, email_campaigns: bool, email_settlements: bool, email_security: bool}
     */
    private function defaultNotifications(): array
    {
        return [
            'email_invites' => true,
            'email_campaigns' => true,
            'email_settlements' => true,
            'email_security' => true,
        ];
    }

    /**
     * @return list<array{id: int, name: string, last_used_at: ?string, created_at: ?string, is_current: bool}>
     */
    private function sessionsFor($user, Request $request): array
    {
        $currentId = $request->user()?->currentAccessToken()?->id;

        return $user->tokens()
            ->latest('id')
            ->limit(20)
            ->get()
            ->map(fn (PersonalAccessToken $t) => [
                'id' => $t->id,
                'name' => $t->name,
                'last_used_at' => optional($t->last_used_at)?->toIso8601String(),
                'created_at' => optional($t->created_at)?->toIso8601String(),
                'is_current' => $currentId !== null && (int) $t->id === (int) $currentId,
            ])
            ->all();
    }
}
