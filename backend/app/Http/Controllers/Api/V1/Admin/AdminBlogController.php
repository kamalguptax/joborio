<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Controller;
use App\Models\BlogCategory;
use App\Models\BlogPost;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

class AdminBlogController extends Controller
{
    use ApiResponse;

    private const DISK = 'public';

    public function index(Request $request): JsonResponse
    {
        $posts = BlogPost::query()
            ->orderByDesc('published_on')
            ->orderByDesc('id')
            ->limit(100)
            ->get()
            ->map(fn (BlogPost $p) => $this->present($p));

        return $this->success(['posts' => $posts]);
    }

    public function show(BlogPost $blogPost): JsonResponse
    {
        return $this->success(['post' => $this->present($blogPost)]);
    }

    public function store(Request $request): JsonResponse
    {
        $data = $this->validated($request, null, true);
        $data['slug'] = $this->uniqueSlug(
            (string) ($data['slug'] ?? Str::slug($data['title'])),
        );
        $this->ensureCategoryExists((string) $data['category']);

        $post = BlogPost::create($data);

        return $this->success(['post' => $this->present($post)], 201);
    }

    public function update(Request $request, BlogPost $blogPost): JsonResponse
    {
        $data = $this->validated($request, $blogPost->id, false);
        if (isset($data['slug'])) {
            $data['slug'] = $this->uniqueSlug((string) $data['slug'], $blogPost->id);
        }
        if (isset($data['category'])) {
            $this->ensureCategoryExists((string) $data['category']);
        }
        $blogPost->update($data);

        return $this->success(['post' => $this->present($blogPost->fresh())]);
    }

    public function destroy(BlogPost $blogPost): JsonResponse
    {
        $blogPost->delete();

        return $this->success(['deleted' => true]);
    }

    /** Cover or inline body image. Stored on the public disk. */
    public function uploadImage(Request $request): JsonResponse
    {
        $request->validate([
            'image' => ['required', 'file', 'image', 'max:5120', 'mimes:jpg,jpeg,png,webp,gif'],
        ], [
            'image.required' => 'Choose an image file.',
            'image.image' => 'Choose a JPG, PNG, WebP or GIF image.',
            'image.max' => 'Image must be 5 MB or smaller.',
        ]);

        $file = $request->file('image');
        $path = Storage::disk(self::DISK)->putFile('blog/'.date('Y/m'), $file);
        if (! is_string($path) || $path === '') {
            throw ValidationException::withMessages([
                'image' => ['Could not save the image. Please try again.'],
            ]);
        }

        return $this->success([
            'path' => $path,
            'url' => $this->publicUrl($path),
        ], 201);
    }

    /**
     * @return array<string, mixed>
     */
    private function present(?BlogPost $post): array
    {
        if (! $post) {
            return [];
        }

        $payload = $post->toPublicArray();
        if (! empty($payload['image']) && ! str_starts_with((string) $payload['image'], 'http')) {
            $payload['image'] = $this->publicUrl((string) $payload['image']);
        }

        $body = [];
        foreach ($payload['body'] ?? [] as $block) {
            if (($block['t'] ?? '') === 'image' && ! empty($block['src']) && ! str_starts_with((string) $block['src'], 'http')) {
                $block['src'] = $this->publicUrl((string) $block['src']);
            }
            $body[] = $block;
        }
        $payload['body'] = $body;

        return array_merge($payload, [
            'id' => $post->id,
            'is_published' => (bool) $post->is_published,
            'updated_at' => $post->updated_at?->toIso8601String(),
        ]);
    }

    private function publicUrl(string $path): string
    {
        $path = ltrim(str_replace('\\', '/', $path), '/');
        if (str_starts_with($path, 'storage/')) {
            return url($path);
        }

        return url('storage/'.$path);
    }

    private function uniqueSlug(string $slug, ?int $ignoreId = null): string
    {
        $base = Str::slug($slug) ?: 'post';
        $candidate = $base;
        $i = 2;
        while (
            BlogPost::query()
                ->when($ignoreId, fn ($q) => $q->where('id', '!=', $ignoreId))
                ->where('slug', $candidate)
                ->exists()
        ) {
            $candidate = $base.'-'.$i;
            $i++;
        }

        return $candidate;
    }

    /**
     * @return array<string, mixed>
     */
    private function validated(Request $request, ?int $ignoreId, bool $creating): array
    {
        $req = $creating ? 'required' : 'sometimes';

        $data = $request->validate([
            'slug' => [
                'nullable',
                'string',
                'max:190',
                Rule::unique('blog_posts', 'slug')->ignore($ignoreId),
            ],
            'title' => [$req, 'string', 'max:255'],
            'excerpt' => [$req, 'string', 'max:500'],
            'category' => [$req, 'string', 'max:80'],
            'published_on' => [$req, 'date'],
            'author_name' => ['nullable', 'string', 'max:120'],
            'author_role' => ['nullable', 'string', 'max:120'],
            'image' => ['nullable', 'string', 'max:1000'],
            'tags' => ['nullable', 'array'],
            'tags.*' => ['string', 'max:40'],
            'content_html' => ['nullable', 'string', 'max:200000'],
            'body' => ['nullable', 'array'],
            'body.*.t' => [
                'required_with:body',
                'string',
                Rule::in(['p', 'h2', 'h3', 'ul', 'ol', 'quote', 'tip', 'image', 'html']),
            ],
            'featured' => ['nullable', 'boolean'],
            'is_published' => ['nullable', 'boolean'],
        ]);

        $html = isset($data['content_html']) ? trim((string) $data['content_html']) : null;
        if ($html !== null) {
            $data['content_html'] = $this->sanitizeHtml($html);
            if ($data['content_html'] !== '') {
                $data['body'] = [['t' => 'html', 'html' => $data['content_html']]];
            }
        }

        if ($creating) {
            $data['author_name'] = $data['author_name'] ?? 'Upclift Editorial';
            $data['author_role'] = $data['author_role'] ?? 'Product & community team';
            $data['featured'] = (bool) ($data['featured'] ?? false);
            $data['is_published'] = array_key_exists('is_published', $data)
                ? (bool) $data['is_published']
                : true;
            if (empty($data['body']) && empty($data['content_html'])) {
                throw ValidationException::withMessages([
                    'content_html' => ['Add article content before saving.'],
                ]);
            }
            if (empty($data['body'])) {
                $data['body'] = [['t' => 'html', 'html' => (string) ($data['content_html'] ?? '')]];
            }
        } else {
            if (array_key_exists('featured', $data)) {
                $data['featured'] = (bool) $data['featured'];
            }
            if (array_key_exists('is_published', $data)) {
                $data['is_published'] = (bool) $data['is_published'];
            }
            if ($html !== null && $html === '') {
                $data['content_html'] = null;
            }
        }

        return $data;
    }

    private function ensureCategoryExists(string $name): void
    {
        $name = trim($name);
        if ($name === '') {
            return;
        }

        $exists = BlogCategory::query()->where('name', $name)->exists();
        if ($exists) {
            return;
        }

        $max = (int) BlogCategory::query()->max('sort_order');
        BlogCategory::query()->create([
            'name' => $name,
            'slug' => Str::slug($name) ?: 'category-'.($max + 1),
            'sort_order' => $max + 1,
            'is_active' => true,
        ]);
    }

    private function sanitizeHtml(string $html): string
    {
        $html = preg_replace('#<(script|iframe|object|embed|form)[^>]*>.*?</\1>#is', '', $html) ?? $html;
        $html = preg_replace('#<(script|iframe|object|embed|form)[^>]*/?>#is', '', $html) ?? $html;
        $html = preg_replace('/\son\w+\s*=\s*(".*?"|\'.*?\'|[^\s>]+)/i', '', $html) ?? $html;
        $html = preg_replace('/javascript:/i', '', $html) ?? $html;

        return trim($html);
    }
}