<?php

namespace App\Services\Fraud;

use App\Models\AttributionEvent;
use App\Models\Creator;
use App\Models\FraudReview;
use App\Models\MemberActivityEvent;
use App\Models\Publisher;
use App\Models\PublisherUser;
use App\Models\User;
use Illuminate\Support\Facades\Schema;

/**
 * Finds creators and publishers whose traffic looks like misuse and says why.
 *
 * Nothing is stored: scores are worked out from the last N days of existing data every time,
 * so the list is always current. Each rule adds points; a score of 60+ is "high".
 */
class AccountRiskService
{
    /** Click statuses that are clearly the creator's doing (not a platform rule). */
    private const BAD_CLICK_STATUSES = ['self_click', 'datacenter_ip', 'velocity_spike', 'ppr_velocity', 'dedup_abuse'];

    public const HIGH = 60;

    public const MEDIUM = 30;

    /**
     * @return array<int, array<string, mixed>>
     */
    public function scan(string $type = 'all', int $days = 30, bool $includeDisabled = false): array
    {
        $since = now()->subDays(max(1, $days));
        $rows = [];

        if ($type === 'all' || $type === 'creator') {
            $rows = array_merge($rows, $this->creators($since));
        }
        if ($type === 'all' || $type === 'publisher') {
            $rows = array_merge($rows, $this->publishers($since));
        }

        if (! $includeDisabled) {
            $rows = array_values(array_filter($rows, fn (array $r) => $r['is_active']));
        }

        usort($rows, fn (array $a, array $b) => $b['risk_score'] <=> $a['risk_score']);

        return $rows;
    }

    public static function levelFor(int $score): string
    {
        return $score >= self::HIGH ? 'high' : ($score >= self::MEDIUM ? 'medium' : 'low');
    }

    /** @return array<int, array<string, mixed>> */
    private function creators($since): array
    {
        $bad = self::BAD_CLICK_STATUSES;
        $in = implode(',', array_fill(0, count($bad), '?'));

        $agg = AttributionEvent::query()
            ->where('created_at', '>=', $since)
            ->whereNotNull('creator_id')
            ->selectRaw(
                'creator_id,'
                .' COUNT(*) as total,'
                ." SUM(CASE WHEN fraud_status IN ($in) THEN 1 ELSE 0 END) as bad,"
                ." SUM(CASE WHEN fraud_status = 'self_click' THEN 1 ELSE 0 END) as self_clicks,"
                ." SUM(CASE WHEN fraud_status = 'datacenter_ip' THEN 1 ELSE 0 END) as datacenter,"
                ." SUM(CASE WHEN fraud_status = 'velocity_spike' THEN 1 ELSE 0 END) as velocity,"
                ." SUM(CASE WHEN fraud_status = 'dedup_abuse' THEN 1 ELSE 0 END) as dedup_abuse,"
                ." SUM(CASE WHEN fraud_status = 'dedup' THEN 1 ELSE 0 END) as dedup,"
                .' COUNT(DISTINCT ip_address) as unique_ips,'
                .' MAX(created_at) as last_seen_at',
                $bad,
            )
            ->groupBy('creator_id')
            ->havingRaw("SUM(CASE WHEN fraud_status IN ($in) THEN 1 ELSE 0 END) > 0 OR SUM(CASE WHEN fraud_status = 'dedup' THEN 1 ELSE 0 END) >= 50", $bad)
            ->orderByDesc('bad')
            ->limit(300)
            ->get();

        if ($agg->isEmpty()) {
            return [];
        }

        $ids = $agg->pluck('creator_id')->map(fn ($v) => (int) $v)->all();
        $openReviews = FraudReview::query()
            ->whereIn('creator_id', $ids)
            ->where('status', 'open')
            ->selectRaw('creator_id, COUNT(*) as c')
            ->groupBy('creator_id')
            ->pluck('c', 'creator_id');

        $creators = Creator::query()->with('user')->whereIn('id', $ids)->get()->keyBy('id');
        $out = [];

        foreach ($agg as $row) {
            $creator = $creators->get((int) $row->creator_id);
            $user = $creator?->user;
            if (! $creator || ! $user || $this->isDeleted($user)) {
                continue;
            }

            $total = (int) $row->total;
            $badCount = (int) $row->bad;
            $selfClicks = (int) $row->self_clicks;
            $datacenter = (int) $row->datacenter;
            $velocity = (int) $row->velocity;
            $dedupAbuse = (int) $row->dedup_abuse;
            $dedup = (int) $row->dedup;
            $uniqueIps = (int) $row->unique_ips;
            $open = (int) ($openReviews[(int) $creator->id] ?? 0);
            $badPct = $total > 0 ? round($badCount / $total * 100, 1) : 0.0;
            $dedupPct = $total > 0 ? round($dedup / $total * 100, 1) : 0.0;

            $reasons = [];
            if ($badCount >= 10 && $badPct >= 50) {
                $reasons[] = $this->reason('spam_share', 'Zyada tar clicks fake', "{$badPct}% clicks flagged ({$badCount} / {$total})", 40);
            } elseif ($badCount >= 10 && $badPct >= 25) {
                $reasons[] = $this->reason('spam_share', 'Bahut clicks fake', "{$badPct}% clicks flagged ({$badCount} / {$total})", 25);
            } elseif ($badCount >= 5) {
                $reasons[] = $this->reason('spam_share', 'Kuch clicks fake', "{$badCount} flagged clicks", 10);
            }
            if ($selfClicks >= 1) {
                $reasons[] = $this->reason('self_click', 'Apne hi link par click', "{$selfClicks} self-click", $selfClicks >= 3 ? 30 : 15);
            }
            if ($datacenter >= 5) {
                $reasons[] = $this->reason('datacenter_ip', 'Datacenter / proxy IP se traffic', "{$datacenter} clicks", 20);
            }
            if ($velocity >= 1) {
                $reasons[] = $this->reason('velocity_spike', 'Achanak bahut zyada clicks', "{$velocity} spike", $velocity >= 5 ? 25 : 15);
            }
            if ($dedupAbuse >= 1 || ($dedup >= 50 && $dedupPct >= 60)) {
                $reasons[] = $this->reason('duplicate_clicks', 'Baar-baar same clicks', "{$dedup} duplicate clicks ({$dedupPct}%)", 15);
            }
            if ($total >= 100 && $uniqueIps / max(1, $total) < 0.05) {
                $reasons[] = $this->reason('few_ips', 'Bahut kam alag IP', "{$total} clicks sirf {$uniqueIps} IP se", 15);
            }
            if ($open >= 1) {
                $reasons[] = $this->reason('open_reviews', 'Fraud review pending', "{$open} open review", $open >= 3 ? 20 : 10);
            }

            $out[] = $this->row('creator', $user, [
                'entity_id' => (int) $creator->id,
                'label' => $creator->handle ? '@'.$creator->handle : $user->name,
            ], $reasons, [
                'events' => $total,
                'flagged' => $badCount,
                'flagged_pct' => $badPct,
                'unique_ips' => $uniqueIps,
                'last_seen_at' => $row->last_seen_at ? (string) $row->last_seen_at : null,
            ]);
        }

        return $out;
    }

    /** @return array<int, array<string, mixed>> */
    private function publishers($since): array
    {
        $agg = MemberActivityEvent::query()
            ->where('occurred_at', '>=', $since)
            ->selectRaw(
                'publisher_id,'
                ." SUM(CASE WHEN activity_type IN ('click','click_valid') THEN 1 ELSE 0 END) as clicks,"
                ." SUM(CASE WHEN activity_type IN ('lead','signup','application') AND status = 'counted' THEN 1 ELSE 0 END) as leads,"
                ." SUM(CASE WHEN activity_type = 'conversion' AND status = 'counted' THEN 1 ELSE 0 END) as conversions,"
                ." SUM(CASE WHEN status = 'rejected' OR activity_type = 'action_rejected' THEN 1 ELSE 0 END) as rejected,"
                ." SUM(CASE WHEN status = 'reversed' THEN 1 ELSE 0 END) as reversed,"
                .' MAX(occurred_at) as last_seen_at',
            )
            ->groupBy('publisher_id')
            ->limit(500)
            ->get();

        if ($agg->isEmpty()) {
            return [];
        }

        $ids = $agg->pluck('publisher_id')->map(fn ($v) => (int) $v)->all();
        $publishers = Publisher::query()->whereIn('id', $ids)->get()->keyBy('id');
        $owners = PublisherUser::query()
            ->whereIn('publisher_id', $ids)
            ->where('role', 'owner')
            ->where('is_active', true)
            ->with('user')
            ->orderByDesc('id')
            ->get()
            ->keyBy('publisher_id');

        $out = [];
        foreach ($agg as $row) {
            $publisher = $publishers->get((int) $row->publisher_id);
            $user = $owners->get((int) $row->publisher_id)?->user;
            if (! $publisher || ! $user || $this->isDeleted($user)) {
                continue;
            }

            $clicks = (int) $row->clicks;
            $leads = (int) $row->leads;
            $conversions = (int) $row->conversions;
            $rejected = (int) $row->rejected;
            $reversed = (int) $row->reversed;
            $results = $leads + $conversions + $rejected;
            $rejectPct = $results > 0 ? round($rejected / $results * 100, 1) : 0.0;
            $leadRate = $clicks > 0 ? round($leads / $clicks * 100, 1) : 0.0;
            $reversedBase = $leads + $conversions + $reversed;
            $reversedPct = $reversedBase > 0 ? round($reversed / $reversedBase * 100, 1) : 0.0;

            $reasons = [];
            if ($results >= 10 && $rejectPct >= 60) {
                $reasons[] = $this->reason('reject_rate', 'Zyada tar leads reject', "{$rejectPct}% reject ({$rejected} / {$results})", 40);
            } elseif ($results >= 10 && $rejectPct >= 35) {
                $reasons[] = $this->reason('reject_rate', 'Bahut leads reject', "{$rejectPct}% reject ({$rejected} / {$results})", 25);
            }
            if ($reversed >= 5 && $reversedPct >= 20) {
                $reasons[] = $this->reason('reversals', 'Leads / sales baad mein wapas (reverse)', "{$reversed} reversed ({$reversedPct}%)", 30);
            } elseif ($reversed >= 3) {
                $reasons[] = $this->reason('reversals', 'Kuch leads baad mein reverse', "{$reversed} reversed", 15);
            }
            if ($leads >= 10 && $clicks === 0) {
                $reasons[] = $this->reason('leads_no_clicks', 'Leads aa rahi hain par clicks track nahi hue', "{$leads} leads, 0 clicks", 30);
            } elseif ($clicks >= 20 && $leadRate >= 40) {
                $reasons[] = $this->reason('high_lead_rate', 'Lead rate shak wala (bahut zyada)', "{$leadRate}% clicks se lead ({$leads} / {$clicks})", 25);
            }
            if ($clicks >= 200 && $leads === 0 && $conversions === 0) {
                $reasons[] = $this->reason('no_results', 'Bahut clicks, ek bhi lead nahi', "{$clicks} clicks, 0 leads", 10);
            }

            $out[] = $this->row('publisher', $user, [
                'entity_id' => (int) $publisher->id,
                'label' => $publisher->display_name ?: ($publisher->username ?: $user->name),
                'code' => $publisher->code,
            ], $reasons, [
                'clicks' => $clicks,
                'leads' => $leads,
                'conversions' => $conversions,
                'rejected' => $rejected,
                'reject_pct' => $rejectPct,
                'reversed' => $reversed,
                'last_seen_at' => $row->last_seen_at ? (string) $row->last_seen_at : null,
            ]);
        }

        return $out;
    }

    /**
     * @param  array<int, array<string, mixed>>  $reasons
     * @return array<string, mixed>
     */
    private function row(string $kind, User $user, array $who, array $reasons, array $stats): array
    {
        $score = min(100, (int) array_sum(array_column($reasons, 'points')));
        usort($reasons, fn ($a, $b) => $b['points'] <=> $a['points']);

        return [
            'kind' => $kind,
            'user_id' => (int) $user->id,
            'entity_id' => $who['entity_id'],
            'label' => $who['label'],
            'code' => $who['code'] ?? null,
            'name' => $user->name,
            'email' => $user->email,
            'is_active' => (bool) $user->is_active,
            'risk_score' => $score,
            'level' => self::levelFor($score),
            'reasons' => $reasons,
            'stats' => $stats,
            'final_warning_sent_at' => Schema::hasColumn('users', 'final_warning_sent_at') && $user->final_warning_sent_at
                ? $user->final_warning_sent_at->toIso8601String()
                : null,
        ];
    }

    /** @return array{code: string, label: string, detail: string, points: int, user_text: string} */
    private function reason(string $code, string $label, string $detail, int $points): array
    {
        // user_text is plain English and is what the user reads in the warning / disable message.
        $text = match ($code) {
            'spam_share' => 'a large share of your clicks was flagged as fake or spam',
            'self_click' => 'clicks on your own tracking links',
            'datacenter_ip' => 'traffic coming from datacenter or proxy IP addresses',
            'velocity_spike' => 'sudden, unnatural bursts of clicks',
            'duplicate_clicks' => 'repeated duplicate clicks',
            'few_ips' => 'many clicks coming from very few IP addresses',
            'open_reviews' => 'traffic that is still under fraud review',
            'reject_rate' => 'a high share of your leads were rejected',
            'reversals' => 'leads or sales that were reversed later',
            'leads_no_clicks' => 'leads without matching tracked clicks',
            'high_lead_rate' => 'an unusually high lead rate',
            'no_results' => 'a large number of clicks that produced no leads',
            default => $label,
        };

        return [
            'code' => $code,
            'label' => $label,
            'detail' => $detail,
            'points' => $points,
            'user_text' => $text.' ('.$detail.')',
        ];
    }

    private function isDeleted(User $user): bool
    {
        return Schema::hasColumn('users', 'deleted_at') && $user->deleted_at !== null;
    }
}
