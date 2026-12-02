<?php

namespace App\Http\Controllers\Api\V1\Public;

use App\Http\Controllers\Controller;
use App\Models\NewsletterSubscriber;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

class NewsletterController extends Controller
{
    use ApiResponse;

    public function store(Request $request): JsonResponse
    {
        $data = $request->validate([
            'email' => ['required', 'email', 'max:190'],
            'source' => ['nullable', Rule::in(['website', 'blog', 'footer', 'other'])],
            'page_url' => ['nullable', 'string', 'max:500'],
            'website' => ['nullable', 'string', 'max:255'],
        ]);

        if (filled($data['website'] ?? null)) {
            return $this->success(['subscribed' => true], 201);
        }

        $email = strtolower(trim($data['email']));
        $subscriber = NewsletterSubscriber::query()->where('email', $email)->first();

        if ($subscriber) {
            if ($subscriber->unsubscribed_at) {
                $subscriber->update([
                    'unsubscribed_at' => null,
                    'source' => $data['source'] ?? $subscriber->source,
                    'page_url' => $data['page_url'] ?? $subscriber->page_url,
                ]);
            }

            return $this->success(['subscribed' => true, 'already' => true], 200);
        }

        NewsletterSubscriber::create([
            'email' => $email,
            'source' => $data['source'] ?? 'website',
            'page_url' => $data['page_url'] ?? null,
            'ip_address' => $request->ip(),
            'user_agent' => Str::limit((string) $request->userAgent(), 250, ''),
        ]);

        return $this->success(['subscribed' => true], 201);
    }
}
