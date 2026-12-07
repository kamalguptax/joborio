<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class SyndicatedJob extends Model
{
    protected $fillable = [
        'syndication_feed_id',
        'reference_id',
        'payload',
        'expires_at',
        'first_seen_at',
        'last_seen_at',
    ];

    protected function casts(): array
    {
        return [
            'expires_at' => 'datetime',
            'first_seen_at' => 'datetime',
            'last_seen_at' => 'datetime',
        ];
    }
}
