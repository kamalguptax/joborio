<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Controller;
use App\Models\Employer;
use App\Models\Program;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

/**
 * Brand logo + campaign creative uploads (admin). Files live on the public disk under
 * brands/ and creatives/ and are served through /api/v1/media/{path}.
 */
class AdminCampaignMediaController extends Controller
{
    use ApiResponse;

    public function uploadBrandLogo(Request $request, Employer $employer): JsonResponse
    {
        $this->requireColumn('employers', 'logo_path');
        $request->validate(['image' => ['required', 'file', 'max:2048']], [
            'image.max' => 'Logo must be 2 MB or smaller.',
        ]);
        $file = $request->file('image');
        $this->assertImage($file);

        $employer->loadMissing('user:id,avatar_path');
        $old = (string) $employer->getRawOriginal('logo_path');
        $path = $this->store($file, 'brands/'.$employer->id);
        $employer->forceFill(['logo_path' => $path])->save();
        $this->deleteStored($old, $path);

        return $this->success(['logo_url' => $employer->fresh(['user:id,avatar_path'])->logo_url]);
    }

    public function removeBrandLogo(Employer $employer): JsonResponse
    {
        $this->requireColumn('employers', 'logo_path');
        $this->deleteStored((string) $employer->getRawOriginal('logo_path'));
        $employer->forceFill(['logo_path' => null])->save();

        return $this->success(['logo_url' => $employer->fresh(['user:id,avatar_path'])->logo_url]);
    }

    public function uploadCreative(Request $request, Program $program): JsonResponse
    {
        $this->requireColumn('programs', 'creative_path');
        $request->validate(['image' => ['required', 'file', 'max:4096']], [
            'image.max' => 'Creative must be 4 MB or smaller.',
        ]);
        $file = $request->file('image');
        $this->assertImage($file);

        $old = (string) $program->getRawOriginal('creative_path');
        $path = $this->store($file, 'creatives/'.$program->id);
        $program->forceFill(['creative_path' => $path])->save();
        $this->deleteStored($old, $path);

        return $this->success(['creative_url' => $program->fresh()->creative_url]);
    }

    public function removeCreative(Program $program): JsonResponse
    {
        $this->requireColumn('programs', 'creative_path');
        $this->deleteStored((string) $program->getRawOriginal('creative_path'));
        $program->forceFill(['creative_path' => null])->save();

        return $this->success(['creative_url' => null]);
    }

    /** Fails with a readable message (not a 500) when the media migration has not been run. */
    private function requireColumn(string $table, string $column): void
    {
        if (! Schema::hasColumn($table, $column)) {
            throw ValidationException::withMessages([
                'image' => ["Database is missing {$table}.{$column}. Run `php artisan migrate` on the server."],
            ]);
        }
    }

    private function assertImage(?UploadedFile $file): void
    {
        $ext = $file ? strtolower($file->getClientOriginalExtension()) : '';
        $info = $file && $file->getRealPath() ? @getimagesize($file->getRealPath()) : false;
        $okType = $info !== false
            && in_array($info[2] ?? 0, [IMAGETYPE_JPEG, IMAGETYPE_PNG, IMAGETYPE_WEBP], true);

        if (! in_array($ext, ['jpg', 'jpeg', 'png', 'webp'], true) || ! $okType) {
            throw ValidationException::withMessages([
                'image' => ['Choose an image file (JPG, PNG or WebP).'],
            ]);
        }
    }

    private function publicRoot(): string
    {
        return rtrim(storage_path('app/public'), '/\\');
    }

    /** Plain PHP move (Flysystem needs php_fileinfo, which some hosts lack). */
    private function store(UploadedFile $file, string $relDir): string
    {
        $ext = strtolower($file->getClientOriginalExtension());
        $ext = $ext === 'jpeg' ? 'jpg' : $ext;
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
                'image' => ['The server could not save the image (storage folder is not writable). Please contact support.'],
            ]);
        }

        return $relDir.'/'.$name;
    }

    private function deleteStored(string $relativePath, ?string $keep = null): void
    {
        if ($relativePath === '' || $relativePath === $keep || str_contains($relativePath, '..')) {
            return;
        }
        $abs = $this->publicRoot().'/'.ltrim($relativePath, '/');
        if (is_file($abs)) {
            @unlink($abs);
        }
    }
}
