<?php

namespace App\Http\Middleware;

use App\Services\Geo\IpGeoService;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class ResolveGeoCountry
{
    public function __construct(private IpGeoService $ipGeo) {}

    public function handle(Request $request, Closure $next): Response
    {
        $country = $this->ipGeo->countryFromRequestHeaders($request);

        if (! $country) {
            $located = $this->ipGeo->locateRequest($request);
            $country = $located['country'] ?? null;
        }

        if (! $country && app()->environment('local', 'testing')) {
            $fallback = config('upclift.dev_geo_country');
            if ($fallback) {
                $country = strtoupper(substr((string) $fallback, 0, 2));
            }
        }

        if ($country) {
            $request->headers->set('X-Geo-Country', $country);
            $request->attributes->set('geo_country', $country);
        }

        return $next($request);
    }
}
