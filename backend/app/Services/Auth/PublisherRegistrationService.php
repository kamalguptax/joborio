<?php

namespace App\Services\Auth;

use App\Models\Publisher;
use App\Models\PublisherUser;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

class PublisherRegistrationService
{
    public function register(array $data): array
    {
        $username = Str::lower(trim((string) $data['username']));
        if (! preg_match('/^[a-z0-9_]{3,32}$/', $username)) {
            throw ValidationException::withMessages([
                'username' => ['Username must be 3–32 characters: letters, numbers, underscore.'],
            ]);
        }

        if (Publisher::query()->where('username', $username)->exists()) {
            throw ValidationException::withMessages([
                'username' => ['This username is already taken.'],
            ]);
        }

        // Country, network type, niches, job preferences and links are optional at sign-up:
        // the publisher fills them in during onboarding.
        $country = filled($data['country'] ?? null) ? strtoupper((string) $data['country']) : null;
        if ($country !== null && ! in_array($country, Publisher::COUNTRIES, true)) {
            throw ValidationException::withMessages([
                'country' => ['Country must be India, UAE, or USA.'],
            ]);
        }

        $networkType = filled($data['network_type'] ?? null) ? Str::lower((string) $data['network_type']) : null;
        if ($networkType !== null && ! in_array($networkType, Publisher::NETWORK_TYPES, true)) {
            throw ValidationException::withMessages([
                'network_type' => ['Invalid network type.'],
            ]);
        }

        // Registration no longer collects this; default to dashboard (set later in integrations).
        $integration = Str::lower((string) ($data['integration_preference'] ?? 'dashboard'));
        if ($integration === '' || ! in_array($integration, Publisher::INTEGRATIONS, true)) {
            $integration = 'dashboard';
        }

        $nicheIds = array_values(array_unique(array_map('intval', $data['niche_ids'] ?? [])));

        $jobPrefs = array_values(array_unique(array_map('strval', $data['job_preferences'] ?? [])));
        $allowedJobs = ['full_time', 'part_time', 'remote', 'internship', 'fresher'];
        $jobPrefs = array_values(array_intersect($jobPrefs, $allowedJobs));

        $user = DB::transaction(function () use ($data, $username, $country, $networkType, $integration, $nicheIds, $jobPrefs) {
            $user = User::create([
                'name' => trim((string) $data['full_name']),
                'email' => strtolower(trim((string) $data['email'])),
                'password' => Hash::make($data['password']),
                'is_active' => true,
                'email_verified_at' => null,
            ]);

            $user->assignRole('publisher');

            $publisher = Publisher::create([
                'code' => $this->uniqueCode(),
                'username' => $username,
                'display_name' => trim((string) $data['full_name']),
                'country_code' => $country,
                'network_type' => $networkType,
                'social_url' => filled($data['social_url'] ?? null) ? trim((string) $data['social_url']) : null,
                'website_url' => filled($data['website_url'] ?? null) ? trim((string) $data['website_url']) : null,
                'integration_preference' => $integration,
                'niche_ids' => $nicheIds,
                'job_preferences' => $jobPrefs,
                'status' => Publisher::STATUS_SUBMITTED,
                'email_verified_at' => null,
            ]);

            PublisherUser::create([
                'publisher_id' => $publisher->id,
                'user_id' => $user->id,
                'role' => 'owner',
                'is_active' => true,
            ]);

            return $user;
        });

        // No token yet: the email must be verified (6-digit code) before onboarding.
        $otp = app(BrandRegistrationService::class)->issueOtp($user);

        return ['email' => $user->email, 'otp_sent' => $otp['sent'], 'debug_otp' => $otp['debug_otp']];
    }

    /**
     * Publisher account created from Google / LinkedIn (no password form, no captcha).
     * Same shape as register(): publisher role, owner membership, "under review" status.
     * Username is derived from the email and made unique; the publisher can keep it.
     * Signing up through the publisher page counts as accepting the Terms.
     */
    public function registerFromSocial(string $name, string $email): User
    {
        $email = strtolower(trim($email));
        $name = trim($name) !== '' ? trim($name) : Str::before($email, '@');

        $base = substr((string) preg_replace('/[^a-z0-9_]/', '', Str::lower(Str::before($email, '@'))), 0, 24);
        if (strlen($base) < 3) {
            $base = 'pub'.$base;
        }
        $username = $base;
        while (Publisher::query()->where('username', $username)->exists()) {
            $username = $base.random_int(100, 99999);
        }

        return DB::transaction(function () use ($name, $email, $username) {
            $user = User::create([
                'name' => $name,
                'email' => $email,
                'password' => Hash::make(Str::password(32)),
                'is_active' => true,
                'email_verified_at' => now(),
            ]);

            if (\Illuminate\Support\Facades\Schema::hasColumn('users', 'terms_accepted_at')) {
                $user->forceFill(['terms_accepted_at' => now()])->save();
            }

            $user->assignRole('publisher');

            $publisher = Publisher::create([
                'code' => $this->uniqueCode(),
                'username' => $username,
                'display_name' => $name,
                'integration_preference' => 'dashboard',
                'niche_ids' => [],
                'job_preferences' => [],
                'status' => Publisher::STATUS_EMAIL_VERIFIED,
                'email_verified_at' => now(),
            ]);

            PublisherUser::create([
                'publisher_id' => $publisher->id,
                'user_id' => $user->id,
                'role' => 'owner',
                'is_active' => true,
            ]);

            app(AccountApprovalNotifier::class)->welcome($user, 'publisher');

            return $user->load('roles');
        });
    }

    private function uniqueCode(): string
    {
        do {
            $code = 'PUB'.strtoupper(Str::random(6));
        } while (Publisher::query()->where('code', $code)->exists());

        return $code;
    }
}
