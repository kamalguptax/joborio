<?php

namespace App\Services\Auth;

use App\Mail\AdminPasswordResetOtpMail;
use App\Models\User;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Mail;
use Illuminate\Validation\ValidationException;

/** Email OTP for "forgot password" on the master dashboard. Code is stored hashed, expires, 5 tries. */
class AdminPasswordResetService
{
    public const TTL_MINUTES = 10;

    public const RESEND_SECONDS = 30;

    public const MAX_ATTEMPTS = 5;

    /**
     * Emails a fresh code.
     *
     * @return null|string null when sent, otherwise the mail error text
     */
    public function issue(User $user): ?string
    {
        if (Cache::has($this->key($user, 'cooldown'))) {
            throw ValidationException::withMessages([
                'email' => ['Please wait '.self::RESEND_SECONDS.' seconds before requesting another code.'],
            ]);
        }

        $otp = (string) random_int(100000, 999999);

        try {
            Mail::to($user->email)->send(new AdminPasswordResetOtpMail(
                $user->name ?: 'there',
                $otp,
                self::TTL_MINUTES,
            ));
        } catch (\Throwable $e) {
            report($e);

            return $e->getMessage();
        }

        // Only store the code once the email really went out.
        Cache::put($this->key($user, 'hash'), Hash::make($otp), now()->addMinutes(self::TTL_MINUTES));
        Cache::forget($this->key($user, 'attempts'));
        Cache::put($this->key($user, 'cooldown'), true, now()->addSeconds(self::RESEND_SECONDS));

        return null;
    }

    /** Throws unless $otp is the current code; a correct code is used up. */
    public function assertValid(User $user, string $otp): void
    {
        $hashKey = $this->key($user, 'hash');
        $attemptsKey = $this->key($user, 'attempts');

        if ((int) Cache::get($attemptsKey, 0) >= self::MAX_ATTEMPTS) {
            Cache::forget($hashKey);
            throw ValidationException::withMessages(['otp' => ['Too many wrong codes. Request a new one.']]);
        }

        $hash = Cache::get($hashKey);
        if (! $hash || ! Hash::check(trim($otp), $hash)) {
            Cache::put($attemptsKey, (int) Cache::get($attemptsKey, 0) + 1, now()->addMinutes(self::TTL_MINUTES));
            throw ValidationException::withMessages(['otp' => ['Wrong or expired code.']]);
        }

        Cache::forget($hashKey);
        Cache::forget($attemptsKey);
    }

    private function key(User $user, string $part): string
    {
        return 'upclift:admin_reset:'.$user->id.':'.$part;
    }
}
