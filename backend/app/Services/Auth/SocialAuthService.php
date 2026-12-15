<?php

namespace App\Services\Auth;

use App\Models\User;
use App\Services\Creators\CreatorOnboardingService;
use Illuminate\Support\Str;
use InvalidArgumentException;
use Laravel\Socialite\Contracts\User as SocialiteUser;

class SocialAuthService
{
    /** @var list<string> */
    public const PROVIDERS = ['google', 'linkedin'];

    public function driverName(string $provider): string
    {
        return match ($provider) {
            'google' => 'google',
            'linkedin' => 'linkedin-openid',
            default => throw new InvalidArgumentException("Unsupported provider: {$provider}"),
        };
    }

    public function findOrCreateUser(string $provider, SocialiteUser $socialUser): User
    {
        $column = $this->idColumn($provider);
        $providerId = (string) $socialUser->getId();

        $user = User::query()->where($column, $providerId)->first();
        if ($user) {
            return $this->ready($user);
        }

        $email = $socialUser->getEmail();
        if ($email) {
            $user = User::query()->where('email', $email)->first();
            if ($user) {
                $user->update([
                    $column => $providerId,
                    'email_verified_at' => $user->email_verified_at ?? now(),
                ]);

                return $this->ready($user);
            }
        }

        if (! $email) {
            throw new InvalidArgumentException('Email is required from the provider to create an account.');
        }

        $created = $this->ready(User::create([
            'name' => $socialUser->getName() ?? Str::before($email, '@'),
            'email' => $email,
            'email_verified_at' => now(),
            'password' => Str::password(32),
            $column => $providerId,
            'is_active' => true,
        ]));

        app(AccountApprovalNotifier::class)->welcome($created, 'creator');

        return $created;
    }

    /**
     * Google / LinkedIn on the PUBLISHER signup page.
     * An existing account is returned as-is (the controller checks it really is a
     * publisher); a brand-new email becomes a publisher, never a creator.
     *
     * @return array{0: User, 1: bool} the user and whether it was just created
     */
    public function findOrCreatePublisherUser(string $provider, SocialiteUser $socialUser): array
    {
        $column = $this->idColumn($provider);
        $providerId = (string) $socialUser->getId();
        $email = $socialUser->getEmail();

        $user = User::query()->where($column, $providerId)->first();
        if (! $user && $email) {
            $user = User::query()->where('email', $email)->first();
            if ($user) {
                $user->update([
                    $column => $providerId,
                    'email_verified_at' => $user->email_verified_at ?? now(),
                ]);
            }
        }

        if ($user) {
            if (! $user->is_active) {
                throw new InvalidArgumentException('This account is disabled. Contact support if you need help.');
            }

            return [$user, false];
        }

        if (! $email) {
            throw new InvalidArgumentException('Email is required from the provider to create an account.');
        }

        $created = app(PublisherRegistrationService::class)
            ->registerFromSocial((string) ($socialUser->getName() ?? ''), $email);
        $created->update([$column => $providerId]);

        return [$created, true];
    }

    private function idColumn(string $provider): string
    {
        return match ($provider) {
            'google' => 'google_id',
            'linkedin' => 'linkedin_id',
            default => throw new InvalidArgumentException("Unsupported provider: {$provider}"),
        };
    }

    private function ready(User $user): User
    {
        if (! $user->is_active) {
            $user->loadMissing('employer', 'roles:id,name');
            if ($user->hasRole('employer') || $user->employer) {
                throw new InvalidArgumentException(
                    'Your brand account is awaiting admin approval. You can sign in after it is enabled.',
                );
            }
            throw new InvalidArgumentException('This account is disabled. Contact support if you need help.');
        }

        app(CreatorOnboardingService::class)->ensureForUser($user);
        $user->loadMissing('creator');

        if (
            $user->creator
            && \Illuminate\Support\Facades\Schema::hasColumn('creators', 'approval_status')
            && $user->creator->onboarding_completed_at
        ) {
            $status = $user->creator->approval_status ?? 'pending';
            if ($status === 'rejected') {
                throw new InvalidArgumentException(
                    'Your creator account was not approved. Update your profile links and contact support.',
                );
            }
            // Pending creators may sign in; the API is locked by account.approved until approval.
        }

        return $user;
    }
}
