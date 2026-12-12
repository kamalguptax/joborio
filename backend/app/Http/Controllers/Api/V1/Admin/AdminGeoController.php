<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Controller;
use App\Models\AttributionEvent;
use App\Models\Employer;
use App\Models\Publisher;
use App\Models\WebsiteTrackingEvent;
use App\Services\Geo\IpGeoService;
use App\Support\ApiResponse;
use App\Support\CountryCentroids;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Collection;

class AdminGeoController extends Controller
{
    use ApiResponse;

    public function __construct(private IpGeoService $ipGeo) {}

    public function trafficMap(Request $request): JsonResponse
    {
        $days = min(90, max(1, (int) $request->input('days', 30)));
        $since = now()->subDays($days);

        $this->backfillMissingGeo($since);

        $precise = AttributionEvent::query()
            ->where('created_at', '>=', $since)
            ->where('event_type', 'click')
            ->whereNotNull('latitude')
            ->whereNotNull('longitude')
            ->selectRaw('latitude, longitude, geo_country, count(*) as event_count')
            ->groupBy('latitude', 'longitude', 'geo_country')
            ->orderByDesc('event_count')
            ->limit(200)
            ->get()
            ->map(fn ($row) => [
                'lat' => (float) $row->latitude,
                'lng' => (float) $row->longitude,
                'count' => (int) $row->event_count,
                'source' => 'gps',
                'kind' => 'click',
                'country_code' => $row->geo_country,
                'label' => $row->geo_country
                    ? CountryCentroids::name($row->geo_country).' click'
                    : 'Click',
            ]);

        $clickByCountry = $this->countryMarkers(
            AttributionEvent::query()
                ->where('created_at', '>=', $since)
                ->where('event_type', 'click')
                ->whereNotNull('geo_country')
                ->selectRaw('geo_country, count(*) as event_count')
                ->groupBy('geo_country')
                ->orderByDesc('event_count')
                ->get(),
            'click',
            'Clicks',
        );

        $webGps = WebsiteTrackingEvent::query()
            ->where('created_at', '>=', $since)
            ->whereNotNull('latitude')
            ->whereNotNull('longitude')
            ->where('event_type', '!=', 'pageview_dedup')
            ->selectRaw('latitude, longitude, geo_country, count(*) as event_count')
            ->groupBy('latitude', 'longitude', 'geo_country')
            ->orderByDesc('event_count')
            ->limit(120)
            ->get()
            ->map(fn ($row) => [
                'lat' => (float) $row->latitude,
                'lng' => (float) $row->longitude,
                'count' => (int) $row->event_count,
                'source' => 'website_gps',
                'kind' => 'website',
                'country_code' => $row->geo_country,
                'label' => 'Website visitor',
            ]);

        $webByCountry = $this->countryMarkers(
            WebsiteTrackingEvent::query()
                ->where('created_at', '>=', $since)
                ->where('event_type', '!=', 'pageview_dedup')
                ->whereNotNull('geo_country')
                ->selectRaw('geo_country, count(*) as event_count')
                ->groupBy('geo_country')
                ->orderByDesc('event_count')
                ->get(),
            'website',
            'Website traffic',
        );

        $publisherByCountry = $this->accountCountryMarkers(
            Publisher::query()
                ->whereNotNull('country_code')
                ->selectRaw('country_code as geo_country, count(*) as event_count')
                ->groupBy('country_code')
                ->get(),
            'publisher',
            'Publishers',
        );

        $brandByCountry = $this->accountCountryMarkers(
            Employer::query()
                ->whereNotNull('country_code')
                ->selectRaw('country_code as geo_country, count(*) as event_count')
                ->groupBy('country_code')
                ->get(),
            'brand',
            'Brands',
        );

        $byCountry = $this->mergeCountrySummary([
            'clicks' => $clickByCountry,
            'website' => $webByCountry,
            'publishers' => $publisherByCountry,
            'brands' => $brandByCountry,
        ]);

        $clickMarkers = $precise
            ->merge($clickByCountry)
            ->values();

        $websiteMarkers = $webGps
            ->merge($webByCountry)
            ->values();

        $userMarkers = $publisherByCountry
            ->merge($brandByCountry)
            ->values();

        return $this->success([
            'days' => $days,
            'totals' => [
                'clicks' => (int) AttributionEvent::query()
                    ->where('created_at', '>=', $since)
                    ->where('event_type', 'click')
                    ->count(),
                'website_events' => (int) WebsiteTrackingEvent::query()
                    ->where('created_at', '>=', $since)
                    ->where('event_type', '!=', 'pageview_dedup')
                    ->count(),
                'publishers' => (int) Publisher::query()->count(),
                'brands' => (int) Employer::query()->count(),
                'mapped_countries' => $byCountry->count(),
            ],
            'by_country' => $byCountry,
            'click_markers' => $clickMarkers,
            'website_markers' => $websiteMarkers,
            'user_markers' => $userMarkers,
        ]);
    }

    /**
     * Resolve geo for recent events that only have an IP.
     */
    private function backfillMissingGeo(\Illuminate\Support\Carbon $since): void
    {
        $clickIps = AttributionEvent::query()
            ->where('created_at', '>=', $since)
            ->where('event_type', 'click')
            ->whereNull('geo_country')
            ->whereNotNull('ip_address')
            ->where('ip_address', '!=', '')
            ->distinct()
            ->limit(40)
            ->pluck('ip_address');

        $webIps = WebsiteTrackingEvent::query()
            ->where('created_at', '>=', $since)
            ->whereNull('geo_country')
            ->whereNotNull('ip_address')
            ->where('ip_address', '!=', '')
            ->distinct()
            ->limit(40)
            ->pluck('ip_address');

        $ips = $clickIps->merge($webIps)->unique()->take(50);

        foreach ($ips as $ip) {
            $located = $this->ipGeo->resolve((string) $ip);
            if (! $located) {
                continue;
            }

            AttributionEvent::query()
                ->where('created_at', '>=', $since)
                ->where('event_type', 'click')
                ->where('ip_address', $ip)
                ->whereNull('geo_country')
                ->limit(500)
                ->update([
                    'geo_country' => $located['country'],
                    'latitude' => $located['lat'],
                    'longitude' => $located['lng'],
                    'geo_city' => $located['city'],
                ]);

            WebsiteTrackingEvent::query()
                ->where('created_at', '>=', $since)
                ->where('ip_address', $ip)
                ->whereNull('geo_country')
                ->limit(500)
                ->update([
                    'geo_country' => $located['country'],
                    'latitude' => $located['lat'],
                    'longitude' => $located['lng'],
                ]);
        }
    }

    /**
     * @param  Collection<int, object>  $rows
     * @return Collection<int, array<string, mixed>>
     */
    private function countryMarkers(Collection $rows, string $kind, string $labelPrefix): Collection
    {
        return $rows
            ->map(function ($row) use ($kind, $labelPrefix) {
                $code = strtoupper((string) $row->geo_country);
                $centroid = CountryCentroids::forCountry($code);
                if (! $centroid) {
                    return null;
                }

                return [
                    'lat' => $centroid['lat'],
                    'lng' => $centroid['lng'],
                    'count' => (int) $row->event_count,
                    'source' => 'country',
                    'kind' => $kind,
                    'country_code' => $code,
                    'label' => $labelPrefix.' · '.CountryCentroids::name($code),
                ];
            })
            ->filter()
            ->values();
    }

    /**
     * @param  Collection<int, object>  $rows
     * @return Collection<int, array<string, mixed>>
     */
    private function accountCountryMarkers(Collection $rows, string $kind, string $labelPrefix): Collection
    {
        return $this->countryMarkers($rows, $kind, $labelPrefix);
    }

    /**
     * @param  array<string, Collection<int, array<string, mixed>>>  $groups
     * @return Collection<int, array<string, mixed>>
     */
    private function mergeCountrySummary(array $groups): Collection
    {
        /** @var array<string, array<string, mixed>> $map */
        $map = [];

        foreach ($groups as $key => $rows) {
            foreach ($rows as $row) {
                $code = (string) ($row['country_code'] ?? '');
                if ($code === '') {
                    continue;
                }
                if (! isset($map[$code])) {
                    $map[$code] = [
                        'country_code' => $code,
                        'country_name' => CountryCentroids::name($code),
                        'lat' => $row['lat'],
                        'lng' => $row['lng'],
                        'clicks' => 0,
                        'website' => 0,
                        'publishers' => 0,
                        'brands' => 0,
                        'total' => 0,
                    ];
                }
                $count = (int) ($row['count'] ?? 0);
                $map[$code][$key] = ($map[$code][$key] ?? 0) + $count;
                $map[$code]['total'] += $count;
            }
        }

        return collect(array_values($map))
            ->sortByDesc('total')
            ->values();
    }
}
