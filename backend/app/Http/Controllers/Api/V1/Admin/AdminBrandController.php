<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Controller;
use App\Models\AttributionEvent;
use App\Models\Employer;
use App\Models\EmployerLedgerEntry;
use App\Models\PpaApplication;
use App\Models\PprRegistration;
use App\Models\Program;
use App\Models\User;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use App\Support\EmployerBilling;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Rules\Password;
use Illuminate\Validation\ValidationException;

class AdminBrandController extends Controller
{
    use ApiResponse;

    /** Lightweight brand picker for campaign launch, etc. */
    public function index(Request $request): JsonResponse
    {
        $search = trim((string) $request->query('search', ''));
        $query = Employer::query()
            ->with(['user:id,email,name,is_active,avatar_path'])
            ->orderBy('company_name');

        if ($search !== '') {
            $like = '%'.$search.'%';
            $query->where(function ($q) use ($like) {
                $q->where('company_name', 'like', $like)
                    ->orWhere('trading_name', 'like', $like)
                    ->orWhere('business_email', 'like', $like)
                    ->orWhereHas('user', function ($uq) use ($like) {
                        $uq->where('email', 'like', $like)->orWhere('name', 'like', $like);
                    });
            });
        }

        $brands = $query->limit(200)->get()->map(function (Employer $e) {
            $prefCountries = collect($e->job_preferences['countries'] ?? [])
                ->filter()
                ->map(fn ($c) => strtoupper((string) $c))
                ->values()
                ->all();

            return [
                'id' => $e->id,
                'company_name' => $e->company_name,
                'trading_name' => $e->trading_name,
                'email' => $e->business_email ?: $e->user?->email,
                'prepaid_balance_usd' => round((float) ($e->prepaid_balance_usd ?? 0), 4),
                'user_id' => $e->user_id,
                'logo_url' => $e->logo_url,
                'is_active' => (bool) ($e->user?->is_active ?? true),
                'country_code' => $e->country_code,
                'entity_region' => $e->entity_region,
                'traffic_countries' => $prefCountries !== []
                    ? $prefCountries
                    : array_values(array_filter([
                        strtoupper((string) ($e->country_code ?: $e->entity_region ?: '')),
                    ])),
                'created_at' => optional($e->created_at)?->toIso8601String(),
            ];
        });

        return $this->success(['brands' => $brands]);
    }

    /**
     * Admin-created brand: user + employer profile, already verified/active.
     */
    public function store(Request $request): JsonResponse
    {
        $data = $request->validate([
            'company_name' => ['required', 'string', 'max:255'],
            'trading_name' => ['nullable', 'string', 'max:255'],
            'email' => ['required', 'email', 'max:255', 'unique:users,email'],
            'password' => ['nullable', Password::defaults()],
            'website' => ['nullable', 'string', 'max:500'],
            'country_code' => ['nullable', 'string', 'size:2'],
            'entity_region' => ['nullable', 'string', 'max:16'],
            'primary_contact' => ['nullable', 'string', 'max:255'],
            'phone' => ['nullable', 'string', 'max:40'],
            'business_email' => ['nullable', 'email', 'max:255'],
            'billing_address' => ['nullable', 'string', 'max:2000'],
            'gst_number' => ['nullable', 'string', 'max:32'],
            'pan_number' => ['nullable', 'string', 'max:20'],
            'tax_id' => ['nullable', 'string', 'max:64'],
            'initial_wallet_usd' => ['nullable', 'numeric', 'min:0', 'max:1000000'],
        ]);

        $password = $data['password'] ?? Str::password(12);
        $trading = trim((string) ($data['trading_name'] ?? '')) ?: $data['company_name'];
        $region = strtoupper((string) ($data['entity_region'] ?? 'IN'));
        $country = strtoupper((string) ($data['country_code'] ?? ($region === 'UK' ? 'GB' : ($region === 'OTHER' ? 'XX' : $region))));
        $isIndia = $region === 'IN';

        // Mirror public brand signup: India needs GSTIN + PAN; others need tax ID + billing address.
        if ($isIndia) {
            $gst = strtoupper(trim((string) ($data['gst_number'] ?? '')));
            $pan = strtoupper(trim((string) ($data['pan_number'] ?? '')));
            if (! EmployerBilling::validGst($gst)) {
                throw ValidationException::withMessages([
                    'gst_number' => ['Enter a valid 15-character GSTIN.'],
                ]);
            }
            if (! preg_match('/^[A-Z]{5}[0-9]{4}[A-Z]$/', $pan)) {
                throw ValidationException::withMessages([
                    'pan_number' => ['Enter a valid 10-character company PAN.'],
                ]);
            }
            $data['gst_number'] = $gst;
            $data['pan_number'] = $pan;
        } else {
            $taxId = trim((string) ($data['tax_id'] ?? ''));
            $billing = trim((string) ($data['billing_address'] ?? ''));
            if ($taxId === '' || strlen($taxId) < 4) {
                throw ValidationException::withMessages([
                    'tax_id' => ['Tax ID / EIN / VAT is required.'],
                ]);
            }
            if ($billing === '' || strlen($billing) < 10) {
                throw ValidationException::withMessages([
                    'billing_address' => ['Full billing address (with country) is required.'],
                ]);
            }
            $data['tax_id'] = $taxId;
            $data['billing_address'] = $billing;
        }

        $result = DB::transaction(function () use ($data, $password, $trading, $region, $country, $request) {
            $user = User::create([
                'name' => $trading,
                'email' => strtolower(trim($data['email'])),
                'password' => Hash::make($password),
                'is_active' => true,
                'email_verified_at' => now(),
            ]);

            $payload = [
                'user_id' => $user->id,
                'company_name' => $data['company_name'],
                'website' => $data['website'] ?? null,
                'country_code' => $country,
                'business_email' => strtolower(trim((string) ($data['business_email'] ?? $data['email']))),
                'phone' => $data['phone'] ?? null,
                'primary_contact' => $data['primary_contact'] ?? null,
                'billing_address' => $data['billing_address'] ?? null,
                'verified_at' => now(),
                'billing_completed_at' => now(),
                'prepaid_balance_usd' => 0,
            ];

            if (Schema::hasColumn('employers', 'trading_name')) {
                $payload['trading_name'] = $trading;
            }
            if (Schema::hasColumn('employers', 'entity_region')) {
                $payload['entity_region'] = $region;
            }
            if (! empty($data['gst_number']) && Schema::hasColumn('employers', 'gst_number')) {
                $payload['gst_number'] = strtoupper(trim((string) $data['gst_number']));
            }
            if (! empty($data['pan_number']) && Schema::hasColumn('employers', 'pan_number')) {
                $payload['pan_number'] = strtoupper(trim((string) $data['pan_number']));
            }
            if (! empty($data['tax_id']) && Schema::hasColumn('employers', 'tax_id')) {
                $payload['tax_id'] = trim((string) $data['tax_id']);
            }

            $employer = Employer::create($payload);
            $user->assignRole('employer');

            $initial = round((float) ($data['initial_wallet_usd'] ?? 0), 4);
            if ($initial > 0) {
                $employer->creditPrepaid(
                    $initial,
                    'Admin onboard top-up',
                    'admin:'.$request->user()->id,
                );
            }

            return [
                'user' => $user->fresh()->load('roles:id,name', 'employer'),
                'employer' => $employer->fresh(),
                'temporary_password' => ($data['password'] ?? null) ? null : $password,
            ];
        });

        return $this->success($result, 201);
    }

    public function show(Employer $employer): JsonResponse
    {
        $employer->load('user.roles:id,name');

        $programs = Program::query()
            ->where('employer_id', $employer->id)
            ->orderByDesc('id')
            ->get([
                'id', 'title', 'status', 'pricing_model', 'promotion_type',
                'rate_usd', 'budget_total_usd', 'budget_spent_usd', 'listing_id',
                'created_at',
            ]);

        $programIds = $programs->pluck('id')->all();
        $listingIds = $programs->pluck('listing_id')->filter()->values()->all();

        $clicks = 0;
        $conversions = 0;
        if ($listingIds !== []) {
            $clicks = (int) AttributionEvent::query()
                ->whereIn('listing_id', $listingIds)
                ->whereIn('event_type', ['click', 'job_view', 'job_apply', 'page_view'])
                ->count();
            $conversions = (int) AttributionEvent::query()
                ->whereIn('listing_id', $listingIds)
                ->whereIn('event_type', ['signup', 'ppr', 'registration', 'application', 'conversion'])
                ->count();
        }

        $ppa = $programIds === []
            ? collect()
            : PpaApplication::query()
                ->whereIn('program_id', $programIds)
                ->with(['creator:id,handle', 'program:id,title'])
                ->orderByDesc('id')
                ->limit(40)
                ->get();

        $ppr = $listingIds === []
            ? collect()
            : PprRegistration::query()
                ->whereIn('listing_id', $listingIds)
                ->with(['creator:id,handle', 'listing:id,title'])
                ->orderByDesc('id')
                ->limit(40)
                ->get();

        $approvedSpend = round((float) $programs->sum('budget_spent_usd'), 2);
        $totalBudget = round((float) $programs->sum('budget_total_usd'), 2);
        $wallet = round((float) ($employer->prepaid_balance_usd ?? 0), 4);

        $ledger = EmployerLedgerEntry::query()
            ->where('employer_id', $employer->id)
            ->orderByDesc('id')
            ->limit(30)
            ->get();

        $recentEvents = $listingIds === []
            ? collect()
            : AttributionEvent::query()
                ->whereIn('listing_id', $listingIds)
                ->with(['listing:id,title', 'creator:id,handle'])
                ->orderByDesc('id')
                ->limit(40)
                ->get();

        $ppaPending = $ppa->where('status', 'pending')->count();
        $ppaApproved = $ppa->whereIn('status', ['confirmed', 'approved', 'hired'])->count();
        $ppaRejected = $ppa->whereIn('status', ['rejected', 'disputed'])->count();

        return $this->success([
            'employer' => $employer,
            'user' => $employer->user,
            'kpis' => [
                'wallet_usd' => $wallet,
                'campaigns' => $programs->count(),
                'active_campaigns' => $programs->where('status', 'active')->count(),
                'budget_total_usd' => $totalBudget,
                'approved_spend_usd' => $approvedSpend,
                'clicks' => $clicks,
                'conversions' => $conversions + $ppa->count() + $ppr->count(),
                'ppa_pending' => $ppaPending,
                'ppa_approved' => $ppaApproved,
                'ppa_rejected' => $ppaRejected,
                'ppr_total' => $ppr->count(),
            ],
            'programs' => $programs,
            'conversions' => [
                'ppa' => $ppa,
                'ppr' => $ppr,
                'events' => $recentEvents,
            ],
            'ledger' => $ledger,
        ]);
    }

    /**
     * Edit a brand's company, contact, tax and login details (admin).
     * Tax fields are only format-checked when filled, so older brands can still be edited.
     */
    public function update(Request $request, Employer $employer): JsonResponse
    {
        $employer->loadMissing('user');
        $user = $employer->user;

        $data = $request->validate([
            'company_name' => ['sometimes', 'required', 'string', 'max:255'],
            'trading_name' => ['sometimes', 'required', 'string', 'max:255'],
            'email' => [
                'sometimes', 'required', 'email', 'max:255',
                Rule::unique('users', 'email')->ignore($employer->user_id),
            ],
            'website' => ['sometimes', 'nullable', 'string', 'max:500'],
            'entity_region' => ['sometimes', 'nullable', 'string', 'max:16'],
            'primary_contact' => ['sometimes', 'nullable', 'string', 'max:255'],
            'phone' => ['sometimes', 'nullable', 'string', 'max:40'],
            'business_email' => ['sometimes', 'nullable', 'email', 'max:255'],
            'billing_address' => ['sometimes', 'nullable', 'string', 'max:2000'],
            'gst_number' => ['sometimes', 'nullable', 'string', 'max:32'],
            'pan_number' => ['sometimes', 'nullable', 'string', 'max:20'],
            'tax_id' => ['sometimes', 'nullable', 'string', 'max:64'],
        ]);

        if (! empty($data['gst_number'])) {
            $data['gst_number'] = strtoupper(trim($data['gst_number']));
            if (! EmployerBilling::validGst($data['gst_number'])) {
                throw ValidationException::withMessages([
                    'gst_number' => ['Enter a valid 15-character GSTIN.'],
                ]);
            }
        }
        if (! empty($data['pan_number'])) {
            $data['pan_number'] = strtoupper(trim($data['pan_number']));
            if (! preg_match('/^[A-Z]{5}[0-9]{4}[A-Z]$/', $data['pan_number'])) {
                throw ValidationException::withMessages([
                    'pan_number' => ['Enter a valid 10-character company PAN.'],
                ]);
            }
        }
        if (! empty($data['tax_id']) && strlen(trim($data['tax_id'])) < 4) {
            throw ValidationException::withMessages([
                'tax_id' => ['Tax ID / EIN / VAT looks too short.'],
            ]);
        }

        DB::transaction(function () use ($data, $employer, $user) {
            $payload = [];
            foreach ([
                'company_name', 'trading_name', 'website', 'primary_contact', 'phone',
                'business_email', 'billing_address', 'gst_number', 'pan_number', 'tax_id',
            ] as $key) {
                if (! array_key_exists($key, $data)) {
                    continue;
                }
                $value = is_string($data[$key]) ? trim($data[$key]) : $data[$key];
                $payload[$key] = $value === '' ? null : $value;
            }
            if (isset($payload['business_email'])) {
                $payload['business_email'] = strtolower($payload['business_email']);
            }

            if (! empty($data['entity_region'])) {
                $region = strtoupper(trim($data['entity_region']));
                $payload['entity_region'] = $region;
                $payload['country_code'] = $region === 'UK' ? 'GB' : ($region === 'OTHER' ? 'XX' : $region);
            }

            foreach (array_keys($payload) as $col) {
                if (! Schema::hasColumn('employers', $col)) {
                    unset($payload[$col]);
                }
            }
            if ($payload !== []) {
                $employer->forceFill($payload)->save();
            }

            if ($user) {
                $userPayload = [];
                if (! empty($data['email'])) {
                    $userPayload['email'] = strtolower(trim($data['email']));
                }
                if (! empty($payload['trading_name'])) {
                    $userPayload['name'] = $payload['trading_name'];
                }
                if ($userPayload !== []) {
                    $user->forceFill($userPayload)->save();
                }
            }
        });

        return $this->success([
            'employer' => $employer->fresh(),
            'user' => $employer->user?->fresh(),
        ]);
    }

    public function creditWallet(Request $request, Employer $employer): JsonResponse
    {
        $data = $request->validate([
            'amount_usd' => ['required', 'numeric', 'min:0.01', 'max:1000000'],
            'note' => ['nullable', 'string', 'max:255'],
        ]);

        $amount = round((float) $data['amount_usd'], 4);
        $entry = $employer->creditPrepaid(
            $amount,
            $data['note'] ?? 'Admin wallet top-up',
            'admin:'.$request->user()->id,
        );

        $fresh = $employer->fresh();

        return $this->success([
            'employer' => $fresh,
            'entry' => $entry,
            'prepaid_balance_usd' => round((float) ($fresh?->prepaid_balance_usd ?? 0), 4),
        ]);
    }
}
