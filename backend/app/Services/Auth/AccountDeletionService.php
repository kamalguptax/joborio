<?php

namespace App\Services\Auth;

use App\Models\Creator;
use App\Models\EarningLedger;
use App\Models\Employer;
use App\Models\NetworkMember;
use App\Models\Program;
use App\Models\Publisher;
use App\Models\User;
use App\Models\WithdrawalRequest;
use App\Services\Payments\WithdrawalService;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Str;

/**
 * Deletes an account the safe way.
 *
 * A hard DELETE on users would cascade into creators / employers / publishers and wipe
 * earnings, ledger and payout history. So the row is kept but anonymised: the person can
 * no longer sign in, their personal data is removed and their email is freed for re-use.
 */
class AccountDeletionService
{
    public function __construct(private WithdrawalService $withdrawals) {}

    /**
     * Things that should be settled before the account goes away.
     *
     * @return list<string> human readable reasons; empty = safe to delete
     */
    public function blockers(User $user): array
    {
        $out = [];

        if ($creator = $user->creator) {
            $open = (float) EarningLedger::query()
                ->where('creator_id', $creator->id)
                ->whereIn('state', ['pending', 'approved', 'payable'])
                ->sum('net_usd');
            if ($open > 0) {
                $out[] = 'Earnings of $'.number_format($open, 2).' are still pending or unpaid. Withdraw them or wait until they are paid.';
            }
            if ($this->hasOpenWithdrawal('creator', (int) $creator->id)) {
                $out[] = 'A withdrawal request is still being processed.';
            }
        }

        if ($employer = $user->employer) {
            $balance = (float) ($employer->prepaid_balance_usd ?? 0);
            if ($balance > 0) {
                $out[] = 'Your brand wallet still holds $'.number_format($balance, 2).'. Contact support to have it refunded first.';
            }
            if (Program::query()->where('employer_id', $employer->id)->where('status', 'active')->exists()) {
                $out[] = 'You have active campaigns. Pause or close them first.';
            }
        }

        foreach ($user->publisherUsers()->where('is_active', true)->where('role', 'owner')->get() as $membership) {
            $publisherId = (int) $membership->publisher_id;
            if (NetworkMember::query()->where('publisher_id', $publisherId)->where('status', 'active')->exists()) {
                $out[] = 'Your network still has active members. Remove or release them first.';
            }
            if ($this->withdrawals->availableUsd('publisher', $publisherId) > 0
                || $this->hasOpenWithdrawal('publisher', $publisherId)) {
                $out[] = 'Your publisher wallet still has an unpaid balance or an open withdrawal.';
            }
        }

        foreach (NetworkMember::query()->where('user_id', $user->id)->where('status', 'active')->get() as $member) {
            if ($this->withdrawals->availableUsd('network_member', (int) $member->id) > 0
                || $this->hasOpenWithdrawal('network_member', (int) $member->id)) {
                $out[] = 'Your member wallet still has an unpaid balance or an open withdrawal.';
                break;
            }
        }

        return array_values(array_unique($out));
    }

    public function delete(User $user, ?string $reason = null): void
    {
        $avatar = (string) $user->getRawOriginal('avatar_path');
        $cover = (string) $user->getRawOriginal('cover_path');

        DB::transaction(function () use ($user, $reason) {
            // Sign out everywhere.
            $user->tokens()->delete();

            if ($creator = $user->creator) {
                $this->scrubCreator($creator);
            }

            // Out of every publisher team / member list.
            $user->publisherUsers()->update(['is_active' => false]);
            NetworkMember::query()->where('user_id', $user->id)->get()->each(function (NetworkMember $m) {
                $m->forceFill([
                    'status' => 'removed',
                    'left_at' => $m->left_at ?? now(),
                    'payout_holder_name' => null,
                    'payout_upi_id' => null,
                    'payout_paypal_email' => null,
                    'payout_bank_name' => null,
                    'payout_account_number' => null,
                    'payout_ifsc' => null,
                ])->save();
            });

            if (Schema::hasTable('employer_api_keys') && ($employer = $user->employer)) {
                DB::table('employer_api_keys')->where('employer_id', $employer->id)->delete();
            }

            $user->forceFill([
                'name' => 'Deleted user',
                'email' => 'deleted-'.$user->id.'-'.Str::lower(Str::random(8)).'@deleted.invalid',
                'password' => Hash::make(Str::random(40)),
                'google_id' => null,
                'linkedin_id' => null,
                'avatar_path' => null,
                'cover_path' => null,
                'remember_token' => null,
                'is_active' => false,
                'deleted_at' => now(),
                'deletion_reason' => $reason ? Str::limit($reason, 500, '') : null,
            ])->save();
        });

        // Files go last, after the database change has committed.
        foreach ([$avatar, $cover] as $path) {
            $this->deleteFile($path);
        }
    }

    private function hasOpenWithdrawal(string $role, int $accountId): bool
    {
        return WithdrawalRequest::query()
            ->where('role', $role)
            ->where('account_id', $accountId)
            ->whereIn('status', ['pending', 'approved'])
            ->exists();
    }

    /** Removes the public page and payout details; earnings history stays. */
    private function scrubCreator(Creator $creator): void
    {
        $blank = [
            'handle' => 'deleted-'.$creator->id,
            'bio' => null,
            'profile_photo_path' => null,
            'social_links' => null,
            'payout_holder_name' => null,
            'payout_upi_id' => null,
            'payout_paypal_email' => null,
            'payout_bank_name' => null,
            'payout_account_number' => null,
            'payout_ifsc' => null,
        ];

        $creator->forceFill(array_filter(
            $blank,
            fn ($_, $col) => Schema::hasColumn('creators', $col),
            ARRAY_FILTER_USE_BOTH,
        ))->save();
    }

    private function deleteFile(string $relativePath): void
    {
        if ($relativePath === '' || str_contains($relativePath, '..') || \App\Support\CoverPresets::isStored($relativePath)) {
            return;
        }
        $abs = rtrim(storage_path('app/public'), '/\\').'/'.ltrim($relativePath, '/');
        if (is_file($abs)) {
            @unlink($abs);
        }
    }
}
