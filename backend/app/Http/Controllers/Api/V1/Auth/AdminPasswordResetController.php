<?php

namespace App\Http\Controllers\Api\V1\Auth;

use App\Http\Controllers\Controller;
use App\Models\User;
use App\Services\Auth\AdminPasswordResetService;
use App\Services\Auth\CaptchaService;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Validation\Rules\Password;
use Illuminate\Validation\ValidationException;

/** Forgot password for the master dashboard: email OTP, then a new password. */
class AdminPasswordResetController extends Controller
{
    use ApiResponse;

    public function sendOtp(Request $request, CaptchaService $captcha, AdminPasswordResetService $otp): JsonResponse
    {
        $data = $request->validate([
            'email' => ['required', 'email'],
            'captcha_id' => ['required', 'string'],
            'captcha_answer' => ['required', 'string'],
        ]);
        $captcha->assertValid($data['captcha_id'], $data['captcha_answer']);

        $user = $this->adminByEmail($data['email']);

        // Same answer whether or not the email is an admin, so it cannot be used to probe accounts.
        $generic = 'If this email belongs to an admin account, a 6-digit code has been sent.';

        if ($user) {
            $mailError = $otp->issue($user);
            if ($mailError !== null) {
                return $this->error(
                    'MAIL_NOT_SENT',
                    'We could not send the email. Check the mail (SMTP) settings on the server, or run: php artisan mail:test your@email.com',
                    503,
                );
            }
        }

        return $this->success(['message' => $generic, 'otp_sent' => true]);
    }

    public function reset(Request $request, AdminPasswordResetService $otp): JsonResponse
    {
        $data = $request->validate([
            'email' => ['required', 'email'],
            'otp' => ['required', 'string', 'size:6'],
            'password' => ['required', 'confirmed', Password::defaults()],
        ]);

        $user = $this->adminByEmail($data['email']);
        if (! $user) {
            throw ValidationException::withMessages(['otp' => ['Wrong or expired code.']]);
        }

        $otp->assertValid($user, $data['otp']);

        $user->forceFill(['password' => Hash::make($data['password'])])->save();
        $user->tokens()->delete();

        return $this->success(['message' => 'Password updated. Sign in with your new password.']);
    }

    private function adminByEmail(string $email): ?User
    {
        $user = User::where('email', strtolower(trim($email)))->first();

        return $user && $user->is_active && $user->hasRole('admin') ? $user : null;
    }
}
