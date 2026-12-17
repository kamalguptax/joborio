<?php

namespace App\Http\Controllers\Api\V1\Auth;

use App\Http\Controllers\Controller;
use App\Models\User;
use App\Services\Auth\BrandRegistrationService;
use App\Services\Auth\CaptchaService;
use App\Services\Auth\LoginRoleGuard;
use App\Services\Creators\CreatorOnboardingService;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Schema;
use Illuminate\Validation\Rules\Password;

class AuthController extends Controller
{
    use ApiResponse;

    /** Live check used by signup forms while the user types / leaves the email field. */
    public function checkEmail(Request $request): JsonResponse
    {
        $data = $request->validate([
            'email' => ['required', 'string', 'max:255'],
        ]);

        $email = strtolower(trim($data['email']));

        if (! filter_var($email, FILTER_VALIDATE_EMAIL)) {
            return $this->success([
                'email' => $email,
                'available' => false,
                'valid' => false,
                'message' => 'Enter a valid email address.',
            ]);
        }

        $taken = User::query()->whereRaw('LOWER(email) = ?', [$email])->exists();

        return $this->success([
            'email' => $email,
            'available' => ! $taken,
            'valid' => true,
            'message' => $taken
                ? 'This email is already registered. Sign in or use a different email.'
                : 'Email is available.',
        ]);
    }

    public function register(
        Request $request,
        CaptchaService $captcha,
        BrandRegistrationService $otps,
    ): JsonResponse
    {
        $data = $request->validate([
            'name' => ['required', 'string', 'max:120'],
            'email' => ['required', 'email', 'max:255', 'unique:users,email'],
            'password' => ['required', Password::defaults()],
            'captcha_id' => ['required', 'string'],
            'captcha_answer' => ['required', 'string'],
            'referral_code' => ['nullable', 'string', 'max:32'],
        ], [
            'email.unique' => 'This email is already registered. Sign in or use a different email.',
        ]);

        $captcha->assertValid((string) $data['captcha_id'], (string) $data['captcha_answer']);

        $user = User::create([
            'name' => $data['name'],
            'email' => strtolower(trim($data['email'])),
            'password' => Hash::make($data['password']),
        ]);

        $creator = app(CreatorOnboardingService::class)->ensureForUser($user);
        // Always try to attribute invite at signup (also stores pending_referral_code).
        app(\App\Services\Referrals\ReferralService::class)
            ->attachReferrerOnSignup($creator, $data['referral_code'] ?? null);

        // No token yet: the email must be verified (6-digit code) before onboarding.
        // The "profile complete" email is sent when onboarding finishes.
        $otp = $otps->issueOtp($user);

        return $this->success([
            'verification_required' => true,
            'email' => $user->email,
            'message' => 'Account created. Check your email for the verification code.',
            'otp_sent' => $otp['sent'],
            'debug_otp' => $otp['debug_otp'],
        ], 201);
    }

    public function login(Request $request, CaptchaService $captcha, LoginRoleGuard $roles): JsonResponse
    {
        $data = $request->validate([
            'email' => ['required', 'email'],
            'password' => ['required'],
            'captcha_id' => ['required', 'string'],
            'captcha_answer' => ['required', 'string'],
            // Sent by /creator/login (creator) and /brand/login (employer).
            // Absent on the universal /login page, which accepts any account.
            'login_as' => ['nullable', 'string', 'in:'.implode(',', LoginRoleGuard::ROLES)],
        ]);

        $captcha->assertValid($data['captcha_id'], $data['captcha_answer']);

        $user = User::where('email', $data['email'])->first();

        if (! $user || ! $this->passwordMatches($data['password'], $user->password)) {
            return $this->error('INVALID_CREDENTIALS', 'Invalid email or password.', 401);
        }

        if (! $user->is_active) {
            $user->loadMissing('employer', 'roles:id,name');
            $isBrand = $user->hasRole('employer') || $user->employer !== null;

            // A brand that never entered its code is sent to the verify page, not told to wait.
            if ($isBrand && $user->email_verified_at === null) {
                return $this->verifyFirst($user, '/brand/verify');
            }

            return $this->error(
                $isBrand ? 'ACCOUNT_PENDING_APPROVAL' : 'ACCOUNT_DISABLED',
                $isBrand
                    ? 'Your brand account is awaiting admin approval. You can sign in after it is enabled.'
                    : 'This account is disabled. Contact support if you need help.',
                403,
            );
        }

        // Role-specific login page: refuse other account types before any token
        // is issued (and before a creator profile could be auto-created below).
        $loginAs = LoginRoleGuard::normalize($data['login_as'] ?? null);
        if ($loginAs !== null && ! $roles->allows($user, $loginAs)) {
            $mismatch = $roles->mismatch($user, $loginAs);

            return $this->error('ROLE_MISMATCH', $mismatch['message'], 403, $mismatch['details']);
        }

        // Admin-only accounts never sign in through the public logins:
        // the master dashboard has its own page, /admin/login.
        if ($roles->isAdminOnly($user)) {
            return $this->error(
                'USE_ADMIN_LOGIN',
                'Admin accounts sign in at /admin/login.',
                403,
                ['use_login_path' => '/admin/login'],
            );
        }

        $isPublisher = $user->hasRole('publisher')
            || $user->publisherUsers()->where('is_active', true)->exists();
        $isNetworkMember = $user->hasRole('network_member')
            || \App\Models\NetworkMember::query()
                ->where('user_id', $user->id)
                ->where('status', 'active')
                ->exists();

        if (
            $user->email_verified_at === null
            && $user->publisherUsers()->where('is_active', true)->where('role', 'owner')->exists()
        ) {
            return $this->verifyFirst($user, '/publisher/verify');
        }

        if (! $isPublisher && ! $isNetworkMember && ! $user->hasRole('employer')) {
            // Creators must confirm their email before they can sign in / onboard.
            if ($user->email_verified_at === null) {
                return $this->verifyFirst($user, '/creator/verify');
            }

            app(CreatorOnboardingService::class)->ensureForUser($user);
        }

        $user->loadMissing('creator');
        if (
            $user->creator
            && Schema::hasColumn('creators', 'approval_status')
            && $user->creator->onboarding_completed_at
        ) {
            $status = $user->creator->approval_status ?? 'pending';
            if ($status === 'rejected') {
                return $this->error(
                    'ACCOUNT_REJECTED',
                    'Your creator account was not approved. Update your profile links and contact support.',
                    403,
                );
            }
            // Pending creators may sign in: the dashboard shows an "under verification" screen
            // and the API stays locked (account.approved middleware) until an admin approves.
        }

        $token = $user->createToken('api')->plainTextToken;

        $user->load('creator', 'publisherUsers.publisher');
        if ($user->creator && $request->ip()) {
            // Only used to spot self-clicks. A broken cache (missing table, unwritable
            // folder) must never stop someone from signing in.
            try {
                \Illuminate\Support\Facades\Cache::put(
                    'upclift:creator:self_ip:'.$user->creator->id,
                    $request->ip(),
                    now()->addDays(90),
                );
            } catch (\Throwable $e) {
                report($e);
            }
        }

        return $this->success([
            'user' => $user->load('creator.niches', 'employer', 'roles', 'publisherUsers.publisher'),
            'token' => $token,
        ]);
    }

    /**
     * Hash::check throws (instead of returning false) when a stored hash is not bcrypt,
     * which turned a normal wrong-password / imported-account login into a 500.
     */
    private function passwordMatches(string $plain, ?string $hash): bool
    {
        if ($hash === null || $hash === '') {
            return false;
        }

        try {
            return Hash::check($plain, $hash);
        } catch (\Throwable) {
            return password_verify($plain, $hash);
        }
    }

    /** Sends a fresh code and tells the frontend which verify page to open. */
    private function verifyFirst(User $user, string $verifyPath): JsonResponse
    {
        $otp = app(BrandRegistrationService::class)->issueOtp($user);

        return $this->error(
            'EMAIL_NOT_VERIFIED',
            'Please verify your email first. We sent a new code to '.$user->email.'.',
            403,
            ['email' => $user->email, 'verify_path' => $verifyPath, 'debug_otp' => $otp['debug_otp']],
        );
    }

    /**
     * Master dashboard (admin console) login. Only accounts with the `admin` role get a token here;
     * everyone else is refused before any token is issued.
     */
    public function adminLogin(Request $request, CaptchaService $captcha): JsonResponse
    {
        $data = $request->validate([
            'email' => ['required', 'email'],
            'password' => ['required'],
            'captcha_id' => ['required', 'string'],
            'captcha_answer' => ['required', 'string'],
        ]);

        $captcha->assertValid($data['captcha_id'], $data['captcha_answer']);

        $user = User::where('email', $data['email'])->first();

        if (! $user || ! $this->passwordMatches($data['password'], $user->password)) {
            return $this->error('INVALID_CREDENTIALS', 'Invalid email or password.', 401);
        }

        if (! $user->is_active) {
            return $this->error('ACCOUNT_DISABLED', 'Account is disabled.', 403);
        }

        if (! $user->hasRole('admin')) {
            return $this->error('NOT_ADMIN', 'This account does not have admin access.', 403);
        }

        $token = $user->createToken('admin')->plainTextToken;

        return $this->success([
            'user' => $user->load('roles'),
            'token' => $token,
        ]);
    }

    public function logout(Request $request): JsonResponse
    {
        $request->user()->currentAccessToken()?->delete();

        return $this->success(['message' => 'Logged out']);
    }

    public function me(Request $request): JsonResponse
    {
        $user = $request->user()->load('creator.niches', 'employer', 'roles', 'publisherUsers.publisher');
        // True only for a token issued by /auth/admin/login (master dashboard).
        // Clone so this display-only flag can never be saved as a users column.
        $user = clone $user;
        $user->setAttribute('admin_session', \App\Http\Middleware\EnsureAdminSession::isAdminSession($request));

        return $this->success($user);
    }
}
