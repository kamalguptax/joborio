<?php

namespace App\Http\Controllers\Api\V1\Employer;

use App\Http\Controllers\Controller;
use App\Models\EmployerContentComplaint;
use App\Models\Listing;
use App\Models\Program;
use App\Support\ApiResponse;
use App\Support\ResolvesEmployer;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

class ContentComplaintController extends Controller
{
    use ApiResponse;
    use ResolvesEmployer;

    public function index(Request $request): JsonResponse
    {
        $employer = $this->employerOrFail($request);
        $rows = EmployerContentComplaint::query()
            ->where('employer_id', $employer->id)
            ->with(['program:id,title,pricing_model', 'listing:id,title,company_name'])
            ->latest()
            ->get()
            ->map(fn (EmployerContentComplaint $c) => $this->serialize($c));

        $stats = [
            ['l' => 'Open', 'v' => $rows->filter(fn ($r) => strtolower((string) $r['status']) === 'open')->count()],
            ['l' => 'Investigating', 'v' => $rows->filter(fn ($r) => strtolower((string) $r['status']) === 'investigating')->count()],
            ['l' => 'Resolved', 'v' => $rows->filter(fn ($r) => strtolower((string) $r['status']) === 'resolved')->count()],
            ['l' => 'Closed', 'v' => $rows->filter(fn ($r) => strtolower((string) $r['status']) === 'closed')->count()],
            ['l' => 'Total', 'v' => $rows->count()],
        ];

        return $this->success(['stats' => $stats, 'complaints' => $rows]);
    }

    /**
     * Targets a brand can report: their PPC/PPE campaigns and jobs (listings).
     */
    public function targets(Request $request): JsonResponse
    {
        $employer = $this->employerOrFail($request);

        $campaigns = Program::query()
            ->where('employer_id', $employer->id)
            ->whereIn('pricing_model', ['ppc', 'ppe'])
            ->orderByDesc('id')
            ->limit(200)
            ->get(['id', 'title', 'pricing_model', 'status', 'promotion_type'])
            ->map(fn (Program $p) => [
                'id' => $p->id,
                'title' => $p->title,
                'pricing_model' => $p->pricing_model,
                'status' => $p->status,
                'label' => strtoupper((string) $p->pricing_model).' · '.$p->title,
            ])
            ->values();

        $jobs = Listing::query()
            ->whereHas('program', fn ($q) => $q->where('employer_id', $employer->id))
            ->orderByDesc('id')
            ->limit(200)
            ->get(['id', 'title', 'company_name', 'program_id', 'status'])
            ->map(fn (Listing $l) => [
                'id' => $l->id,
                'title' => $l->title,
                'company_name' => $l->company_name,
                'program_id' => $l->program_id,
                'status' => $l->status,
                'label' => ($l->title ?: 'Job').($l->company_name ? ' · '.$l->company_name : ''),
            ])
            ->values();

        return $this->success([
            'campaigns' => $campaigns,
            'jobs' => $jobs,
        ]);
    }

    public function store(Request $request): JsonResponse
    {
        $employer = $this->employerOrFail($request);
        $data = $request->validate([
            'subject_type' => ['required', Rule::in(['campaign', 'job', 'ppc', 'ppe'])],
            'campaign_id' => ['nullable', 'integer', 'exists:programs,id'],
            'listing_id' => ['nullable', 'integer', 'exists:listings,id'],
            'campaign_ref' => ['nullable', 'string', 'max:64'],
            'platform' => ['required', 'string', 'max:64'],
            'post_url' => ['nullable', 'url', 'max:2000'],
            'category' => ['required', 'string', 'max:120'],
            'urgency' => ['nullable', Rule::in(['Low', 'Normal', 'High', 'Critical'])],
            'description' => ['required', 'string', 'max:5000'],
            'additional_urls' => ['nullable', 'string', 'max:5000'],
            'evidence' => ['nullable', 'array'],
            'evidence.*' => ['string', 'max:64'],
            'seen_on' => ['required', 'date'],
        ]);

        $subjectType = $data['subject_type'];
        if (in_array($subjectType, ['ppc', 'ppe'], true)) {
            $subjectType = 'campaign';
        }

        $program = null;
        $listing = null;
        $pricingModel = null;

        if ($subjectType === 'campaign') {
            if (empty($data['campaign_id'])) {
                throw ValidationException::withMessages([
                    'campaign_id' => 'Select a PPC or PPE campaign to report.',
                ]);
            }
            $program = Program::query()
                ->where('id', $data['campaign_id'])
                ->where('employer_id', $employer->id)
                ->whereIn('pricing_model', ['ppc', 'ppe'])
                ->first();
            if (! $program) {
                return $this->error('NOT_FOUND', 'PPC/PPE campaign not found.', 404);
            }
            $pricingModel = $program->pricing_model;
        } else {
            if (empty($data['listing_id'])) {
                throw ValidationException::withMessages([
                    'listing_id' => 'Select a job to report.',
                ]);
            }
            $listing = Listing::query()
                ->where('id', $data['listing_id'])
                ->whereHas('program', fn ($q) => $q->where('employer_id', $employer->id))
                ->with('program:id,title,pricing_model,employer_id')
                ->first();
            if (! $listing) {
                return $this->error('NOT_FOUND', 'Job not found.', 404);
            }
            $program = $listing->program;
            $pricingModel = $program?->pricing_model;
        }

        $postUrl = trim((string) ($data['post_url'] ?? ''));
        if ($postUrl === '') {
            $postUrl = $listing?->destination_url
                ?: $program?->post_url
                ?: 'https://upclift.com/brand/reports';
        }

        $code = 'CMP-'.(1000 + EmployerContentComplaint::query()->count() + random_int(1, 99));
        $payload = [
            'employer_id' => $employer->id,
            'program_id' => $program?->id,
            'code' => $code,
            'campaign_ref' => $data['campaign_ref']
                ?? ($subjectType === 'job'
                    ? 'JOB-'.$listing->id
                    : 'JO-C-'.$program->id),
            'platform' => $data['platform'],
            'post_url' => $postUrl,
            'category' => $data['category'],
            'description' => $data['description'],
            'seen_on' => $data['seen_on'],
            'status' => 'open',
            'outcome' => null,
            'timeline' => [
                [
                    'text' => $subjectType === 'job'
                        ? 'Job report received and queued'
                        : 'Campaign report received and queued',
                    'at' => now()->toIso8601String(),
                ],
            ],
        ];

        if (Schema::hasColumn('employer_content_complaints', 'subject_type')) {
            $payload['subject_type'] = $subjectType;
        }
        if (Schema::hasColumn('employer_content_complaints', 'listing_id')) {
            $payload['listing_id'] = $listing?->id;
        }
        if (Schema::hasColumn('employer_content_complaints', 'pricing_model')) {
            $payload['pricing_model'] = $pricingModel;
        }
        if (Schema::hasColumn('employer_content_complaints', 'urgency')) {
            $payload['urgency'] = $data['urgency'] ?? 'Normal';
        }
        if (Schema::hasColumn('employer_content_complaints', 'additional_urls')) {
            $payload['additional_urls'] = $data['additional_urls'] ?? null;
        }
        if (Schema::hasColumn('employer_content_complaints', 'evidence')) {
            $payload['evidence'] = $data['evidence'] ?? [];
        }

        $complaint = EmployerContentComplaint::create($payload);
        $complaint->load(['program:id,title,pricing_model', 'listing:id,title,company_name']);

        return $this->success(['complaint' => $this->serialize($complaint)], 201);
    }

    public function show(Request $request, EmployerContentComplaint $complaint): JsonResponse
    {
        $employer = $this->employerOrFail($request);
        if ((int) $complaint->employer_id !== (int) $employer->id) {
            return $this->error('NOT_FOUND', 'Complaint not found.', 404);
        }

        return $this->success([
            'complaint' => $this->serialize(
                $complaint->loadMissing(['program:id,title,pricing_model', 'listing:id,title,company_name'])
            ),
        ]);
    }

    private function serialize(EmployerContentComplaint $c): array
    {
        $status = Str::title(str_replace('_', ' ', $c->status));
        $evidence = is_array($c->evidence) ? $c->evidence : [];
        $evidenceLabel = $evidence === []
            ? 'None'
            : implode(', ', $evidence);
        $subjectType = $c->subject_type ?: ($c->listing_id ? 'job' : 'campaign');
        $subjectLabel = $subjectType === 'job'
            ? ($c->listing?->title ?: ('Job #'.$c->listing_id))
            : ($c->program?->title ?: ($c->campaign_ref ?: 'Campaign'));

        return [
            'id' => $c->code,
            'numeric_id' => $c->id,
            'subject_type' => $subjectType,
            'pricing_model' => $c->pricing_model ?: $c->program?->pricing_model,
            'camp' => $c->campaign_ref ?: ($c->program_id ? 'JO-C-'.$c->program_id : ($c->listing_id ? 'JOB-'.$c->listing_id : '—')),
            'camp_name' => $subjectLabel,
            'listing_id' => $c->listing_id,
            'program_id' => $c->program_id,
            'plat' => $c->platform,
            'cat' => $c->category,
            'urgency' => $c->urgency ?: 'Normal',
            'date' => optional($c->seen_on)->format('d M Y') ?: optional($c->created_at)->format('d M Y'),
            'status' => $status,
            'upd' => optional($c->updated_at)->format('d M'),
            'outcome' => $c->outcome ?: '—',
            'admin_note' => $c->admin_note,
            'post_url' => $c->post_url,
            'description' => $c->description,
            'additional_urls' => $c->additional_urls,
            'evidence' => $evidence,
            'evidence_label' => $evidenceLabel,
            'timeline' => $c->timeline ?? [],
        ];
    }
}
