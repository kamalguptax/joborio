<?php

namespace App\Http\Controllers\Api\V1\Auth;

use App\Http\Controllers\Controller;
use App\Models\Creator;
use App\Models\User;
use App\Support\CoverPresets;
use App\Services\Auth\AccountDeletionService;
use App\Services\Auth\PasswordChangeOtpService;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Rules\Password;
use Illuminate\Validation\ValidationException;

/**
 * Account settings shared by creators, brands and publishers:
 * name / username, profile photo, cover banner and password (with email OTP).
 */
class AccountController extends Controller
{
    use ApiResponse;

    private const DISK = 'public';

    /** Records that the signed-in user accepted the Terms & Conditions (shown before onboarding). */
    public function acceptTerms(Request $request): JsonResponse
    {
        $user = $request->user();

        if (\Illuminate\Support\Facades\Schema::hasColumn('users', 'terms_accepted_at')
            && ! $user->terms_accepted_at) {
            $user->forceFill(['terms_accepted_at' => now()])->save();
        }

        return $this->success(['terms_accepted_at' => $user->terms_accepted_at]);
    }

    public function updateProfile(Request $request): JsonResponse
    {
        $user = $request->user();

        $data = $request->validate([
            'name' => ['required', 'string', 'min:2', 'max:120'],
            'username' => ['sometimes', 'nullable', 'string', 'min:3', 'max:30', 'regex:/^[a-z0-9_]+$/'],
        ], [
            'username.regex' => 'Username can only use a–z, 0–9 and _.',
        ]);

        $user->name = trim($data['name']);
        $user->save();

        // Only creators have a public @username (their handle).
        $username = isset($data['username']) ? Str::lower(trim($data['username'])) : '';
        $creator = $user->creator;
        if ($username !== '' && $creator && $username !== $creator->handle) {
            $taken = Creator::query()
                ->where('handle', $username)
                ->where('id', '!=', $creator->id)
                ->exists();
            if ($taken) {
                throw ValidationException::withMessages([
                    'username' => ['That username is already taken.'],
                ]);
            }
            $creator->handle = $username;
            $creator->save();
        }

        return $this->success([
            'user' => $this->presentUser($user),
            'message' => 'Profile updated.',
        ]);
    }

    /**
     * Lets the signed-in user delete their own account.
     * Needs the typed word DELETE, plus the password for accounts that have one
     * (Google / LinkedIn sign-ups never saw their generated password).
     */
    public function deleteAccount(Request $request, AccountDeletionService $deletion): JsonResponse
    {
        $user = $request->user();

        if ($user->hasRole('admin') || $user->hasRole('sub_admin')) {
            return $this->error('FORBIDDEN', 'Admin accounts cannot be deleted here.', 403);
        }

        $social = filled($user->google_id) || filled($user->linkedin_id);

        $data = $request->validate([
            'confirm' => ['required', 'string', Rule::in(['DELETE'])],
            'password' => [$social ? 'nullable' : 'required', 'string'],
            'reason' => ['nullable', 'string', 'max:500'],
        ], [
            'confirm.in' => 'Type DELETE in capital letters to confirm.',
            'password.required' => 'Enter your password to confirm.',
        ]);

        if (! $social && ! Hash::check((string) ($data['password'] ?? ''), $user->password)) {
            return $this->error('INVALID_PASSWORD', 'Password is incorrect.', 422);
        }

        $blockers = $deletion->blockers($user);
        if ($blockers !== []) {
            return $this->error(
                'ACCOUNT_HAS_OPEN_ITEMS',
                'Settle these before deleting your account: '.implode(' ', $blockers),
                409,
                ['blockers' => $blockers],
            );
        }

        $deletion->delete($user, $data['reason'] ?? 'Deleted by user');

        return $this->success(['message' => 'Your account has been deleted.']);
    }

    public function requestPasswordOtp(Request $request, PasswordChangeOtpService $otp): JsonResponse
    {
        $result = $otp->issue($request->user());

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

        $data = $request->validate([
            'otp' => ['required', 'string', 'size:6'],
            'current_password' => ['required', 'string'],
            'password' => ['required', 'confirmed', Password::defaults()],
        ]);

        if (! Hash::check($data['current_password'], $user->password)) {
            return $this->error('INVALID_PASSWORD', 'Current password is incorrect.', 422);
        }

        if (Hash::check($data['password'], $user->password)) {
            throw ValidationException::withMessages([
                'password' => ['New password must be different from the current one.'],
            ]);
        }

        $otp->assertValid($user, $data['otp']);

        $user->password = Hash::make($data['password']);
        $user->save();

        // Sign out every other device after a password change.
        $currentId = $user->currentAccessToken()?->id;
        $user->tokens()->when($currentId, fn ($q) => $q->where('id', '!=', $currentId))->delete();

        return $this->success(['message' => 'Password updated. Other sessions were signed out.']);
    }

    public function uploadPhoto(Request $request): JsonResponse
    {
        $request->validate([
            'photo' => ['required', 'file', 'max:2048'],
        ], [
            'photo.max' => 'Photo must be 2 MB or smaller.',
            'photo.image' => 'Choose an image file (JPG, PNG or WebP).',
            'photo.mimes' => 'Choose an image file (JPG, PNG or WebP).',
        ]);

        $user = $request->user();
        $this->assertImage($request->file('photo'), 'photo');
        $this->replaceImage($user, 'avatar_path', 'avatars', $request->file('photo'));
        $user = $user->fresh();

        return $this->success([
            'avatar_url' => $user->avatar_url,
            'user' => $this->presentUser($user),
        ]);
    }

    public function removePhoto(Request $request): JsonResponse
    {
        $this->clearImage($request->user(), 'avatar_path');

        return $this->success(['message' => 'Profile photo removed.']);
    }

    public function uploadCover(Request $request): JsonResponse
    {
        $user = $request->user();

        // Picked one of the built-in covers instead of uploading a file.
        if ($request->filled('preset')) {
            $request->validate([
                'preset' => ['required', 'string', Rule::in(CoverPresets::ids())],
            ], [
                'preset.in' => 'Choose one of the available covers.',
            ]);

            $old = (string) $user->getRawOriginal('cover_path');
            $user->forceFill(['cover_path' => CoverPresets::storedValue((string) $request->input('preset'))])->save();
            if ($old !== '' && ! CoverPresets::isStored($old)) {
                $this->deleteStored($old);
            }
            $user = $user->fresh();

            return $this->success([
                'cover_url' => $user->cover_url,
                'user' => $this->presentUser($user),
            ]);
        }

        $request->validate([
            'cover' => ['required', 'file', 'max:3072'],
        ], [
            'cover.max' => 'Cover banner must be 3 MB or smaller.',
            'cover.image' => 'Choose an image file (JPG, PNG or WebP).',
            'cover.mimes' => 'Choose an image file (JPG, PNG or WebP).',
        ]);

        $this->assertImage($request->file('cover'), 'cover');
        $this->replaceImage($user, 'cover_path', 'covers', $request->file('cover'));
        $user = $user->fresh();

        return $this->success([
            'cover_url' => $user->cover_url,
            'user' => $this->presentUser($user),
        ]);
    }

    public function removeCover(Request $request): JsonResponse
    {
        $this->clearImage($request->user(), 'cover_path');

        return $this->success(['message' => 'Cover banner removed.']);
    }

    /**
     * Checks the upload is a real JPG/PNG/WebP without php_fileinfo
     * (Laravel's `image` / `mimes` rules need it and throw when it is missing).
     */
    private function assertImage(?UploadedFile $file, string $field): void
    {
        $ext = $file ? strtolower($file->getClientOriginalExtension()) : '';
        $info = $file && $file->getRealPath() ? @getimagesize($file->getRealPath()) : false;
        $okType = $info !== false && in_array($info[2] ?? 0, [IMAGETYPE_JPEG, IMAGETYPE_PNG, IMAGETYPE_WEBP], true);

        if (! in_array($ext, ['jpg', 'jpeg', 'png', 'webp'], true) || ! $okType) {
            throw ValidationException::withMessages([
                $field => ['Choose an image file (JPG, PNG or WebP).'],
            ]);
        }
    }

    /** Absolute folder of the public disk (same as filesystems.php 'public' root). */
    private function publicRoot(): string
    {
        return rtrim(storage_path('app/public'), '/\\');
    }

    /**
     * Stores the new file first, then swaps the column and deletes the old file.
     * Uses plain PHP file moves: Laravel's Storage/Flysystem needs the php_fileinfo extension,
     * which some servers don't have.
     */
    private function replaceImage(User $user, string $column, string $folder, UploadedFile $file): void
    {
        $ext = strtolower($file->getClientOriginalExtension());
        $ext = $ext === 'jpeg' ? 'jpg' : $ext;
        $relDir = $folder.'/'.$user->id;
        $absDir = $this->publicRoot().'/'.$relDir;
        $name = Str::random(40).'.'.$ext;

        try {
            if (! is_dir($absDir) && ! @mkdir($absDir, 0775, true) && ! is_dir($absDir)) {
                throw new \RuntimeException('mkdir failed');
            }
            $file->move($absDir, $name);
        } catch (\Throwable $e) {
            report($e);
            throw ValidationException::withMessages([
                'file' => ['The server could not save the image (storage folder is not writable). Please contact support.'],
            ]);
        }

        $path = $relDir.'/'.$name;
        $old = (string) $user->getRawOriginal($column);
        $user->forceFill([$column => $path])->save();

        if ($old !== '' && $old !== $path && ! CoverPresets::isStored($old)) {
            $this->deleteStored($old);
        }
    }

    private function clearImage(User $user, string $column): void
    {
        $old = (string) $user->getRawOriginal($column);
        $user->forceFill([$column => null])->save();

        if ($old !== '' && ! CoverPresets::isStored($old)) {
            $this->deleteStored($old);
        }
    }

    private function deleteStored(string $relativePath): void
    {
        if (str_contains($relativePath, '..')) {
            return;
        }
        $abs = $this->publicRoot().'/'.ltrim($relativePath, '/');
        if (is_file($abs)) {
            @unlink($abs);
        }
    }

    private function presentUser(User $user): User
    {
        return $user->fresh()->load('creator.niches', 'employer', 'roles', 'publisherUsers.publisher');
    }
}