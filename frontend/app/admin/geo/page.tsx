"use client";

import { useEffect, useMemo, useState } from "react";
import GoogleMapPanel from "@/components/maps/GoogleMapPanel";
import AdminExportButtons from "@/components/admin/AdminExportButtons";
import {
  AdminAlert,
  AdminPageHeader,
  AdminStatCard,
  AdminTableWrap,
} from "@/components/admin/admin-ui";
import { adminTrafficMap, type TrafficCountryRow } from "@/lib/api/maps";
import type { MapMarker } from "@/lib/maps/googleMaps";
import { PageSkeleton } from "@/components/ui/Skeleton";

export default function AdminGeoPage() {
  const [days, setDays] = useState(30);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<Awaited<
    ReturnType<typeof adminTrafficMap>
  > | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    adminTrafficMap(days)
      .then((res) => {
        if (!cancelled) setData(res);
      })
      .catch(() => {
        if (!cancelled) {
          setData(null);
          setError("Could not load traffic map data. Check admin auth and API.");
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [days]);

  const markers: MapMarker[] = useMemo(() => {
    if (!data) return [];
    const clicks = (data.click_markers ?? []).map((m, i) => ({
      id: `c-${i}`,
      lat: m.lat,
      lng: m.lng,
      title:
        m.label ||
        (m.country_code ? `Clicks · ${m.country_code}` : "Click traffic"),
      count: m.count,
      subtitle:
        m.source === "gps"
          ? "Precise / IP location"
          : m.source === "country"
            ? "Country aggregate"
            : "Traffic",
    }));
    const web = (data.website_markers ?? []).map((m, i) => ({
      id: `w-${i}`,
      lat: m.lat,
      lng: m.lng,
      title: m.label || "Website visitor",
      count: m.count,
      subtitle:
        m.source === "website_gps" ? "Embed geolocation" : "Website by country",
    }));
    const users = (data.user_markers ?? []).map((m, i) => ({
      id: `u-${i}`,
      lat: m.lat,
      lng: m.lng,
      title: m.label || "Users",
      count: m.count,
      subtitle:
        m.kind === "publisher"
          ? "Publisher accounts"
          : m.kind === "brand"
            ? "Brand accounts"
            : "Accounts",
    }));
    return [...clicks, ...web, ...users];
  }, [data]);

  const countries: TrafficCountryRow[] = data?.by_country ?? [];
  const totals = data?.totals;

  if (loading && !data) {
    return <PageSkeleton />;
  }

  return (
    <>
      <AdminPageHeader
        title="Geo traffic map"
        description={`Where clicks, website visitors, publishers, and brands come from — last ${days} days.`}
        actions={
          <AdminExportButtons
            filename={`geo-traffic-${days}d`}
            columns={[
              {
                key: "code",
                label: "Country code",
                value: (r) => r.country_code,
              },
              {
                key: "name",
                label: "Country",
                value: (r) => r.country_name,
              },
              { key: "clicks", label: "Clicks", value: (r) => r.clicks },
              {
                key: "website",
                label: "Website events",
                value: (r) => r.website,
              },
              {
                key: "publishers",
                label: "Publishers",
                value: (r) => r.publishers,
              },
              { key: "brands", label: "Brands", value: (r) => r.brands },
              { key: "total", label: "Total", value: (r) => r.total },
            ]}
            rows={countries}
          />
        }
      />

      <div className="mt-4 flex flex-wrap gap-2">
        {[7, 30, 90].map((d) => (
          <button
            key={d}
            type="button"
            onClick={() => setDays(d)}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
              days === d
                ? "bg-amber-500 text-zinc-950"
                : "border border-white/20 text-slate-200"
            }`}
          >
            {d} days
          </button>
        ))}
      </div>

      {error ? (
        <div className="mt-4">
          <AdminAlert tone="error">{error}</AdminAlert>
        </div>
      ) : null}

      <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <AdminStatCard label="Map points" value={markers.length} />
        <AdminStatCard label="Clicks" value={totals?.clicks ?? "—"} />
        <AdminStatCard
          label="Website events"
          value={totals?.website_events ?? "—"}
        />
        <AdminStatCard label="Publishers" value={totals?.publishers ?? "—"} />
        <AdminStatCard
          label="Countries"
          value={totals?.mapped_countries ?? countries.length}
        />
      </div>

      <div className="mt-6">
        <GoogleMapPanel
          markers={markers}
          height={480}
          emptyMessage="Set Google Maps API key in Admin → Platform settings (or NEXT_PUBLIC_GOOGLE_MAPS_API_KEY) to render the map."
        />
      </div>

      {markers.length === 0 && !error ? (
        <p className="mt-3 text-sm text-amber-200/90">
          No mapped locations yet for this range. New clicks and website hits
          resolve country from IP automatically. Brands/publishers with a
          country code also appear here.
        </p>
      ) : (
        <p className="mt-3 text-xs text-slate-500">
          {markers.length} map points · pins show click clusters, website
          visitors, and account countries. Click a pin for counts.
        </p>
      )}

      <section className="mt-8">
        <h2 className="text-lg font-semibold text-slate-100">
          Traffic by country
        </h2>
        <p className="mt-1 text-sm text-slate-400">
          Combined clicks, website events, and registered brands/publishers.
        </p>
        <div className="mt-4">
          <AdminTableWrap>
            <table className="min-w-full text-left text-sm">
              <thead className="border-b border-white/10 text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-3 py-2">Country</th>
                  <th className="px-3 py-2">Clicks</th>
                  <th className="px-3 py-2">Website</th>
                  <th className="px-3 py-2">Publishers</th>
                  <th className="px-3 py-2">Brands</th>
                  <th className="px-3 py-2">Total</th>
                </tr>
              </thead>
              <tbody>
                {countries.length === 0 ? (
                  <tr>
                    <td
                      colSpan={6}
                      className="px-3 py-6 text-center text-slate-500"
                    >
                      No country breakdown yet.
                    </td>
                  </tr>
                ) : (
                  countries.map((row) => (
                    <tr
                      key={row.country_code}
                      className="border-b border-white/5 text-slate-200"
                    >
                      <td className="px-3 py-2 font-medium">
                        {row.country_name}{" "}
                        <span className="text-xs text-slate-500">
                          ({row.country_code})
                        </span>
                      </td>
                      <td className="px-3 py-2">{row.clicks}</td>
                      <td className="px-3 py-2">{row.website}</td>
                      <td className="px-3 py-2">{row.publishers}</td>
                      <td className="px-3 py-2">{row.brands}</td>
                      <td className="px-3 py-2 font-semibold">{row.total}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </AdminTableWrap>
        </div>
      </section>
    </>
  );
}
