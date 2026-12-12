<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Controller;
use App\Models\BlogCategory;
use App\Models\BlogPost;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

class AdminBlogCategoryController extends Controller
{
    use ApiResponse;

    public function index(): JsonResponse
    {
        $categories = BlogCategory::query()
            ->orderBy('sort_order')
            ->orderBy('name')
            ->get()
            ->map(function (BlogCategory $c) {
                $payload = $c->toPublicArray();
                $payload['posts_count'] = BlogPost::query()->where('category', $c->name)->count();

                return $payload;
            })
            ->values();

        return $this->success(['categories' => $categories]);
    }

    public function store(Request $request): JsonResponse
    {
        $data = $request->validate([
            'name' => ['required', 'string', 'max:80', 'unique:blog_categories,name'],
            'slug' => ['nullable', 'string', 'max:100', 'unique:blog_categories,slug'],
            'sort_order' => ['nullable', 'integer', 'min:0', 'max:9999'],
            'is_active' => ['nullable', 'boolean'],
        ]);

        $name = trim($data['name']);
        $slug = trim((string) ($data['slug'] ?? '')) ?: Str::slug($name);
        $slug = $this->uniqueSlug($slug);

        $max = (int) BlogCategory::query()->max('sort_order');
        $category = BlogCategory::query()->create([
            'name' => $name,
            'slug' => $slug,
            'sort_order' => $data['sort_order'] ?? ($max + 1),
            'is_active' => array_key_exists('is_active', $data) ? (bool) $data['is_active'] : true,
        ]);

        return $this->success(['category' => $category->toPublicArray()], 201);
    }

    public function update(Request $request, BlogCategory $blogCategory): JsonResponse
    {
        $data = $request->validate([
            'name' => [
                'sometimes',
                'string',
                'max:80',
                Rule::unique('blog_categories', 'name')->ignore($blogCategory->id),
            ],
            'slug' => [
                'sometimes',
                'nullable',
                'string',
                'max:100',
                Rule::unique('blog_categories', 'slug')->ignore($blogCategory->id),
            ],
            'sort_order' => ['sometimes', 'integer', 'min:0', 'max:9999'],
            'is_active' => ['sometimes', 'boolean'],
        ]);

        $oldName = $blogCategory->name;
        if (isset($data['name'])) {
            $data['name'] = trim($data['name']);
        }
        if (array_key_exists('slug', $data)) {
            $slug = trim((string) ($data['slug'] ?? ''));
            $data['slug'] = $this->uniqueSlug(
                $slug !== '' ? $slug : Str::slug((string) ($data['name'] ?? $blogCategory->name)),
                $blogCategory->id,
            );
        }
        if (array_key_exists('is_active', $data)) {
            $data['is_active'] = (bool) $data['is_active'];
        }

        $blogCategory->update($data);

        if (isset($data['name']) && $data['name'] !== $oldName) {
            BlogPost::query()
                ->where('category', $oldName)
                ->update(['category' => $data['name']]);
        }

        return $this->success(['category' => $blogCategory->fresh()->toPublicArray()]);
    }

    public function destroy(BlogCategory $blogCategory): JsonResponse
    {
        $inUse = BlogPost::query()->where('category', $blogCategory->name)->exists();
        if ($inUse) {
            return $this->error(
                'CONFLICT',
                'This category is used by blog posts. Reassign or delete those posts first.',
                409,
            );
        }

        $blogCategory->delete();

        return $this->success(['deleted' => true]);
    }

    private function uniqueSlug(string $slug, ?int $ignoreId = null): string
    {
        $base = Str::slug($slug) ?: 'category';
        $candidate = $base;
        $i = 2;
        while (
            BlogCategory::query()
                ->when($ignoreId, fn ($q) => $q->where('id', '!=', $ignoreId))
                ->where('slug', $candidate)
                ->exists()
        ) {
            $candidate = $base.'-'.$i;
            $i++;
        }

        return $candidate;
    }
}
