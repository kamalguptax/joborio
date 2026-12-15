<?php

namespace App\Http\Controllers\Api\V1\Public;

use App\Http\Controllers\Controller;
use App\Support\ApiResponse;
use App\Support\CoverPresets;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Response;
use Symfony\Component\HttpFoundation\BinaryFileResponse;

/**
 * Serves uploaded avatars / covers straight from the public disk, so images work even when
 * `php artisan storage:link` was never run (common on shared hosting).
 */
class MediaController extends Controller
{
    use ApiResponse;

    /** Folders users can upload to; nothing else is served from here. */
    private const ALLOWED_FOLDERS = ['avatars', 'covers', 'brands', 'creatives'];

    public function coverPresets(): JsonResponse
    {
        return $this->success(['presets' => CoverPresets::all()]);
    }

    public function cover(string $id, ?string $user = null): Response
    {
        $name = null;
        $handle = null;
        if ($user !== null && ctype_digit($user)) {
            $account = \App\Models\User::query()->with('creator:id,user_id,handle')->find((int) $user, ['id', 'name']);
            $name = $account?->name;
            $handle = $account?->creator?->handle;
        }

        $svg = CoverPresets::svg($id, $name, $handle);
        abort_if($svg === null, 404);

        return response($svg, 200, [
            'Content-Type' => 'image/svg+xml',
            'Cache-Control' => 'public, max-age=300',
        ]);
    }

    public function file(string $path): BinaryFileResponse
    {
        $path = ltrim($path, '/');
        $folder = explode('/', $path)[0] ?? '';

        abort_if(
            str_contains($path, '..') || ! in_array($folder, self::ALLOWED_FOLDERS, true),
            404,
        );

        // Plain file access (no Storage/Flysystem): that needs php_fileinfo, which may be missing.
        $abs = rtrim(storage_path('app/public'), '/\\').'/'.$path;
        abort_unless(is_file($abs), 404);

        $types = ['jpg' => 'image/jpeg', 'jpeg' => 'image/jpeg', 'png' => 'image/png', 'webp' => 'image/webp'];
        $type = $types[strtolower(pathinfo($path, PATHINFO_EXTENSION))] ?? 'application/octet-stream';

        return response()->file($abs, [
            'Content-Type' => $type,
            'Cache-Control' => 'public, max-age=31536000, immutable',
        ]);
    }
}