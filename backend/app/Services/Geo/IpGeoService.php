<?php

namespace App\Services\Geo;

use App\Support\CountryCentroids;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;

class IpGeoService
{
    /**
     * Resolve country + approximate coordinates for a public IP.
     *
     * @return array{country: string, lat: float, lng: float, city: ?string}|null
     */
    public function resolve(?string $ip): ?array
    {
        $ip = $this->normalizeIp($ip);
        if ($ip === null) {
            return null;
        }

        $cacheKey = 'upclift:ipgeo:v1:'.$ip;
        $cached = Cache::get($cacheKey);
        if (is_array($cached)) {
            return $cached['country'] ?? null ? $cached : null;
        }
        if ($cached === false) {
            return null;
        }

        $resolved = $this->lookupRemote($ip);
        if ($resolved === null) {
            Cache::put($cacheKey, false, now()->addHours(6));

            return null;
        }

        Cache::put($cacheKey, $resolved, now()->addDays(14));

        return $resolved;
    }

    public function countryFromRequestHeaders(\Illuminate\Http\Request $request): ?string
    {
        $geo = $request->header('CF-IPCountry')
            ?? $request->header('X-Geo-Country')
            ?? $request->attributes->get('geo_country');

        if (! is_string($geo) || $geo === '' || strtoupper($geo) === 'XX') {
            return null;
        }

        return strtoupper(substr($geo, 0, 2));
    }

    /**
     * Prefer request headers, then IP lookup.
     *
     * @return array{country: ?string, lat: ?float, lng: ?float, city: ?string}
     */
    public function locateRequest(\Illuminate\Http\Request $request, ?string $ip = null): array
    {
        $country = $this->countryFromRequestHeaders($request);
        $lat = null;
        $lng = null;
        $city = null;

        if ($country) {
            $centroid = CountryCentroids::forCountry($country);
            $lat = $centroid['lat'] ?? null;
            $lng = $centroid['lng'] ?? null;
        }

        if (! $country || $lat === null) {
            $fromIp = $this->resolve($ip ?? $request->ip());
            if ($fromIp) {
                $country = $country ?: $fromIp['country'];
                $lat = $lat ?? $fromIp['lat'];
                $lng = $lng ?? $fromIp['lng'];
                $city = $fromIp['city'] ?? null;
            }
        }

        return [
            'country' => $country,
            'lat' => $lat,
            'lng' => $lng,
            'city' => $city,
        ];
    }

    private function normalizeIp(?string $ip): ?string
    {
        $ip = trim((string) $ip);
        if ($ip === '' || $ip === '0.0.0.0') {
            return null;
        }

        if (! filter_var($ip, FILTER_VALIDATE_IP, FILTER_FLAG_NO_PRIV_RANGE | FILTER_FLAG_NO_RES_RANGE)) {
            return null;
        }

        return $ip;
    }

    /**
     * @return array{country: string, lat: float, lng: float, city: ?string}|null
     */
    private function lookupRemote(string $ip): ?array
    {
        try {
            $response = Http::timeout(4)
                ->acceptJson()
                ->get('http://ip-api.com/json/'.$ip, [
                    'fields' => 'status,message,countryCode,lat,lon,city',
                ]);

            if (! $response->ok()) {
                return null;
            }

            $json = $response->json();
            if (! is_array($json) || ($json['status'] ?? '') !== 'success') {
                return null;
            }

            $country = strtoupper(substr((string) ($json['countryCode'] ?? ''), 0, 2));
            if ($country === '' || $country === 'XX') {
                return null;
            }

            $lat = isset($json['lat']) && is_numeric($json['lat']) ? (float) $json['lat'] : null;
            $lng = isset($json['lon']) && is_numeric($json['lon']) ? (float) $json['lon'] : null;

            if ($lat === null || $lng === null) {
                $centroid = CountryCentroids::forCountry($country);
                $lat = $centroid['lat'] ?? null;
                $lng = $centroid['lng'] ?? null;
            }

            if ($lat === null || $lng === null) {
                return null;
            }

            return [
                'country' => $country,
                'lat' => $lat,
                'lng' => $lng,
                'city' => isset($json['city']) && is_string($json['city'])
                    ? substr($json['city'], 0, 120)
                    : null,
            ];
        } catch (\Throwable $e) {
            Log::warning('upclift.ip_geo_failed', [
                'ip' => $ip,
                'message' => $e->getMessage(),
            ]);

            return null;
        }
    }
}
