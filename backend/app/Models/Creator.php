<?php

namespace App\Models;

use App\Support\CreatorSocialLinks;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Facades\Schema;

class Creator extends Model
{
    protected $fillable = [
        'user_id',
        'handle',
        'bio',
        'profile_photo_path',
        'accent_color',
        'social_links',
        'audience_countries',
        'prefer_remote',
        'promote_job_types',
        'opportunity_categories',
        'opportunity_targeting',
        'opportunity_preferences',
        'audience_size_estimate',
        'location',
        'location_country_code',
        'goals',
        'trust_tier',
        'trust_tier_updated_at',
        'referral_code',
        'referral_share_count',
        'pending_referral_code',
        'referred_by_creator_id',
        'referral_first_bonus_paid_at',
        'referral_override_ends_at',
        'onboarding_completed_at',
        'approval_status',
        'approved_at',
        'approved_by',
        'payout_method',
        'payout_currency',
        'payout_holder_name',
        'payout_upi_id',
        'payout_paypal_email',
        'payout_bank_name',
        'payout_account_number',
        'payout_ifsc',
    ];

    protected function casts(): array
    {
        return [
            'social_links' => 'array',
            'audience_countries' => 'array',
            'prefer_remote' => 'boolean',
            'promote_job_types' => 'array',
            'goals' => 'array',
            'opportunity_categories' => 'array',
            'opportunity_targeting' => 'array',
            'opportunity_preferences' => 'array',
            'onboarding_completed_at' => 'datetime',
            'approved_at' => 'datetime',
            'trust_tier_updated_at' => 'datetime',
            'referral_first_bonus_paid_at' => 'datetime',
            'referral_override_ends_at' => 'datetime',
        ];
    }

    public function isApproved(): bool
    {
        if (! Schema::hasColumn('creators', 'approval_status')) {
            return true;
        }

        return ($this->approval_status ?? 'incomplete') === 'approved';
    }

    /**
     * Full creator profile required before the account enters the admin
     * approval queue. Incomplete drafts stay off Pending approval.
     */
    public function isProfileCompleteForApproval(): bool
    {
        if (! $this->onboarding_completed_at) {
            return false;
        }

        if (strlen(trim((string) $this->handle)) < 3) {
            return false;
        }

        if (trim((string) ($this->bio ?? '')) === '') {
            return false;
        }

        if (! CreatorSocialLinks::hasAtLeastOne(
            is_array($this->social_links) ? $this->social_links : null,
        )) {
            return false;
        }

        $nicheCount = $this->relationLoaded('niches')
            ? $this->niches->count()
            : $this->niches()->count();

        return $nicheCount >= 1;
    }

    /**
     * Move incomplete ↔ pending based on profile completeness.
     * Never overrides an admin approved / rejected decision.
     */
    public function syncApprovalQueueStatus(): void
    {
        if (! Schema::hasColumn('creators', 'approval_status')) {
            return;
        }

        $current = (string) ($this->approval_status ?? 'incomplete');
        if (in_array($current, ['approved', 'rejected'], true)) {
            return;
        }

        $next = $this->isProfileCompleteForApproval() ? 'pending' : 'incomplete';
        if ($current === $next) {
            return;
        }

        $this->forceFill(['approval_status' => $next])->save();
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function niches(): BelongsToMany
    {
        return $this->belongsToMany(Niche::class, 'creator_niche');
    }

    public function listings(): BelongsToMany
    {
        return $this->belongsToMany(Listing::class, 'creator_listing')
            ->withPivot(['is_pinned', 'is_hidden']);
    }

    public function programs(): BelongsToMany
    {
        return $this->belongsToMany(Program::class, 'program_creator')
            ->withPivot(['opted_in_at', 'status']);
    }

    public function trackingTokens(): HasMany
    {
        return $this->hasMany(TrackingToken::class);
    }

    public function earnings(): HasMany
    {
        return $this->hasMany(EarningLedger::class);
    }

    public function referredCreators(): HasMany
    {
        return $this->hasMany(Creator::class, 'referred_by_creator_id');
    }

    public function publicUrl(): string
    {
        $base = rtrim(config('upclift.creator_link_base'), '/');

        return "{$base}/@{$this->handle}";
    }
}
