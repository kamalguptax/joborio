"use client";

import { useEffect, useState } from "react";
import { adminUserClickCountries, type AdminUserClickCountries } from "@/lib/api/admin";

const PERIODS: Array<{ days: number; label: string }> = [
  { days: 7, label: "7 days" },
  { days: 30, label: "30 days" },
  { days: 90, label: "90 days" },
  { days: 365, label: "1 year" },
  { days: 0, label: "All time" },
];

/** 🇮🇳 from "IN". Unknown / invalid codes get a globe. */
function flag(code: string): string {
  if (!/^[A-Z]{2}$/.test(code)) return "🌐";
  return String.fromCodePoint(...[...code].map((c) => 0x1f1e6 + c.charCodeAt(0) - 65));
}

/** Where this creator's / publisher's clicks come from, country by country. */
export default function UserClickCountries({ userId }: { userId: number }) {
  const [days, setDays] = useState(30);
  const [data, setData] = useState<AdminUserClickCountries | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    adminUserClickCountries(userId, days)
      .then((res) => {
        if (!cancelled) setData(res);
      })
      .catch(() => {
        if (!cancelled) {
          setError("Could not load click countries.");
          setData(null);
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [userId, days]);

  const rows = data?.countries ?? [];
  const max = Math.max(1, ...rows.map((r) => r.clicks));

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold">Click countries</h2>
          <p className="mt-1 text-sm text-slate-400">
            {loading && !data
              ? "Loading…"
              : `${(data?.total_clicks ?? 0).toLocaleString()} clicks from ${data?.countries_count ?? 0} countr${
                  (data?.countries_count ?? 0) === 1 ? "y" : "ies"
                }`}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {PERIODS.map((p) => (
            <button
              key={p.days}
              type="button"
              onClick={() => setDays(p.days)}
              className={`rounded-lg px-3 py-1 text-xs font-semibold ${
                days === p.days ? "bg-emerald-500 text-zinc-950" : "border border-white/15 text-slate-300 hover:border-emerald-400/40"
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>

      {error ? <p className="mt-4 text-sm text-rose-300">{error}</p> : null}

      <div className="mt-4 overflow-x-auto rounded-xl border border-white/10">
        <table className="w-full min-w-[560px] text-left text-sm">
          <thead className="bg-white/5 text-[11px] uppercase text-slate-500">
            <tr>
              <th className="px-3 py-2">Country</th>
              <th className="px-3 py-2">Share</th>
              <th className="px-3 py-2 text-right">Clicks</th>
              <th className="px-3 py-2 text-right">Counted</th>
              <th className="px-3 py-2 text-right">%</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-3 py-6 text-center text-slate-500">
                  {loading ? "Loading…" : "No clicks in this period."}
                </td>
              </tr>
            ) : (
              rows.map((r) => (
                <tr key={r.country_code} className="border-t border-white/5">
                  <td className="whitespace-nowrap px-3 py-2 font-medium text-zinc-100">
                    <span className="mr-2">{flag(r.country_code)}</span>
                    {r.country_code === "UNKNOWN" ? "Global" : r.country_name}
                    {r.country_code !== "UNKNOWN" ? <span className="ml-2 text-xs text-slate-500">{r.country_code}</span> : null}
                  </td>
                  <td className="w-1/3 px-3 py-2">
                    <div className="h-2 w-full rounded-full bg-white/10">
                      <div
                        className={`h-2 rounded-full ${r.country_code === "UNKNOWN" ? "bg-slate-500" : "bg-emerald-400"}`}
                        style={{ width: `${Math.max(2, (r.clicks / max) * 100)}%` }}
                      />
                    </div>
                  </td>
                  <td className="px-3 py-2 text-right tabular-nums">{r.clicks.toLocaleString()}</td>
                  <td className="px-3 py-2 text-right tabular-nums text-slate-300">{r.counted.toLocaleString()}</td>
                  <td className="px-3 py-2 text-right tabular-nums text-slate-400">{r.percent}%</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
      {data?.note ? <p className="mt-2 text-xs text-slate-500">{data.note}</p> : null}
    </div>
  );
}
