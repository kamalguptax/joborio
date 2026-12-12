<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;

class BlogPost extends Model
{
    protected $fillable = [
        'slug',
        'title',
        'excerpt',
        'category',
        'published_on',
        'author_name',
        'author_role',
        'image',
        'tags',
        'body',
        'content_html',
        'featured',
        'is_published',
    ];

    protected function casts(): array
    {
        return [
            'published_on' => 'date',
            'tags' => 'array',
            'body' => 'array',
            'featured' => 'boolean',
            'is_published' => 'boolean',
        ];
    }

    public function scopePublished(Builder $query): Builder
    {
        return $query->where('is_published', true);
    }

    /** Shape expected by the frontend blog helpers. */
    public function toPublicArray(): array
    {
        $html = is_string($this->content_html) ? trim($this->content_html) : '';
        $body = $this->body ?? [];
        if ($html !== '') {
            $body = [['t' => 'html', 'html' => $html]];
        }

        return [
            'slug' => $this->slug,
            'title' => $this->title,
            'excerpt' => $this->excerpt,
            'category' => $this->category,
            'date' => $this->published_on?->format('Y-m-d'),
            'author' => [
                'name' => $this->author_name,
                'role' => $this->author_role,
            ],
            'image' => $this->image,
            'tags' => $this->tags ?? [],
            'featured' => (bool) $this->featured,
            'content_html' => $html !== '' ? $html : null,
            'body' => $body,
        ];
    }
}
