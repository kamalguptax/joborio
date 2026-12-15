<?php

namespace App\Models;

use App\Support\EmployerBilling;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

class Employer extends Model
{
    protected $fillable = [
        'user_id',
        'company_name',
        'trading_name',
        'website',
        'country_code',
        'entity_region',
        'business_email',
        'phone',
        'primary_contact',
        'gst_number',
        'pan_number',
        'tax_id',
        'billing_address',
        'payment_method',
        'payment_upi_id',
        'payment_account_name',
        'payment_bank_name',
        'payment_account_number',
        'payment_ifsc',
        'job_preferences',
        'notification_preferences',
        'portal_settings',
        'verified_at',
        'billing_completed_at',
        'prepaid_balance_usd',
        'logo_path',
    ];

    protected $appends = [
        'logo_url',
    ];

    protected function casts(): array
    {
        return [
            'verified_at' => 'datetime',
            'billing_completed_at' => 'datetime',
            'job_preferences' => 'array',
            'notification_preferences' => 'array',
            'portal_settings' => 'array',
            'prepaid_balance_usd' => 'decimal:4',
        ];
    }

    /**
     * Brand logo shown on campaign cards. Uses the logo uploaded for the brand, and falls
     * back to the brand account's profile photo when that relation is already loaded.
     */
    public function getLogoUrlAttribute(): ?string
    {
        $path = trim((string) ($this->attributes['logo_path'] ?? ''));
        if ($path !== '') {
            return url('/api/v1/media/'.ltrim($path, '/'));
        }

        if ($this->relationLoaded('user')) {
            return $this->user?->avatar_url;
        }

        return null;
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function programs(): HasMany
    {
        return $this->hasMany(Program::class);
    }

    public function contentComplaints(): HasMany
    {
        return $this->hasMany(EmployerContentComplaint::class);
    }

    public function teamMembers(): HasMany
    {
        return $this->hasMany(EmployerTeamMember::class);
    }

    public function assets(): HasMany
    {
        return $this->hasMany(EmployerAsset::class);
    }

    public function supportTickets(): HasMany
    {
        return $this->hasMany(EmployerSupportTicket::class);
    }

    public function apiKeys(): HasMany
    {
        return $this->hasMany(EmployerApiKey::class);
    }

    public function ledgerEntries(): HasMany
    {
        return $this->hasMany(EmployerLedgerEntry::class);
    }

    public function canGoLive(): bool
    {
        return EmployerBilling::canGoLive($this);
    }

    public function billingMissing(): array
    {
        return EmployerBilling::missingFields($this);
    }

    public function billingMissingLabels(): array
    {
        return EmployerBilling::missingLabels($this);
    }

    /** Credit prepaid wallet (admin top-up / campaign launch). */
    public function creditPrepaid(
        float $amountUsd,
        string $entryType = 'Wallet top-up',
        ?string $reference = null,
    ): EmployerLedgerEntry {
        if ($amountUsd <= 0) {
            throw ValidationException::withMessages([
                'amount_usd' => ['Amount must be greater than zero.'],
            ]);
        }

        return DB::transaction(function () use ($amountUsd, $entryType, $reference) {
            $locked = static::query()->whereKey($this->id)->lockForUpdate()->firstOrFail();
            $locked->update([
                'prepaid_balance_usd' => round((float) $locked->prepaid_balance_usd + $amountUsd, 4),
            ]);

            return EmployerLedgerEntry::create([
                'employer_id' => $locked->id,
                'program_id' => null,
                'code' => 'ADM-'.Str::upper(Str::random(6)),
                'entry_type' => $entryType,
                'debit_usd' => 0,
                'credit_usd' => $amountUsd,
                'reference' => $reference,
                'meta' => ['source' => 'admin_credit'],
            ]);
        });
    }

    /** Debit prepaid wallet (campaign budget reserve). */
    public function debitPrepaid(
        float $amountUsd,
        string $entryType = 'Campaign budget reserved',
        ?string $reference = null,
        ?int $programId = null,
    ): EmployerLedgerEntry {
        if ($amountUsd <= 0) {
            throw ValidationException::withMessages([
                'amount_usd' => ['Amount must be greater than zero.'],
            ]);
        }

        return DB::transaction(function () use ($amountUsd, $entryType, $reference, $programId) {
            $locked = static::query()->whereKey($this->id)->lockForUpdate()->firstOrFail();
            $balance = round((float) ($locked->prepaid_balance_usd ?? 0), 4);
            if ($balance < $amountUsd) {
                throw ValidationException::withMessages([
                    'prepaid_balance_usd' => [
                        sprintf(
                            'Wallet balance ($%.2f) is less than the required amount ($%.2f).',
                            $balance,
                            $amountUsd,
                        ),
                    ],
                ]);
            }

            $locked->update([
                'prepaid_balance_usd' => round($balance - $amountUsd, 4),
            ]);

            return EmployerLedgerEntry::create([
                'employer_id' => $locked->id,
                'program_id' => $programId,
                'code' => 'DEB-'.Str::upper(Str::random(6)),
                'entry_type' => $entryType,
                'debit_usd' => $amountUsd,
                'credit_usd' => 0,
                'reference' => $reference,
                'meta' => ['source' => 'campaign_budget'],
            ]);
        });
    }
}
