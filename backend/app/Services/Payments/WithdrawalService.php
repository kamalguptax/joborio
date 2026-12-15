<?php

namespace App\Services\Payments;

use App\Models\Creator;
use App\Models\EarningLedger;
use App\Models\MemberSettlementRecord;
use App\Models\NetworkMember;
use App\Models\Publisher;
use App\Models\PublisherLedgerEntry;
use App\Models\User;
use App\Models\WithdrawalRequest;
use App\Services\Notifications\UserNotificationService;
use App\Services\Platform\PlatformSettingsService;
use App\Services\Publishers\PublisherLedgerService;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use InvalidArgumentException;

class WithdrawalService
{
    public function __construct(
        private PlatformSettingsService $settings,
        private PublisherLedgerService $publisherLedger,
        private PaymentEvidenceService $evidence,
        private UserNotificationService $notifications,
    ) {}

    public function minPayoutUsd(): float
    {
        return (float) ($this->settings->payoutStructure()['min_payout_usd'] ?? 10);
    }

    public function availableUsd(string $role, int $accountId): float
    {
        $pendingHolds = (float) WithdrawalRequest::query()
            ->where('role', $role)
            ->where('account_id', $accountId)
            ->whereIn('status', ['pending', 'approved'])
            ->sum('amount_usd');

        $raw = match ($role) {
            'creator' => (float) EarningLedger::query()
                ->where('creator_id', $accountId)
                ->where('state', 'payable')
                ->sum('net_usd'),
            'publisher' => (float) ($this->publisherLedger->balances(
                Publisher::query()->findOrFail($accountId),
            )['payable_usd'] ?? 0),
            'network_member' => (float) MemberSettlementRecord::query()
                ->where('network_member_id', $accountId)
                ->where('status', 'settled')
                ->sum('amount_usd')
                - (float) WithdrawalRequest::query()
                    ->where('role', 'network_member')
                    ->where('account_id', $accountId)
                    ->where('status', 'paid')
                    ->sum('amount_usd'),
            default => 0.0,
        };

        // Creator/publisher: subtract pending/approved holds from payable.
        // Network: settled settlements minus paid withdrawals, then also hold pending.
        if ($role === 'network_member') {
            return max(0.0, round($raw - $pendingHolds, 4));
        }

        return max(0.0, round($raw - $pendingHolds, 4));
    }

    /**
     * @param  array<string, mixed>  $payoutDetails
     */
    public function request(
        User $user,
        string $role,
        int $accountId,
        float $amount,
        string $payoutMethod,
        array $payoutDetails,
        ?string $userNote = null,
    ): WithdrawalRequest {
        if (! in_array($role, WithdrawalRequest::ROLES, true)) {
            throw new InvalidArgumentException('Invalid withdrawal role.');
        }

        $amount = round($amount, 4);
        $min = $this->minPayoutUsd();
        if ($amount < $min) {
            throw new InvalidArgumentException('Minimum withdrawal is $'.number_format($min, 2).' USD.');
        }

        if (! in_array($payoutMethod, ['upi', 'bank_transfer', 'paypal'], true)) {
            throw new InvalidArgumentException('Choose UPI, bank transfer, or PayPal.');
        }

        $payoutDetails = $this->normalizeDetails($payoutMethod, $payoutDetails);
        $this->assertPayoutDetails($payoutMethod, $payoutDetails);

        // The balance check and the insert happen under a lock on the account, so two
        // quick clicks (or two tabs) can never both pass the check and overdraw the wallet.
        $row = DB::transaction(function () use ($user, $role, $accountId, $amount, $payoutMethod, $payoutDetails, $userNote) {
            $this->lockAccount($role, $accountId);

            $available = $this->availableUsd($role, $accountId);
            if ($amount > $available) {
                throw new InvalidArgumentException(
                    'Insufficient available balance. Available $'.number_format($available, 2).' USD.',
                );
            }

            return WithdrawalRequest::create([
                'user_id' => $user->id,
                'role' => $role,
                'account_id' => $accountId,
                'amount_usd' => $amount,
                'currency' => 'USD',
                'status' => 'pending',
                'payout_method' => $payoutMethod,
                'payout_details' => $payoutDetails,
                'user_note' => $userNote,
            ]);
        });

        $this->safeNotify(
            $user,
            'withdrawal_requested',
            'Withdrawal requested',
            'We received your withdrawal request of $'.number_format($amount, 2).'. It is now waiting for admin review.',
            ['withdrawal_id' => $row->id],
        );

        return $row;
    }

    /**
     * Persist payout details as the account's default withdrawal destination.
     *
     * @param  array<string, mixed>  $payoutDetails
     */
    public function saveDefaultAccount(string $role, int $accountId, string $payoutMethod, array $payoutDetails): array
    {
        $payoutDetails = $this->normalizeDetails($payoutMethod, $payoutDetails);
        $this->assertPayoutDetails($payoutMethod, $payoutDetails);

        $fields = [
            'payout_method' => $payoutMethod,
            'payout_holder_name' => $payoutDetails['holder_name'] ?? null,
            'payout_upi_id' => $payoutDetails['upi_id'] ?? null,
            'payout_paypal_email' => $payoutDetails['paypal_email'] ?? null,
            'payout_bank_name' => $payoutDetails['bank_name'] ?? null,
            'payout_account_number' => $payoutDetails['account_number'] ?? null,
            'payout_ifsc' => isset($payoutDetails['ifsc'])
                ? strtoupper((string) $payoutDetails['ifsc'])
                : null,
        ];

        $model = match ($role) {
            'creator' => Creator::query()->findOrFail($accountId),
            'publisher' => Publisher::query()->findOrFail($accountId),
            'network_member' => NetworkMember::query()->findOrFail($accountId),
            default => throw new InvalidArgumentException('Invalid withdrawal role.'),
        };

        $model->update($fields);

        return $this->defaultAccountPayload($model->fresh());
    }

    /**
     * @return array<string, mixed>
     */
    public function defaultAccountPayload(?object $model): array
    {
        if (! $model) {
            return [
                'payout_method' => null,
                'payout_holder_name' => null,
                'payout_upi_id' => null,
                'payout_paypal_email' => null,
                'payout_bank_name' => null,
                'payout_account_number' => null,
                'payout_ifsc' => null,
                'has_default' => false,
                'summary' => null,
            ];
        }

        $method = $model->payout_method ?? null;
        $summary = match ($method) {
            'upi' => trim(($model->payout_holder_name ?? '').' · '.($model->payout_upi_id ?? '')),
            'paypal' => (string) ($model->payout_paypal_email ?? ''),
            'bank_transfer' => trim(
                ($model->payout_holder_name ?? '')
                .' · '.($model->payout_bank_name ?? '')
                .' · ****'.substr((string) ($model->payout_account_number ?? ''), -4)
                .' · '.($model->payout_ifsc ?? ''),
            ),
            default => null,
        };

        $complete = match ($method) {
            'upi' => filled($model->payout_holder_name ?? null) && filled($model->payout_upi_id ?? null),
            'paypal' => filled($model->payout_paypal_email ?? null),
            'bank_transfer' => filled($model->payout_holder_name ?? null)
                && filled($model->payout_bank_name ?? null)
                && filled($model->payout_account_number ?? null)
                && filled($model->payout_ifsc ?? null),
            default => false,
        };

        return [
            'payout_method' => $method,
            'payout_holder_name' => $model->payout_holder_name ?? null,
            'payout_upi_id' => $model->payout_upi_id ?? null,
            'payout_paypal_email' => $model->payout_paypal_email ?? null,
            'payout_bank_name' => $model->payout_bank_name ?? null,
            'payout_account_number' => $model->payout_account_number ?? null,
            'payout_ifsc' => $model->payout_ifsc ?? null,
            'has_default' => $complete,
            'summary' => $summary ?: null,
        ];
    }

    public function cancel(WithdrawalRequest $request, User $user): WithdrawalRequest
    {
        if ((int) $request->user_id !== (int) $user->id) {
            throw new InvalidArgumentException('Withdrawal not found.');
        }

        return DB::transaction(function () use ($request) {
            // Re-read under a lock: the admin may be paying this exact request right now.
            $locked = WithdrawalRequest::query()->lockForUpdate()->findOrFail($request->id);
            if ($locked->status !== 'pending') {
                throw new InvalidArgumentException('Only pending withdrawals can be cancelled.');
            }
            $locked->update(['status' => 'cancelled']);

            return $locked->fresh();
        });
    }

    /**
     * @param  array{admin_note?: string|null}  $meta
     */
    public function reject(WithdrawalRequest $request, User $admin, array $meta = []): WithdrawalRequest
    {
        $request = DB::transaction(function () use ($request, $admin, $meta) {
            $locked = WithdrawalRequest::query()->lockForUpdate()->findOrFail($request->id);
            if (! in_array($locked->status, ['pending', 'approved'], true)) {
                throw new InvalidArgumentException('This withdrawal cannot be rejected.');
            }
            $locked->update([
                'status' => 'rejected',
                'admin_note' => $meta['admin_note'] ?? $locked->admin_note,
                'reviewed_by_user_id' => $admin->id,
                'reviewed_at' => now(),
            ]);

            return $locked;
        });

        if ($request->user) {
            $this->safeNotify(
                $request->user,
                'withdrawal_rejected',
                'Withdrawal rejected',
                'Your withdrawal request of $'.number_format((float) $request->amount_usd, 2).' was rejected.',
                ['withdrawal_id' => $request->id],
            );
        }

        return $request->fresh();
    }

    /**
     * Approve + mark paid with evidence (admin release).
     *
     * @param  array{admin_note?: string|null, evidence_note?: string|null, external_reference?: string|null}  $meta
     */
    public function pay(
        WithdrawalRequest $request,
        User $admin,
        UploadedFile $evidenceFile,
        array $meta = [],
    ): WithdrawalRequest {
        if (! in_array($request->status, ['pending', 'approved'], true)) {
            throw new InvalidArgumentException('This withdrawal cannot be paid.');
        }

        $stored = $this->evidence->store(
            $evidenceFile,
            'payment-evidence/withdrawals/'.$request->id,
        );

        return DB::transaction(function () use ($request, $admin, $stored, $meta) {
            // Two admins pressing "Pay" together must not settle the same request twice.
            $request = WithdrawalRequest::query()->lockForUpdate()->findOrFail($request->id);
            if (! in_array($request->status, ['pending', 'approved'], true)) {
                throw new InvalidArgumentException('This withdrawal cannot be paid.');
            }

            if ($request->role === 'creator') {
                $this->markCreatorPayableAsPaid((int) $request->account_id, (float) $request->amount_usd);
            } elseif ($request->role === 'publisher') {
                $this->markPublisherPayableAsPaid((int) $request->account_id, (float) $request->amount_usd);
            }
            // network_member: settled settlements already belong to member; paid withdrawals track outflow.

            $request->update([
                'status' => 'paid',
                'admin_note' => $meta['admin_note'] ?? $request->admin_note,
                'evidence_path' => $stored['evidence_path'],
                'evidence_original_name' => $stored['evidence_original_name'],
                'evidence_mime' => $stored['evidence_mime'],
                'evidence_size' => $stored['evidence_size'],
                'evidence_uploaded_at' => $stored['evidence_uploaded_at'],
                'evidence_note' => $meta['evidence_note'] ?? null,
                'external_reference' => $meta['external_reference'] ?? null,
                'reviewed_by_user_id' => $admin->id,
                'reviewed_at' => now(),
                'paid_at' => now(),
            ]);

            if ($request->user) {
                $this->safeNotify(
                    $request->user,
                    'withdrawal_paid',
                    'Withdrawal paid',
                    'Your withdrawal of $'.number_format((float) $request->amount_usd, 2).' has been paid.',
                    ['withdrawal_id' => $request->id],
                );
            }

            return $request->fresh();
        });
    }

    /**
     * Unified statement rows for an account.
     *
     * @return list<array<string, mixed>>
     */
    public function statement(string $role, int $accountId, int $limit = 50): array
    {
        $rows = collect();

        if ($role === 'creator') {
            EarningLedger::query()
                ->where('creator_id', $accountId)
                ->latest('id')
                ->limit($limit)
                ->get()
                ->each(function (EarningLedger $e) use ($rows) {
                    $rows->push([
                        'id' => 'earn-'.$e->id,
                        'kind' => 'earning',
                        'label' => strtoupper((string) $e->earning_type).' earning',
                        'direction' => 'credit',
                        'amount_usd' => round((float) $e->net_usd, 4),
                        'status' => $e->state,
                        'occurred_at' => optional($e->paid_at ?? $e->approved_at ?? $e->created_at)?->toIso8601String(),
                    ]);
                });
        }

        if ($role === 'publisher') {
            PublisherLedgerEntry::query()
                ->where('publisher_id', $accountId)
                ->latest('id')
                ->limit($limit)
                ->get()
                ->each(function (PublisherLedgerEntry $e) use ($rows) {
                    $rows->push([
                        'id' => 'pled-'.$e->id,
                        'kind' => 'ledger',
                        'label' => 'Publisher '.$e->entry_type,
                        'direction' => in_array($e->entry_type, ['debit', 'reversal'], true) ? 'debit' : 'credit',
                        'amount_usd' => round((float) $e->net_usd, 4),
                        'status' => $e->state,
                        'reference' => $e->reference,
                        'occurred_at' => optional($e->paid_at ?? $e->occurred_at ?? $e->created_at)?->toIso8601String(),
                    ]);
                });
        }

        if ($role === 'network_member') {
            MemberSettlementRecord::query()
                ->where('network_member_id', $accountId)
                ->latest('id')
                ->limit($limit)
                ->get()
                ->each(function (MemberSettlementRecord $r) use ($rows) {
                    $rows->push([
                        'id' => 'ms-'.$r->id,
                        'kind' => 'settlement',
                        'label' => 'Member settlement',
                        'direction' => 'credit',
                        'amount_usd' => round((float) $r->amount_usd, 4),
                        'status' => $r->status,
                        'reference' => $r->period_label,
                        'occurred_at' => optional($r->settled_at ?? $r->created_at)?->toIso8601String(),
                    ]);
                });
        }

        WithdrawalRequest::query()
            ->where('role', $role)
            ->where('account_id', $accountId)
            ->latest('id')
            ->limit($limit)
            ->get()
            ->each(function (WithdrawalRequest $w) use ($rows) {
                $rows->push([
                    'id' => 'wd-'.$w->id,
                    'kind' => 'withdrawal',
                    'label' => 'Withdrawal via '.match ($w->payout_method) {
                        'upi' => 'UPI',
                        'bank_transfer' => 'bank transfer',
                        'paypal' => 'PayPal',
                        default => 'payout',
                    },
                    'direction' => 'debit',
                    'amount_usd' => round((float) $w->amount_usd, 4),
                    'status' => $w->status,
                    'reference' => $w->external_reference,
                    'occurred_at' => optional($w->paid_at ?? $w->created_at)?->toIso8601String(),
                ]);
            });

        return $rows
            ->sortByDesc('occurred_at')
            ->take($limit)
            ->values()
            ->all();
    }

    /** Max rows one statement request (page or PDF download) can return. */
    public const STATEMENT_MAX_ROWS = 5000;

    /**
     * Filtered + paginated wallet statement.
     *
     * Filters (all optional): direction=credit|debit, status, from / to
     * (YYYY-MM-DD, inclusive), q (label / reference / status text).
     * Paging: page, per_page (1-100, default 10). `all=1` returns every
     * matching row (up to STATEMENT_MAX_ROWS) — used for the PDF download.
     *
     * @param  array<string, mixed>  $f
     * @return array{rows: list<array<string, mixed>>, totals: array<string, float|int>, statuses: list<string>, meta: array<string, int>}
     */
    public function statementPage(string $role, int $accountId, array $f = []): array
    {
        $all = collect($this->statement($role, $accountId, self::STATEMENT_MAX_ROWS));

        $statuses = $all->pluck('status')->filter()->unique()->sort()->values()->all();

        $direction = in_array($f['direction'] ?? null, ['credit', 'debit'], true) ? $f['direction'] : null;
        $status = is_string($f['status'] ?? null) && $f['status'] !== '' ? strtolower($f['status']) : null;
        $q = is_string($f['q'] ?? null) ? strtolower(trim($f['q'])) : '';
        $dateOk = fn ($v) => is_string($v) && preg_match('/^\d{4}-\d{2}-\d{2}$/', $v) === 1;
        $from = $dateOk($f['from'] ?? null) ? $f['from'] : null;
        $to = $dateOk($f['to'] ?? null) ? $f['to'] : null;
        if ($from && $to && $to < $from) {
            [$from, $to] = [$to, $from];
        }

        $rows = $all->filter(function (array $r) use ($direction, $status, $q, $from, $to) {
            if ($direction && ($r['direction'] ?? null) !== $direction) {
                return false;
            }
            if ($status && strtolower((string) ($r['status'] ?? '')) !== $status) {
                return false;
            }
            if ($from || $to) {
                if (empty($r['occurred_at'])) {
                    return false;
                }
                try {
                    $day = Carbon::parse($r['occurred_at'])->toDateString();
                } catch (\Throwable) {
                    return false;
                }
                if (($from && $day < $from) || ($to && $day > $to)) {
                    return false;
                }
            }
            if ($q !== '') {
                $hay = strtolower(implode(' ', [
                    $r['label'] ?? '', $r['reference'] ?? '', $r['status'] ?? '', $r['kind'] ?? '',
                ]));
                if (! str_contains($hay, $q)) {
                    return false;
                }
            }

            return true;
        })->values();

        $totals = [
            'count' => $rows->count(),
            'credit_usd' => round((float) $rows->where('direction', 'credit')->sum('amount_usd'), 4),
            // Cancelled / rejected withdrawals never left the wallet: keep them listed, not summed.
            'debit_usd' => round((float) $rows
                ->where('direction', 'debit')
                ->whereNotIn('status', ['cancelled', 'rejected'])
                ->sum('amount_usd'), 4),
        ];

        $total = $rows->count();
        if (! empty($f['all'])) {
            $slice = $rows->take(self::STATEMENT_MAX_ROWS)->values();
            $meta = ['current_page' => 1, 'last_page' => 1, 'per_page' => max(1, $slice->count()), 'total' => $total];
        } else {
            $perPage = max(1, min(100, (int) ($f['per_page'] ?? 10)));
            $lastPage = max(1, (int) ceil($total / $perPage));
            $page = max(1, min($lastPage, (int) ($f['page'] ?? 1)));
            $slice = $rows->slice(($page - 1) * $perPage, $perPage)->values();
            $meta = ['current_page' => $page, 'last_page' => $lastPage, 'per_page' => $perPage, 'total' => $total];
        }

        return [
            'rows' => $slice->all(),
            'totals' => $totals,
            'statuses' => $statuses,
            'meta' => $meta,
        ];
    }

    /**
     * @return list<array<string, mixed>>
     */
    public function serializeList($queryLimit = 30, ?string $status = null): array
    {
        $q = WithdrawalRequest::query()->with(['user:id,name,email'])->latest('id')->limit($queryLimit);
        if ($status) {
            $q->where('status', $status);
        }

        return $q->get()->map(fn (WithdrawalRequest $w) => $this->serialize($w))->all();
    }

    /**
     * @return array<string, mixed>
     */
    public function serialize(WithdrawalRequest $w): array
    {
        return [
            'id' => $w->id,
            'role' => $w->role,
            'account_id' => $w->account_id,
            'amount_usd' => round((float) $w->amount_usd, 4),
            'currency' => $w->currency,
            'status' => $w->status,
            'payout_method' => $w->payout_method,
            'payout_details' => $w->payout_details,
            'user_note' => $w->user_note,
            'admin_note' => $w->admin_note,
            'external_reference' => $w->external_reference,
            'evidence' => $this->evidence->meta($w),
            'user' => $w->relationLoaded('user') ? [
                'id' => $w->user?->id,
                'name' => $w->user?->name,
                'email' => $w->user?->email,
            ] : null,
            'created_at' => optional($w->created_at)?->toIso8601String(),
            'reviewed_at' => optional($w->reviewed_at)?->toIso8601String(),
            'paid_at' => optional($w->paid_at)?->toIso8601String(),
        ];
    }

    /**
     * @param  array<string, mixed>  $details
     */
    private function assertPayoutDetails(string $method, array $details): void
    {
        $missing = match ($method) {
            'upi' => blank($details['holder_name'] ?? null) || blank($details['upi_id'] ?? null)
                ? 'Add holder name and UPI ID.'
                : null,
            'paypal' => blank($details['paypal_email'] ?? null)
                ? 'Add PayPal email.'
                : null,
            'bank_transfer' => blank($details['holder_name'] ?? null)
                || blank($details['bank_name'] ?? null)
                || blank($details['account_number'] ?? null)
                || blank($details['ifsc'] ?? null)
                ? 'Add holder, bank name, account number, and IFSC.'
                : null,
            default => 'Invalid payout method.',
        };

        if ($missing) {
            throw new InvalidArgumentException($missing);
        }

        if ($method === 'upi' && preg_match('/^[a-z0-9._-]{2,64}@[a-z][a-z0-9]{1,30}$/i', (string) $details['upi_id']) !== 1) {
            throw new InvalidArgumentException('Enter a valid UPI ID, for example name@okhdfcbank.');
        }
        if ($method === 'paypal' && filter_var($details['paypal_email'], FILTER_VALIDATE_EMAIL) === false) {
            throw new InvalidArgumentException('Enter a valid PayPal email address.');
        }
        if ($method === 'bank_transfer') {
            if (preg_match('/^[0-9]{6,20}$/', (string) $details['account_number']) !== 1) {
                throw new InvalidArgumentException('Account number should be 6 to 20 digits.');
            }
            if (preg_match('/^[A-Z]{4}0[A-Z0-9]{6}$/', (string) $details['ifsc']) !== 1) {
                throw new InvalidArgumentException('IFSC should be 11 characters, for example SBIN0001234.');
            }
        }
    }

    /**
     * Mark `$amount` of an account's payable earnings as paid.
     * A row bigger than what is left is split: the paid part is marked paid and
     * the rest stays payable, so the wallet balance never drifts from what was paid out.
     */
    private function markCreatorPayableAsPaid(int $creatorId, float $amount): void
    {
        $left = round($amount, 4);
        $rows = EarningLedger::query()
            ->where('creator_id', $creatorId)
            ->where('state', 'payable')
            ->orderBy('id')
            ->lockForUpdate()
            ->get();

        foreach ($rows as $row) {
            if ($left <= 0.00005) {
                break;
            }
            $net = (float) $row->net_usd;
            if ($net <= $left + 0.0001) {
                $row->update(['state' => 'paid', 'paid_at' => now()]);
                $left = round($left - $net, 4);

                continue;
            }

            $this->splitLedgerRow($row, $left, ['state' => 'payable', 'paid_at' => null]);
            $left = 0.0;
        }

        if ($left > 0.0001) {
            throw new InvalidArgumentException('Not enough payable balance to mark this withdrawal as paid.');
        }
    }

    private function markPublisherPayableAsPaid(int $publisherId, float $amount): void
    {
        $left = round($amount, 4);
        $rows = PublisherLedgerEntry::query()
            ->where('publisher_id', $publisherId)
            ->whereIn('entry_type', ['credit', 'adjustment'])
            ->where('state', 'payable')
            ->orderBy('id')
            ->lockForUpdate()
            ->get();

        foreach ($rows as $row) {
            if ($left <= 0.00005) {
                break;
            }
            $net = (float) $row->net_usd;
            if ($net <= $left + 0.0001) {
                $row->update(['state' => 'paid', 'paid_at' => now()]);
                $left = round($left - $net, 4);

                continue;
            }

            // idempotency_key is unique per publisher: the leftover part gets none.
            $this->splitLedgerRow($row, $left, ['state' => 'payable', 'paid_at' => null, 'idempotency_key' => null]);
            $left = 0.0;
        }

        if ($left > 0.0001) {
            throw new InvalidArgumentException('Not enough payable balance to mark this withdrawal as paid.');
        }
    }

    /**
     * Pay `$paidNet` of this ledger row and keep the remainder as a new row.
     *
     * @param  \Illuminate\Database\Eloquent\Model  $row
     * @param  array<string, mixed>  $remainderOverrides
     */
    private function splitLedgerRow($row, float $paidNet, array $remainderOverrides): void
    {
        $net = (float) $row->net_usd;
        $gross = (float) $row->gross_usd;
        $fee = (float) $row->platform_fee_usd;

        $ratio = $net > 0 ? $paidNet / $net : 1.0;
        $paidGross = round($gross * $ratio, 4);
        $paidFee = round($fee * $ratio, 4);

        $remainder = $row->replicate();
        $remainder->forceFill(array_merge([
            'gross_usd' => round($gross - $paidGross, 4),
            'platform_fee_usd' => round($fee - $paidFee, 4),
            'net_usd' => round($net - $paidNet, 4),
            'created_at' => $row->created_at,
        ], $remainderOverrides));
        $remainder->save();

        $row->update([
            'gross_usd' => $paidGross,
            'platform_fee_usd' => $paidFee,
            'net_usd' => round($paidNet, 4),
            'state' => 'paid',
            'paid_at' => now(),
        ]);
    }

    /**
     * A failed notification (mail server down, slow SMTP, etc.) must never turn an
     * already-saved withdrawal action into a "Server Error" for the admin or user.
     *
     * @param  array<string, mixed>  $meta
     */
    private function safeNotify(User $user, string $type, string $title, string $body, array $meta = []): void
    {
        try {
            $this->notifications->notify($user, $type, $title, $body, $meta);
        } catch (\Throwable $e) {
            // report() rethrows when the logger itself is broken (e.g. storage/logs not
            // writable), which would turn a harmless notification failure into a 500.
            try {
                report($e);
            } catch (\Throwable) {
            }
        }
    }

    /** Lock the wallet owner's row so balance checks for one account run one at a time. */
    private function lockAccount(string $role, int $accountId): void
    {
        match ($role) {
            'creator' => Creator::query()->whereKey($accountId)->lockForUpdate()->first(),
            'publisher' => Publisher::query()->whereKey($accountId)->lockForUpdate()->first(),
            'network_member' => NetworkMember::query()->whereKey($accountId)->lockForUpdate()->first(),
            default => null,
        };
    }

    /**
     * Trim and tidy what the person typed (spaces in UPI/account numbers, lower-case IFSC...).
     *
     * @param  array<string, mixed>  $d
     * @return array<string, mixed>
     */
    private function normalizeDetails(string $method, array $d): array
    {
        $clean = fn ($v) => is_string($v) ? trim($v) : $v;
        $d = array_map($clean, $d);

        if (isset($d['upi_id']) && is_string($d['upi_id'])) {
            $d['upi_id'] = strtolower(preg_replace('/\s+/', '', $d['upi_id']));
        }
        if (isset($d['account_number']) && is_string($d['account_number'])) {
            $d['account_number'] = preg_replace('/[\s-]+/', '', $d['account_number']);
        }
        if (isset($d['ifsc']) && is_string($d['ifsc'])) {
            $d['ifsc'] = strtoupper(preg_replace('/\s+/', '', $d['ifsc']));
        }
        if (isset($d['paypal_email']) && is_string($d['paypal_email'])) {
            $d['paypal_email'] = strtolower($d['paypal_email']);
        }

        return $d;
    }
}
