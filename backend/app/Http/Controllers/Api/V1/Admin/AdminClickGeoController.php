<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Controller;
use App\Models\PublisherUser;
use App\Models\User;
use App\Support\ApiResponse;
use App\Support\CountryCentroids;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Admin: where do clicks come from?
 *
 *  - byCountry : one row per country (creator clicks + publisher clicks).
 *  - byUser    : one row per creator / publisher with their per-country split.
 *
 * Creator clicks carry a real geo_country (attribution_events). Publisher clicks
 * (member_activity_events) have no geo column, so the country is read from the
 * event meta (country / geo_country / country_code) when the publisher's
 * integration sends it, and otherwise falls back to the publisher's own account
 * country. Rows with no country at all are grouped under "UNKNOWN".
 */
class AdminClickGeoController extends Controller
{
    use ApiResponse;

    private const UNKNOWN = 'UNKNOWN';

    /**
     * Which countries one creator's / publisher's clicks come from.
     * ?days=7|30|90|365 (0 = all time).
     */
    public function forUser(Request $request, User $user): JsonResponse
    {
        $days = (int) $request->input('days', 30);
        $days = $days <= 0 ? 0 : min($days, 3650);
        $since = $days > 0 ? now()->subDays($days) : Carbon::create(2000, 1, 1);

        $kind = 'none';
        $rows = collect();
        $note = null;

        if ($creator = $user->creator) {
            $kind = 'creator';
            $rows = DB::table('attribution_events')
                ->where('creator_id', $creator->id)
                ->where('event_type', 'click')
                ->where('created_at', '>=', $since)
                ->selectRaw(
                    "COALESCE(NULLIF(UPPER(TRIM(geo_country)), ''), 'UNKNOWN') as cc,"
                    .' COUNT(*) as clicks,'
                    .' SUM(CASE WHEN is_counted = 1 THEN 1 ELSE 0 END) as counted'
                )
                ->groupBy('cc')
                ->get();
        } elseif ($publisher = $user->publishers()->first()) {
            $kind = 'publisher';
            $cx = $this->publisherCountrySql();
            $rows = $this->publisherEvents($since)
                ->where('e.publisher_id', $publisher->id)
                ->selectRaw("COALESCE($cx, 'UNKNOWN') as cc, COUNT(*) as clicks, COUNT(*) as counted")
                ->groupBy('cc')
                ->get();
            $note = 'Publisher clicks use the country sent with the click, otherwise the publisher\'s own account country.';
        }

        $total = (int) $rows->sum('clicks');
        $countries = $rows
            ->map(fn ($r) => [
                'country_code' => (string) $r->cc,
                'country_name' => CountryCentroids::name($r->cc === self::UNKNOWN ? null : (string) $r->cc),
                'clicks' => (int) $r->clicks,
                'counted' => (int) $r->counted,
                'percent' => $total > 0 ? round(((int) $r->clicks / $total) * 100, 1) : 0.0,
            ])
            ->sortByDesc('clicks')
            ->values()
            ->all();

        return $this->success([
            'kind' => $kind,
            'days' => $days,
            'total_clicks' => $total,
            'countries_count' => count(array_filter($countries, fn ($r) => $r['country_code'] !== self::UNKNOWN)),
            'countries' => $countries,
            'note' => $note,
        ]);
    }

    public function byCountry(Request $request): JsonResponse
    {
        [$days, $since] = $this->window($request);

        $creatorRows = DB::table('attribution_events')
            ->where('event_type', 'click')
            ->where('created_at', '>=', $since)
            ->selectRaw(
                "COALESCE(geo_country, 'UNKNOWN') as cc,"
                .' COUNT(*) as clicks,'
                .' SUM(CASE WHEN is_counted = 1 THEN 1 ELSE 0 END) as counted,'
                .' COUNT(DISTINCT creator_id) as users'
            )
            ->groupBy('cc')
            ->get();

        $cx = $this->publisherCountrySql();
        $publisherRows = $this->publisherEvents($since)
            ->selectRaw(
                "COALESCE($cx, 'UNKNOWN') as cc,"
                .' COUNT(*) as clicks,'
                .' COUNT(DISTINCT e.publisher_id) as users'
            )
            ->groupBy('cc')
            ->get();

        /** @var array<string, array<string, mixed>> $map */
        $map = [];
        $row = function (string $cc) use (&$map): void {
            $map[$cc] ??= [
                'country_code' => $cc,
                'country_name' => CountryCentroids::name($cc === self::UNKNOWN ? null : $cc),
                'creator_clicks' => 0,
                'creator_counted' => 0,
                'creators' => 0,
                'publisher_clicks' => 0,
                'publishers' => 0,
                'total' => 0,
            ];
        };

        foreach ($creatorRows as $r) {
            $cc = (string) $r->cc;
            $row($cc);
            $map[$cc]['creator_clicks'] = (int) $r->clicks;
            $map[$cc]['creator_counted'] = (int) $r->counted;
            $map[$cc]['creators'] = (int) $r->users;
            $map[$cc]['total'] += (int) $r->clicks;
        }
        foreach ($publisherRows as $r) {
            $cc = (string) $r->cc;
            $row($cc);
            $map[$cc]['publisher_clicks'] = (int) $r->clicks;
            $map[$cc]['publishers'] = (int) $r->users;
            $map[$cc]['total'] += (int) $r->clicks;
        }

        $countries = collect(array_values($map))->sortByDesc('total')->values();

        return $this->success([
            'days' => $days,
            'totals' => [
                'clicks' => (int) $countries->sum('total'),
                'creator_clicks' => (int) $countries->sum('creator_clicks'),
                'publisher_clicks' => (int) $countries->sum('publisher_clicks'),
                'countries' => $countries->where('country_code', '!=', self::UNKNOWN)->count(),
            ],
            'countries' => $countries,
            'notes' => [
                'publisher_geo' => 'Publisher clicks use the country sent in the click event when available, otherwise the publisher account country.',
            ],
        ]);
    }

    public function byUser(Request $request): JsonResponse
    {
        $role = $request->string('role')->toString() === 'publisher' ? 'publisher' : 'creator';
        [$days, $since] = $this->window($request);

        $country = strtoupper(trim($request->string('country')->toString()));
        if ($country !== self::UNKNOWN && ! preg_match('/^[A-Z]{2}$/', $country)) {
            $country = '';
        }

        $search = trim($request->string('search')->toString());
        $perPage = min(100, max(10, (int) $request->input('per_page', 25)));

        return $role === 'publisher'
            ? $this->publisherUsers($since, $days, $country, $search, $perPage)
            : $this->creatorUsers($since, $days, $country, $search, $perPage);
    }

    private function creatorUsers(Carbon $since, int $days, string $country, string $search, int $perPage): JsonResponse
    {
        $base = function () use ($since, $country, $search) {
            return DB::table('attribution_events as e')
                ->join('creators as c', 'c.id', '=', 'e.creator_id')
                ->join('users as u', 'u.id', '=', 'c.user_id')
                ->where('e.event_type', 'click')
                ->where('e.created_at', '>=', $since)
                ->when($country === self::UNKNOWN, fn ($q) => $q->whereNull('e.geo_country'))
                ->when(
                    $country !== '' && $country !== self::UNKNOWN,
                    fn ($q) => $q->where('e.geo_country', $country)
                )
                ->when($search !== '', function ($q) use ($search) {
                    $like = '%'.$search.'%';
                    $q->where(function ($w) use ($like) {
                        $w->where('u.name', 'like', $like)
                            ->orWhere('u.email', 'like', $like)
                            ->orWhere('c.handle', 'like', $like);
                    });
                });
        };

        $accountCol = Schema::hasColumn('creators', 'location_country_code')
            ? 'c.location_country_code'
            : 'NULL';

        $groupCols = ['c.id', 'u.id', 'u.name', 'u.email', 'c.handle'];
        if ($accountCol !== 'NULL') {
            $groupCols[] = $accountCol;
        }

        $page = $base()
            ->selectRaw(
                'c.id as creator_id, u.id as user_id, u.name, u.email, c.handle,'
                ." $accountCol as account_country,"
                .' COUNT(*) as clicks,'
                .' SUM(CASE WHEN e.is_counted = 1 THEN 1 ELSE 0 END) as counted'
            )
            ->groupBy($groupCols)
            ->orderByDesc('clicks')
            ->orderBy('c.id')
            ->paginate($perPage);

        $ids = collect($page->items())->pluck('creator_id')->all();
        $split = $ids === []
            ? collect()
            : $base()
                ->whereIn('c.id', $ids)
                ->selectRaw("c.id as creator_id, COALESCE(e.geo_country, 'UNKNOWN') as cc, COUNT(*) as clicks")
                ->groupBy('c.id', 'cc')
                ->get()
                ->groupBy('creator_id');

        $rows = collect($page->items())->map(fn ($r) => [
            'id' => (int) $r->creator_id,
            'user_id' => (int) $r->user_id,
            'name' => $r->name,
            'email' => $r->email,
            'handle' => $r->handle,
            'account_country' => $r->account_country ? strtoupper((string) $r->account_country) : null,
            'clicks' => (int) $r->clicks,
            'counted' => (int) $r->counted,
            'countries' => $this->presentSplit($split->get($r->creator_id)),
        ])->values();

        return $this->userResponse($rows, $page, 'creator', $days, $country);
    }

    private function publisherUsers(Carbon $since, int $days, string $country, string $search, int $perPage): JsonResponse
    {
        $cx = $this->publisherCountrySql();

        $base = function () use ($since, $country, $search, $cx) {
            return $this->publisherEvents($since)
                ->when($country === self::UNKNOWN, fn ($q) => $q->whereRaw("$cx IS NULL"))
                ->when(
                    $country !== '' && $country !== self::UNKNOWN,
                    fn ($q) => $q->whereRaw("$cx = ?", [$country])
                )
                ->when($search !== '', function ($q) use ($search) {
                    $like = '%'.$search.'%';
                    $q->where(function ($w) use ($like) {
                        $w->where('p.display_name', 'like', $like)
                            ->orWhere('p.username', 'like', $like)
                            ->orWhere('p.code', 'like', $like);
                    });
                });
        };

        $page = $base()
            ->selectRaw(
                'p.id as publisher_id, p.display_name, p.username, p.code,'
                .' p.country_code as account_country,'
                .' COUNT(*) as clicks,'
                ." SUM(CASE WHEN e.activity_type = 'click_valid' THEN 1 ELSE 0 END) as counted"
            )
            ->groupBy('p.id', 'p.display_name', 'p.username', 'p.code', 'p.country_code')
            ->orderByDesc('clicks')
            ->orderBy('p.id')
            ->paginate($perPage);

        $ids = collect($page->items())->pluck('publisher_id')->all();

        $split = $ids === []
            ? collect()
            : $base()
                ->whereIn('p.id', $ids)
                ->selectRaw("p.id as publisher_id, COALESCE($cx, 'UNKNOWN') as cc, COUNT(*) as clicks")
                ->groupBy('p.id', 'cc')
                ->get()
                ->groupBy('publisher_id');

        $owners = $ids === []
            ? collect()
            : PublisherUser::query()
                ->whereIn('publisher_id', $ids)
                ->where('role', 'owner')
                ->with('user:id,name,email')
                ->get()
                ->keyBy('publisher_id');

        $rows = collect($page->items())->map(function ($r) use ($split, $owners) {
            $owner = $owners->get($r->publisher_id)?->user;

            return [
                'id' => (int) $r->publisher_id,
                'user_id' => $owner?->id,
                'name' => $r->display_name ?: $r->username,
                'email' => $owner?->email,
                'handle' => $r->username ?: $r->code,
                'account_country' => $r->account_country ? strtoupper((string) $r->account_country) : null,
                'clicks' => (int) $r->clicks,
                'counted' => (int) $r->counted,
                'countries' => $this->presentSplit($split->get($r->publisher_id)),
            ];
        })->values();

        return $this->userResponse($rows, $page, 'publisher', $days, $country);
    }

    private function userResponse($rows, $page, string $role, int $days, string $country): JsonResponse
    {
        return $this->success($rows, 200, [
            'role' => $role,
            'days' => $days,
            'country' => $country,
            'page' => $page->currentPage(),
            'per_page' => $page->perPage(),
            'total' => $page->total(),
            'last_page' => $page->lastPage(),
        ]);
    }

    /**
     * @param  \Illuminate\Support\Collection<int, object>|null  $rows
     * @return list<array{country_code: string, country_name: string, clicks: int}>
     */
    private function presentSplit($rows): array
    {
        if (! $rows) {
            return [];
        }

        return $rows
            ->sortByDesc('clicks')
            ->map(fn ($r) => [
                'country_code' => (string) $r->cc,
                'country_name' => CountryCentroids::name($r->cc === self::UNKNOWN ? null : (string) $r->cc),
                'clicks' => (int) $r->clicks,
            ])
            ->values()
            ->all();
    }

    /** Counted publisher click events inside the window, joined to the publisher. */
    private function publisherEvents(Carbon $since)
    {
        return DB::table('member_activity_events as e')
            ->join('publishers as p', 'p.id', '=', 'e.publisher_id')
            ->whereIn('e.activity_type', ['click', 'click_valid'])
            ->where('e.status', 'counted')
            ->whereRaw('COALESCE(e.occurred_at, e.created_at) >= ?', [$since]);
    }

    /** SQL: 2-letter country for a publisher click (event meta first, then account country). */
    private function publisherCountrySql(): string
    {
        $pick = fn (string $path) => "NULLIF(JSON_UNQUOTE(JSON_EXTRACT(e.meta, '$.".$path."')), 'null')";

        return 'UPPER(NULLIF(TRIM(COALESCE('
            .$pick('country').', '
            .$pick('geo_country').', '
            .$pick('country_code').', '
            ."p.country_code)), ''))";
    }

    /** @return array{0: int, 1: Carbon} */
    private function window(Request $request): array
    {
        $days = min(365, max(1, (int) $request->input('days', 30)));

        return [$days, now()->subDays($days)];
    }
}
