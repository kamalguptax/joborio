<?php

namespace App\Http\Controllers\Api\V1\Public;

use App\Http\Controllers\Controller;
use App\Models\BlogCategory;
use App\Models\BlogPost;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class BlogController extends Controller
{
    use ApiResponse;

    public function categories(): JsonResponse
    {
        $categories = BlogCategory::query()
            ->active()
            ->orderBy('sort_order')
            ->orderBy('name')
            ->get()
            ->map(fn (BlogCategory $c) => [
                'id' => $c->id,
                'name' => $c->name,
                'slug' => $c->slug,
            ])
            ->values();

        return $this->success(['categories' => $categories]);
    }

    public function index(Request $request): JsonResponse
    {
        $category = trim((string) $request->query('category', ''));
        $search = trim((string) $request->query('search', ''));

        $query = BlogPost::query()
            ->published()
            ->orderByDesc('published_on')
            ->orderByDesc('id');

        if ($category !== '' && strcasecmp($category, 'all') !== 0) {
            $query->where('category', $category);
        }

        if ($search !== '') {
            $like = '%'.$search.'%';
            $query->where(function ($q) use ($like) {
                $q->where('title', 'like', $like)
                    ->orWhere('excerpt', 'like', $like)
                    ->orWhere('category', 'like', $like);
            });
        }

        $posts = $query->get()->map(fn (BlogPost $p) => $this->present($p))->values();

        $categories = BlogCategory::query()
            ->active()
            ->orderBy('sort_order')
            ->orderBy('name')
            ->get()
            ->map(fn (BlogCategory $c) => [
                'id' => $c->id,
                'name' => $c->name,
                'slug' => $c->slug,
            ])
            ->values();

        return $this->success([
            'posts' => $posts,
            'featured' => $posts->first(fn ($p) => ! empty($p['featured'])) ?? $posts->first(),
            'categories' => $categories,
        ]);
    }

    public function show(string $slug): JsonResponse
    {
        $post = BlogPost::query()
            ->published()
            ->where('slug', $slug)
            ->firstOrFail();

        $related = BlogPost::query()
            ->published()
            ->where('id', '!=', $post->id)
            ->where(function ($q) use ($post) {
                $q->where('category', $post->category);
            })
            ->orderByDesc('published_on')
            ->limit(3)
            ->get()
            ->map(fn (BlogPost $p) => $this->present($p))
            ->values();

        return $this->success([
            'post' => $this->present($post),
            'related' => $related,
        ]);
    }

    /**
     * @return array<string, mixed>
     */
    private function present(BlogPost $post): array
    {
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

        return $payload;
    }

    private function publicUrl(string $path): string
    {
        $path = ltrim(str_replace('\\', '/', $path), '/');
        if (str_starts_with($path, 'storage/')) {
            return url($path);
        }

        return url('storage/'.$path);
    }
}
