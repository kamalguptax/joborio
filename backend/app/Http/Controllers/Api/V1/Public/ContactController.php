<?php

namespace App\Http\Controllers\Api\V1\Public;

use App\Http\Controllers\Controller;
use App\Models\ContactSubmission;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;

class ContactController extends Controller
{
    use ApiResponse;

    public function store(Request $request): JsonResponse
    {
        $data = $request->validate([
            'name' => ['required', 'string', 'max:120'],
            'email' => ['required', 'email', 'max:190'],
            'phone' => ['nullable', 'string', 'max:40'],
            'user_type' => ['required', 'string', 'max:40'],
            'subject' => ['required', 'string', 'max:80'],
            'message' => ['required', 'string', 'min:10', 'max:5000'],
            'page_url' => ['nullable', 'string', 'max:500'],
            'website' => ['nullable', 'string', 'max:255'],
            'attachment' => ['nullable', 'file', 'max:5120', 'mimes:jpg,jpeg,png,webp,pdf,doc,docx,txt'],
        ]);

        if (filled($data['website'] ?? null)) {
            return $this->success(['received' => true], 201);
        }

        $attachmentPath = null;
        $attachmentName = null;
        if ($request->hasFile('attachment')) {
            $file = $request->file('attachment');
            $attachmentName = Str::limit((string) $file->getClientOriginalName(), 240, '');
            $attachmentPath = $file->store('contact-attachments', 'local');
        }

        $user = $request->user('sanctum');

        ContactSubmission::create([
            'user_id' => $user?->id,
            'name' => trim($data['name']),
            'email' => strtolower(trim($data['email'])),
            'phone' => isset($data['phone']) ? trim((string) $data['phone']) : null,
            'user_type' => $data['user_type'],
            'subject' => $data['subject'],
            'message' => trim($data['message']),
            'attachment_path' => $attachmentPath,
            'attachment_name' => $attachmentName,
            'page_url' => $data['page_url'] ?? null,
            'ip_address' => $request->ip(),
            'user_agent' => Str::limit((string) $request->userAgent(), 250, ''),
            'status' => 'new',
        ]);

        return $this->success(['received' => true], 201);
    }
}
