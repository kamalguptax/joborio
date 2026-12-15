<?php

namespace App\Services\Auth;

use App\Mail\AccountApprovedMail;
use App\Mail\AccountStatusChangedMail;
use App\Mail\OnboardingCompleteMail;
use App\Mail\WelcomeMail;
use App\Models\User;
use App\Models\UserNotification;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Mail;
use Throwable;

/** Tells a creator / publisher (in-app + email) that an admin has verified their account. */
class AccountApprovalNotifier
{
    /**
     * Welcome email after signup. Sent once the response has gone out, so a slow or
     * failing mail server never delays or breaks registration.
     *
     * @param 'creator'|'publisher' $kind
     */
    public function welcome(User $user, string $kind): void
    {
        $name = (string) $user->name;
        $email = (string) $user->email;
        if ($email === '') {
            return;
        }

        dispatch(function () use ($name, $email, $kind, $user) {
            try {
                Mail::to($email)->send(new WelcomeMail($name, $email, $kind));
            } catch (Throwable $e) {
                Log::warning('upclift.welcome_email_failed', [
                    'user_id' => $user->id,
                    'error' => $e->getMessage(),
                ]);
            }
        })->afterResponse();
    }

    /**
     * "Your profile is complete" email, sent right after creator onboarding is saved.
     * Runs after the response so a slow mail server never delays onboarding.
     */
    public function onboardingComplete(User $user, ?string $handle = null): void
    {
        $name = (string) $user->name;
        $email = (string) $user->email;
        if ($email === '') {
            return;
        }

        dispatch(function () use ($name, $email, $handle, $user) {
            try {
                Mail::to($email)->send(new OnboardingCompleteMail($name, $email, $handle));
            } catch (Throwable $e) {
                Log::warning('upclift.onboarding_complete_email_failed', [
                    'user_id' => $user->id,
                    'error' => $e->getMessage(),
                ]);
            }
        })->afterResponse();
    }

    /** @param 'creator'|'publisher' $kind */
    public function approved(User $user, string $kind): void
    {
        try {
            UserNotification::create([
                'user_id' => $user->id,
                'type' => 'account_approved',
                'title' => 'Your account is verified',
                'body' => 'Your '.$kind.' account has been verified. Your dashboard is now unlocked.',
                'meta' => ['kind' => $kind],
            ]);
        } catch (Throwable $e) {
            report($e);
        }

        if (! $user->email) {
            return;
        }

        try {
            Mail::to($user->email)->send(new AccountApprovedMail($user, $kind));
        } catch (Throwable $e) {
            Log::warning('upclift.account_approved_email_failed', [
                'user_id' => $user->id,
                'error' => $e->getMessage(),
            ]);
        }
    }

    /**
     * Which kind of account this user mainly is, for wording and the login link.
     *
     * @return 'creator'|'publisher'|'brand'
     */
    public function kindFor(User $user): string
    {
        if ($user->hasRole('publisher') || $user->publisherUsers()->where('is_active', true)->exists()) {
            return 'publisher';
        }
        if ($user->hasRole('employer') && ! $user->creator()->exists()) {
            return 'brand';
        }

        return 'creator';
    }

    /**
     * Any admin change to an account: in-app notification + email to the user.
     *
     * @param  'final_warning'|'activated'|'disabled'|'rejected'|'pending'|'name_changed'  $event
     * @param  array{reason?: ?string, old_name?: ?string, new_name?: ?string, grace_hours?: ?int}  $extra
     */
    public function statusChanged(User $user, string $event, array $extra = []): void
    {
        $kind = $this->kindFor($user);
        $base = rtrim((string) config('upclift.frontend_url'), '/');
        $loginUrl = $base.match ($kind) {
            'publisher' => '/publisher/login',
            'brand' => '/brand/login',
            default => '/creator/login',
        };
        $reason = isset($extra['reason']) && trim((string) $extra['reason']) !== ''
            ? trim((string) $extra['reason'])
            : null;

        $graceHours = (int) ($extra['grace_hours'] ?? 0);

        [$title, $message, $buttonLabel, $buttonUrl] = match ($event) {
            'final_warning' => [
                'Final warning: your account may be disabled',
                'This is a last warning about your '.$kind.' account. If the issue below is not fixed, '
                    .'our team will disable your account'
                    .($graceHours > 0 ? ' after '.$graceHours.' hours' : ' without further notice')
                    .'. You will not be able to sign in or earn while it is disabled. '
                    .'If you think this is a mistake, please contact support right away.',
                'Contact support',
                $base.'/contact',
            ],
            'activated' => [
                'Your account is active',
                'Your '.$kind.' account has been activated by our team. You can sign in and use your dashboard again.',
                'Sign in',
                $loginUrl,
            ],
            'disabled' => [
                'Your account has been disabled',
                'Your '.$kind.' account has been disabled by our team, after the final warning we sent you. You will not be able to sign in until it is enabled again. The reason is shown below.',
                'Contact support',
                $base.'/contact',
            ],
            'rejected' => [
                'Your account was not approved',
                'Your '.$kind.' account was reviewed and not approved, so it is disabled for now. Update your profile details and contact support if you would like it reviewed again.',
                'Contact support',
                $base.'/contact',
            ],
            'pending' => [
                'Your account is under review',
                'Your '.$kind.' account has been moved back to review by our team. Some features stay locked until it is verified again.',
                'Open my account',
                $loginUrl,
            ],
            default => [
                'Your account details were updated',
                'Our team updated your account name'
                    .(isset($extra['old_name'], $extra['new_name'])
                        ? ' from "'.$extra['old_name'].'" to "'.$extra['new_name'].'".'
                        : '.'),
                'Open my account',
                $loginUrl,
            ],
        };

        try {
            UserNotification::create([
                'user_id' => $user->id,
                'type' => 'account_'.$event,
                'title' => $title,
                'body' => $message.($reason ? ' Reason: '.$reason : ''),
                'meta' => ['kind' => $kind, 'event' => $event],
            ]);
        } catch (Throwable $e) {
            report($e);
        }

        if (! $user->email) {
            return;
        }

        try {
            Mail::to($user->email)->send(new AccountStatusChangedMail(
                $user,
                $title.' — '.config('app.name'),
                $title,
                $message,
                $reason,
                $buttonLabel,
                $buttonUrl,
            ));
        } catch (Throwable $e) {
            Log::warning('upclift.account_status_email_failed', [
                'user_id' => $user->id,
                'event' => $event,
                'error' => $e->getMessage(),
            ]);
        }
    }
}
