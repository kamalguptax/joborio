<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Controller;
use App\Models\EmployerContentComplaint;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

class AdminBrandReportController extends Controller
{
    use ApiResponse;

    public function index(Request $request): JsonResponse
    {
        $query = EmployerContentComplaint::query()
            ->with([
                'employer:id,user_id,company_name',
                'employer.user:id,name,email',
                'program:id,title,pricing_model,status',
                'listing:id,title,company_name,status',
            ])
            ->latest();

        if ($status = trim($request->string('status')->toString())) {
            $query->where('status', strtolower($status));
        }
        if ($subject = trim($request->string('subject_type')->toString())) {
            if ($subject === 'campaign' || $subject === 'job') {
                if (Schema::hasColumn('employer_content_complaints', 'subject_type')) {
                    $query->where('subject_type', $subject);
                } elseif ($subject === 'job') {
                    $query->whereNotNull('listing_id');
                } else {
                    $query->whereNull('listing_id');
                }
            }
        }
        if ($model = strtolower(trim($request->string('pricing_model')->toString()))) {
            if (in_array($model, ['ppc', 'ppe'], true)) {
                $query->where(function ($inner) use ($model) {
                    if (Schema::hasColumn('employer_content_complaints', 'pricing_model')) {
                        $inner->where('pricing_model', $model);
                    }
                    $inner->orWhereHas('program', fn ($p) => $p->where('pricing_model', $model));
                });
            }
        }
        if ($search = trim($request->string('search')->toString())) {
            $like = '%'.$search.'%';
            $query->where(function ($inner) use ($like) {
                $inner->where('code', 'like', $like)
                    ->orWhere('category', 'like', $like)
                    ->orWhere('description', 'like', $like)
                    ->orWhere('campaign_ref', 'like', $like)
                    ->orWhereHas('employer', fn ($e) => $e->where('company_name', 'like', $like)
                        ->orWhereHas('user', fn ($u) => $u->where('name', 'like', $like)->orWhere('email', 'like', $like)))
                    ->orWhereHas('program', fn ($p) => $p->where('title', 'like', $like))
                    ->orWhereHas('listing', fn ($l) => $l->where('title', 'like', $like));
            });
        }

        $rows = $query->paginate(min((int) $request->input('per_page', 40), 100));
        $items = collect($rows->items())
            ->map(fn (EmployerContentComplaint $c) => $this->serialize($c))
            ->all();

        $open = (int) EmployerContentComplaint::query()->where('status', 'open')->count();
        $investigating = (int) EmployerContentComplaint::query()->where('status', 'investigating')->count();

        return $this->success($items, 200, [
            'current_page' => $rows->currentPage(),
            'last_page' => $rows->lastPage(),
            'total' => $rows->total(),
            'stats' => [
                'open' => $open,
                'investigating' => $investigating,
                'total' => (int) EmployerContentComplaint::query()->count(),
            ],
        ]);
    }

    public function show(EmployerContentComplaint $complaint): JsonResponse
    {
        $complaint->load([
            'employer:id,user_id,company_name',
            'employer.user:id,name,email',
            'program:id,title,pricing_model,status',
            'listing:id,title,company_name,status',
        ]);

        return $this->success(['report' => $this->serialize($complaint)]);
    }

    public function update(Request $request, EmployerContentComplaint $complaint): JsonResponse
    {
        $data = $request->validate([
            'status' => ['sometimes', Rule::in(['open', 'investigating', 'resolved', 'closed', 'dismissed'])],
            'outcome' => ['sometimes', 'nullable', 'string', 'max:255'],
            'admin_note' => ['sometimes', 'nullable', 'string', 'max:5000'],
        ]);

        $timeline = is_array($complaint->timeline) ? $complaint->timeline : [];
        if (isset($data['status']) && strtolower((string) $complaint->status) !== strtolower($data['status'])) {
            $timeline[] = [
                'text' => 'Admin set status to '.Str::title($data['status']),
                'at' => now()->toIso8601String(),
            ];
            $complaint->status = strtolower($data['status']);
        }
        if (array_key_exists('outcome', $data) && ($data['outcome'] ?? null) !== $complaint->outcome) {
            $timeline[] = [
                'text' => 'Outcome: '.(($data['outcome'] ?? '') !== '' ? $data['outcome'] : 'cleared'),
                'at' => now()->toIso8601String(),
            ];
            $complaint->outcome = $data['outcome'];
        }
        if (array_key_exists('admin_note', $data) && Schema::hasColumn('employer_content_complaints', 'admin_note')) {
            $complaint->admin_note = $data['admin_note'];
        }
        $complaint->timeline = $timeline;
        $complaint->save();
        $complaint->load([
            'employer:id,user_id,company_name',
            'employer.user:id,name,email',
            'program:id,title,pricing_model,status',
            'listing:id,title,company_name,status',
        ]);

        return $this->success(['report' => $this->serialize($complaint)]);
    }

    /**
     * @return array<string, mixed>
     */
    private function serialize(EmployerContentComplaint $c): array
    {
        $subjectType = $c->subject_type ?: ($c->listing_id ? 'job' : 'campaign');
        $pricing = $c->pricing_model ?: $c->program?->pricing_model;

        return [
            'id' => $c->id,
            'code' => $c->code,
            'subject_type' => $subjectType,
            'pricing_model' => $pricing,
            'status' => $c->status,
            'category' => $c->category,
            'urgency' => $c->urgency ?: 'Normal',
            'platform' => $c->platform,
            'post_url' => $c->post_url,
            'description' => $c->description,
            'additional_urls' => $c->additional_urls,
            'evidence' => is_array($c->evidence) ? $c->evidence : [],
            'outcome' => $c->outcome,
            'admin_note' => $c->admin_note,
            'campaign_ref' => $c->campaign_ref,
            'seen_on' => optional($c->seen_on)?->toDateString(),
            'created_at' => optional($c->created_at)?->toIso8601String(),
            'updated_at' => optional($c->updated_at)?->toIso8601String(),
            'timeline' => $c->timeline ?? [],
            'brand' => [
                'employer_id' => $c->employer_id,
                'company_name' => $c->employer?->company_name,
                'user_id' => $c->employer?->user_id,
                'name' => $c->employer?->user?->name,
                'email' => $c->employer?->user?->email,
            ],
            'program' => $c->program ? [
                'id' => $c->program->id,
                'title' => $c->program->title,
                'pricing_model' => $c->program->pricing_model,
                'status' => $c->program->status,
            ] : null,
            'listing' => $c->listing ? [
                'id' => $c->listing->id,
                'title' => $c->listing->title,
                'company_name' => $c->listing->company_name,
                'status' => $c->listing->status,
            ] : null,
            'subject_label' => $subjectType === 'job'
                ? ($c->listing?->title ?: 'Job #'.$c->listing_id)
                : ($c->program?->title ?: ($c->campaign_ref ?: 'Campaign')),
        ];
    }
}
