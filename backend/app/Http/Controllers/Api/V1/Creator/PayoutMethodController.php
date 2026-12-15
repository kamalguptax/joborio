<?php

namespace App\Http\Controllers\Api\V1\Creator;

use App\Http\Controllers\Controller;
use App\Models\Creator;
use App\Services\Payments\WithdrawalService;
use App\Services\Platform\PlatformSettingsService;
use App\Support\ApiResponse;
use App\Support\MoneyCurrencies;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Schema;
use Illuminate\Validation\Rule;
use InvalidArgumentException;

class PayoutMethodController extends Controller
{
    use ApiResponse;

    public function show(Request $request): JsonResponse
    {
        $creator = $request->user()->creator;
        if (! $creator) {
            return $this->error('NOT_A_CREATOR', 'Creator profile not found.', 404);
        }

        return $this->success($this->payload($creator));
    }

    public function update(Request $request): JsonResponse
    {
        $creator = $request->user()->creator;
        if (! $creator) {
            return $this->error('NOT_A_CREATOR', 'Creator profile not found.', 404);
        }

        // The profile form sends `payout_*` keys, the wallet page sends short keys
        // (holder_name, upi_id, ...). Accept both so either screen saves correctly.
        $aliases = [
            'holder_name' => 'payout_holder_name',
            'upi_id' => 'payout_upi_id',
            'paypal_email' => 'payout_paypal_email',
            'bank_name' => 'payout_bank_name',
            'account_number' => 'payout_account_number',
            'ifsc' => 'payout_ifsc',
        ];
        $merge = [];
        foreach ($aliases as $short => $long) {
            if (! $request->filled($long) && $request->filled($short)) {
                $merge[$long] = $request->input($short);
            }
        }
        if ($merge) {
            $request->merge($merge);
        }

        $data = $request->validate([
            'payout_method' => ['required', Rule::in(['upi', 'bank_transfer', 'paypal', 'stripe_connect'])],
            'payout_holder_name' => ['nullable', 'string', 'max:120'],
            'payout_upi_id' => ['nullable', 'string', 'max:120'],
            'payout_paypal_email' => ['nullable', 'email', 'max:190'],
            'payout_bank_name' => ['nullable', 'string', 'max:120'],
            'payout_account_number' => ['nullable', 'string', 'max:34'],
            'payout_ifsc' => ['nullable', 'string', 'max:20'],
            'payout_currency' => ['nullable', 'string', Rule::in(array_keys(MoneyCurrencies::OPTIONS))],
        ]);

        $method = $data['payout_method'];
        $fields = ['payout_method' => $method];

        if ($method !== 'stripe_connect') {
            // Fall back to what is already saved when a field is not re-sent.
            $details = match ($method) {
                'upi' => [
                    'holder_name' => $data['payout_holder_name'] ?? null ?: $creator->payout_holder_name,
                    'upi_id' => $data['payout_upi_id'] ?? null ?: $creator->payout_upi_id,
                ],
                'paypal' => [
                    'paypal_email' => $data['payout_paypal_email'] ?? null ?: $creator->payout_paypal_email,
                ],
                default => [
                    'holder_name' => $data['payout_holder_name'] ?? null ?: $creator->payout_holder_name,
                    'bank_name' => $data['payout_bank_name'] ?? null ?: $creator->payout_bank_name,
                    'account_number' => $data['payout_account_number'] ?? null ?: $creator->payout_account_number,
                    'ifsc' => $data['payout_ifsc'] ?? null ?: $creator->payout_ifsc,
                ],
            };

            try {
                app(WithdrawalService::class)->saveDefaultAccount('creator', (int) $creator->id, $method, $details);
            } catch (InvalidArgumentException $e) {
                return $this->error('PAYOUT_ACCOUNT_INCOMPLETE', $e->getMessage(), 422);
            }
            $fields = [];
        }
        if (Schema::hasColumn('creators', 'payout_currency') && ! empty($data['payout_currency'])) {
            $fields['payout_currency'] = strtoupper($data['payout_currency']);
        }
        if ($fields) {
            $creator->update($fields);
        }

        return $this->success($this->payload($creator->fresh()));
    }

    /**
     * @return array<string, mixed>
     */
    private function payload(Creator $creator): array
    {
        $settings = app(PlatformSettingsService::class);
        $structure = $settings->payoutStructure();
        $chosen = Schema::hasColumn('creators', 'payout_currency')
            ? ($creator->payout_currency ?: $structure['currency'])
            : $structure['currency'];
        $money = MoneyCurrencies::meta($chosen);

        return [
            'payout_method' => $creator->payout_method,
            'payout_currency' => $money['code'],
            'currency_symbol' => $money['symbol'],
            'payout_holder_name' => $creator->payout_holder_name,
            'payout_upi_id' => $creator->payout_upi_id,
            'payout_paypal_email' => $creator->payout_paypal_email,
            'payout_bank_name' => $creator->payout_bank_name,
            'payout_account_number' => $creator->payout_account_number,
            'payout_ifsc' => $creator->payout_ifsc,
            'min_payout_usd' => $structure['min_payout_usd'],
            'platform_fee_percent' => $structure['platform_fee_percent'],
            'auto_payout_eligible' => app(\App\Services\Creators\TrustTierService::class)
                ->isAutoPayoutEligible($creator),
        ];
    }
}
