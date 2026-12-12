<?php

namespace Database\Seeders;

use App\Models\BlogPost;
use Illuminate\Database\Seeder;

class BlogPostSeeder extends Seeder
{
    public function run(): void
    {
        $path = database_path('data/blog_posts.json');
        if (! is_file($path)) {
            $this->command?->warn('Missing database/data/blog_posts.json — skip blog seed.');

            return;
        }

        /** @var list<array<string, mixed>> $posts */
        $posts = json_decode((string) file_get_contents($path), true, 512, JSON_THROW_ON_ERROR);

        foreach ($posts as $row) {
            BlogPost::query()->updateOrCreate(
                ['slug' => $row['slug']],
                [
                    'title' => $row['title'],
                    'excerpt' => $row['excerpt'],
                    'category' => $row['category'],
                    'published_on' => $row['published_on'],
                    'author_name' => $row['author_name'] ?? 'Upclift Editorial',
                    'author_role' => $row['author_role'] ?? 'Product & community team',
                    'image' => $row['image'] ?? null,
                    'tags' => $row['tags'] ?? [],
                    'featured' => (bool) ($row['featured'] ?? false),
                    'is_published' => (bool) ($row['is_published'] ?? true),
                    'body' => $row['body'] ?? [],
                ],
            );
        }
    }
}
