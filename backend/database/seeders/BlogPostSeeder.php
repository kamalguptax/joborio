<?php

namespace Database\Seeders;

use App\Models\BlogPost;
use Illuminate\Database\Seeder;

class BlogPostSeeder extends Seeder
{
    public function run(): void
    {
        $posts = [
            [
                'slug' => 'how-creators-earn-on-upclift',
                'title' => 'How creators earn on Upclift, from first share to payout',
                'excerpt' => 'A plain walkthrough of what happens after you share an opportunity: tracking, verification, and when the money reaches you.',
                'category' => 'Earnings',
                'published_on' => '2026-11-24',
                'author_name' => 'Upclift Editorial',
                'author_role' => 'Product & community team',
                'tags' => ['earnings', 'tracking', 'payouts'],
                'featured' => true,
                'is_published' => true,
                'body' => [
                    ['t' => 'p', 'text' => 'If you are new to Upclift, the earning model can feel like a black box. This guide opens the box and shows each step in order.'],
                    ['t' => 'h2', 'text' => 'Every share carries your own link'],
                    ['t' => 'p', 'text' => 'When you pick an opportunity and share it, Upclift creates a link that belongs to you. Share the link as it is so tracking stays intact.'],
                    ['t' => 'h2', 'text' => 'From approved to paid'],
                    ['t' => 'ol', 'items' => [
                        'Your approved earnings move into your wallet balance.',
                        'You confirm your payout account in profile settings.',
                        'You request a withdrawal once you reach the minimum.',
                        'Upclift processes the request and it appears in your history.',
                    ]],
                ],
            ],
            [
                'slug' => 'post-studio-guide',
                'title' => 'Post Studio: turn opportunities into ready-to-share drafts',
                'excerpt' => 'How to pick jobs and campaigns, generate a draft, and copy a tracked link for LinkedIn, WhatsApp and more.',
                'category' => 'Creators',
                'published_on' => '2026-11-20',
                'author_name' => 'Upclift Editorial',
                'author_role' => 'Product & community team',
                'tags' => ['post-studio', 'creators'],
                'featured' => false,
                'is_published' => true,
                'body' => [
                    ['t' => 'p', 'text' => 'Post Studio helps you select opportunities, pick a channel, and copy a draft with your tracked apply link.'],
                    ['t' => 'h2', 'text' => 'Select, draft, share'],
                    ['t' => 'ul', 'items' => [
                        'Filter by Jobs, PPC, PPR and more.',
                        'Select one or more opportunities.',
                        'Choose LinkedIn, WhatsApp, Telegram or another channel.',
                        'Copy the draft and paste it where your audience is.',
                    ]],
                ],
            ],
        ];

        foreach ($posts as $row) {
            BlogPost::query()->updateOrCreate(
                ['slug' => $row['slug']],
                $row,
            );
        }
    }
}
