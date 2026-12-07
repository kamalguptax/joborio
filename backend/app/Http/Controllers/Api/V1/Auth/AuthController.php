<?php

namespace App\Http\Controllers\Api\V1\Auth;

use App\Http\Controllers\Controller;
use App\Models\User;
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

    public function register(Request $request, CaptchaService $captcha): JsonResponse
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
            'email' => $data['email'],
            'password' => Hash::make($data['password']),
        ]);

        $creator = app(CreatorOnboardingService::class)->ensureForUser($user);
        // Always try to attribute invite at signup (also stores pending_referral_code).
        app(\App\Services\Referrals\ReferralService::class)
            ->attachReferrerOnSignup($creator, $data['referral_code'] ?? null);

        $token = $user->createToken('api')->plainTextToken;

        return $this->success([
            'user' => $user,
            'token' => $token,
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

        if (! $user || ! Hash::check($data['password'], $user->password)) {
            return $this->error('INVALID_CREDENTIALS', 'Invalid email or password.', 401);
        }

        if (! $user->is_active) {
            $user->loadMissing('employer', 'roles:id,name');
            $isBrand = $user->hasRole('employer') || $user->employer !== null;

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

        if (! $isPublisher && ! $isNetworkMember && ! $user->hasRole('employer')) {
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
            if ($status !== 'approved') {
                return $this->error(
                    'ACCOUNT_PENDING_APPROVAL',
                    'Your creator account is awaiting admin approval. Please wait — you can sign in and start activity after it is approved.',
                    403,
                );
            }
        }

        $token = $user->createToken('api')->plainTextToken;

        $user->load('creator', 'publisherUsers.publisher');
        if ($user->creator && $request->ip()) {
            \Illuminate\Support\Facades\Cache::put(
                'upclift:creator:self_ip:'.$user->creator->id,
                $request->ip(),
                now()->addDays(90),
            );
        }

        return $this->success([
            'user' => $user->load('creator.niches', 'employer', 'roles', 'publisherUsers.publisher'),
            'token' => $token,
        ]);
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

        if (! $user || ! Hash::check($data['password'], $user->password)) {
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
        $user->setAttribute('admin_session', \App\Http\Middleware\EnsureAdminSession::isAdminSession($request));

        return $this->success($user);
    }
}
