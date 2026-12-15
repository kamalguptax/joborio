"use client";

import { useEffect, useMemo, useState } from "react";
import {
  AdminAlert,
  AdminButton,
  AdminInput,
  AdminPanel,
  AdminSelect,
  AdminTableWrap,
} from "@/components/admin/admin-ui";
import {
  adminClickGeoByCountry,
  adminClickGeoByUser,
  type ClickGeoByCountry,
  type ClickGeoCountry,
  type ClickGeoUserRow,
} from "@/lib/api/clickGeo";

type Role = "all" | "creator" | "publisher";

const DAY_OPTIONS = [
  { value: 1, label: "Last 24 hours" },
  { value: 7, label: "Last 7 days" },
  { value: 30, label: "Last 30 days" },
  { value: 90, label: "Last 90 days" },
  { value: 365, label: "Last 12 months" },
];

const TITLES: Record<Role, string> = {
  all: "Clicks by country",
  creator: "Creator clicks by country",
  publisher: "Publisher clicks by country",
};

const fmt = (n: number) => new Intl.NumberFormat("en-IN").format(n);

function countryLabel(code: string, name: string) {
  return code === "UNKNOWN" ? "Unknown" : name || code;
}

function clicksFor(role: Role, c: ClickGeoCountry) {
  if (role === "creator") return c.creator_clicks;
  if (role === "publisher") return c.publisher_clicks;
  return c.total;
}

function CodeBadge({ code }: { code: string }) {
  return (
    <span className="inline-flex min-w-[2.25rem] justify-center rounded-md border border-[#34324a] bg-[#0f0e16] px-1.5 py-0.5 text-[11px] font-semibold tabular-nums text-zinc-300">
      {code === "UNKNOWN" ? "??" : code}
    </span>
  );
}

export default function ClickGeoPanel({
  role = "all",
  view = "both",
  onOpenUsers,
}: {
  role?: Role;
  /** "countries" = only the country table, "users" = only the per-user table, "both" = stacked (dashboard). */
  view?: "countries" | "users" | "both";
  /** Called after a country is picked in the country table, so the page can jump to the per-user tab. */
  onOpenUsers?: () => void;
}) {
  const [days, setDays] = useState(30);
  const [geo, setGeo] = useState<ClickGeoByCountry | null>(null);
  const [geoError, setGeoError] = useState<string | null>(null);
  const [showAll, setShowAll] = useState(false);

  const [country, setCountry] = useState("");
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [rows, setRows] = useState<ClickGeoUserRow[]>([]);
  const [lastPage, setLastPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [usersLoading, setUsersLoading] = useState(false);
  const [usersError, setUsersError] = useState<string | null>(null);

  const userRole = role === "all" ? null : role;

  useEffect(() => {
    let cancelled = false;
    setGeoError(null);
    adminClickGeoByCountry(days)
      .then((res) => {
        if (!cancelled) setGeo(res);
      })
      .catch(() => {
        if (!cancelled) setGeoError("Could not load clicks by country.");
      });
    return () => {
      cancelled = true;
    };
  }, [days]);

  useEffect(() => {
    if (!userRole) return;
    let cancelled = false;
    setUsersLoading(true);
    setUsersError(null);
    adminClickGeoByUser({
      role: userRole,
      days,
      country: country || undefined,
      search: search || undefined,
      page,
      per_page: 25,
    })
      .then(({ data, meta }) => {
        if (cancelled) return;
        setRows(data);
        setLastPage(Number(meta.last_page ?? 1));
        setTotal(Number(meta.total ?? data.length));
      })
      .catch(() => {
        if (!cancelled) setUsersError("Could not load users.");
      })
      .finally(() => {
        if (!cancelled) setUsersLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [userRole, days, country, search, page]);

  const countries = useMemo(() => {
    const list = (geo?.countries ?? []).filter((c) => clicksFor(role, c) > 0);
    return list.sort((a, b) => clicksFor(role, b) - clicksFor(role, a));
  }, [geo, role]);

  const grand = countries.reduce((sum, c) => sum + clicksFor(role, c), 0);
  const visible = showAll ? countries : countries.slice(0, 10);

  const pickCountry = (code: string) => {
    setCountry((prev) => (prev === code ? "" : code));
    setPage(1);
    if (view === "countries") onOpenUsers?.();
  };

  const resetFilters = () => {
    setCountry("");
    setSearchInput("");
    setSearch("");
    setPage(1);
  };

  return (
    <div className="space-y-6">
      {view !== "users" ? (
      <AdminPanel title={TITLES[role]}>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-zinc-400">
            {geo
              ? `${fmt(grand)} clicks from ${fmt(
                  countries.filter((c) => c.country_code !== "UNKNOWN").length,
                )} countries`
              : "Loading..."}
          </p>
          <div className="w-48">
            <AdminSelect
              value={days}
              onChange={(e) => {
                setDays(Number(e.target.value));
                setPage(1);
              }}
              aria-label="Time range"
            >
              {DAY_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </AdminSelect>
          </div>
        </div>

        {geoError ? <AdminAlert>{geoError}</AdminAlert> : null}

        {geo && countries.length === 0 ? (
          <AdminAlert tone="info">No clicks recorded in this period.</AdminAlert>
        ) : null}

        {countries.length > 0 ? (
          <>
            <AdminTableWrap>
              <thead>
                <tr className="border-b border-zinc-800 text-xs text-zinc-500">
                  <th className="px-4 py-3 font-medium">Country</th>
                  {role !== "publisher" ? (
                    <th className="px-4 py-3 text-right font-medium">Creator clicks</th>
                  ) : null}
                  {role !== "creator" ? (
                    <th className="px-4 py-3 text-right font-medium">Publisher clicks</th>
                  ) : null}
                  {role === "all" ? (
                    <th className="px-4 py-3 text-right font-medium">Total</th>
                  ) : null}
                  <th className="w-40 px-4 py-3 font-medium">Share</th>
                </tr>
              </thead>
              <tbody>
                {visible.map((c) => {
                  const value = clicksFor(role, c);
                  const pct = grand ? (value / grand) * 100 : 0;
                  const active = country === c.country_code;
                  return (
                    <tr
                      key={c.country_code}
                      className={`border-b border-zinc-800/70 last:border-0 ${
                        active ? "bg-[#2b2940]/60" : ""
                      }`}
                    >
                      <td className="px-4 py-2.5">
                        {userRole ? (
                          <button
                            type="button"
                            onClick={() => pickCountry(c.country_code)}
                            className="flex items-center gap-2.5 text-left text-zinc-100 hover:text-[#aeabe8]"
                            title="Show only users from this country"
                          >
                            <CodeBadge code={c.country_code} />
                            {countryLabel(c.country_code, c.country_name)}
                          </button>
                        ) : (
                          <span className="flex items-center gap-2.5 text-zinc-100">
                            <CodeBadge code={c.country_code} />
                            {countryLabel(c.country_code, c.country_name)}
                          </span>
                        )}
                      </td>
                      {role !== "publisher" ? (
                        <td className="px-4 py-2.5 text-right tabular-nums">
                          {fmt(c.creator_clicks)}
                        </td>
                      ) : null}
                      {role !== "creator" ? (
                        <td className="px-4 py-2.5 text-right tabular-nums">
                          {fmt(c.publisher_clicks)}
                        </td>
                      ) : null}
                      {role === "all" ? (
                        <td className="px-4 py-2.5 text-right font-semibold tabular-nums text-zinc-100">
                          {fmt(c.total)}
                        </td>
                      ) : null}
                      <td className="px-4 py-2.5">
                        <div className="flex items-center gap-2">
                          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-zinc-800">
                            <div
                              className="h-full rounded-full bg-[#8785d6]"
                              style={{ width: `${Math.max(pct, 1.5)}%` }}
                            />
                          </div>
                          <span className="w-10 text-right text-xs tabular-nums text-zinc-500">
                            {pct.toFixed(0)}%
                          </span>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </AdminTableWrap>
            {countries.length > 10 ? (
              <div className="mt-3">
                <AdminButton variant="ghost" onClick={() => setShowAll((v) => !v)}>
                  {showAll ? "Show top 10" : `Show all ${countries.length} countries`}
                </AdminButton>
              </div>
            ) : null}
          </>
        ) : null}

        {role !== "creator" && geo?.notes?.publisher_geo ? (
          <p className="mt-4 text-xs text-zinc-500">{geo.notes.publisher_geo}</p>
        ) : null}
      </AdminPanel>
      ) : null}

      {userRole && view !== "countries" ? (
        <AdminPanel
          title={userRole === "creator" ? "Clicks per creator" : "Clicks per publisher"}
        >
          <div className="mb-4 grid gap-3 sm:grid-cols-[1fr_220px_auto]">
            <form
              className="contents"
              onSubmit={(e) => {
                e.preventDefault();
                setSearch(searchInput.trim());
                setPage(1);
              }}
            >
              <AdminInput
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder={
                  userRole === "creator"
                    ? "Search name, email or handle"
                    : "Search name, username or code"
                }
                aria-label="Search"
              />
              <AdminSelect
                value={country}
                onChange={(e) => {
                  setCountry(e.target.value);
                  setPage(1);
                }}
                aria-label="Country"
              >
                <option value="">All countries</option>
                {countries.map((c) => (
                  <option key={c.country_code} value={c.country_code}>
                    {countryLabel(c.country_code, c.country_name)} (
                    {fmt(clicksFor(role, c))})
                  </option>
                ))}
              </AdminSelect>
              <div className="flex gap-2">
                <AdminButton type="submit">Search</AdminButton>
                {country || search ? (
                  <AdminButton variant="secondary" onClick={resetFilters}>
                    Clear
                  </AdminButton>
                ) : null}
              </div>
            </form>
          </div>

          {usersError ? <AdminAlert>{usersError}</AdminAlert> : null}

          <AdminTableWrap>
            <thead>
              <tr className="border-b border-zinc-800 text-xs text-zinc-500">
                <th className="px-4 py-3 font-medium">
                  {userRole === "creator" ? "Creator" : "Publisher"}
                </th>
                <th className="px-4 py-3 font-medium">Account country</th>
                <th className="px-4 py-3 text-right font-medium">Clicks</th>
                <th className="px-4 py-3 font-medium">Clicks by country</th>
              </tr>
            </thead>
            <tbody>
              {usersLoading && rows.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-4 py-8 text-center text-zinc-500">
                    Loading...
                  </td>
                </tr>
              ) : null}
              {!usersLoading && rows.length === 0 && !usersError ? (
                <tr>
                  <td colSpan={4} className="px-4 py-8 text-center text-zinc-500">
                    No users with clicks for this filter.
                  </td>
                </tr>
              ) : null}
              {rows.map((u) => (
                <tr
                  key={u.id}
                  className="border-b border-zinc-800/70 align-top last:border-0"
                >
                  <td className="px-4 py-3">
                    <div className="font-medium text-zinc-100">
                      {u.name || u.handle || `#${u.id}`}
                    </div>
                    <div className="text-xs text-zinc-500">
                      {[u.handle ? `@${u.handle}` : null, u.email]
                        .filter(Boolean)
                        .join("  |  ")}
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    {u.account_country ? (
                      <CodeBadge code={u.account_country} />
                    ) : (
                      <span className="text-zinc-600">-</span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums">
                    <div className="font-semibold text-zinc-100">{fmt(u.clicks)}</div>
                    <div className="text-xs text-zinc-500">
                      {fmt(u.counted)}{" "}
                      {userRole === "creator" ? "counted" : "valid"}
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap gap-1.5">
                      {u.countries.slice(0, 5).map((c) => (
                        <button
                          key={c.country_code}
                          type="button"
                          onClick={() => pickCountry(c.country_code)}
                          title={`${countryLabel(c.country_code, c.country_name)}: ${c.clicks} clicks`}
                          className="inline-flex items-center gap-1.5 rounded-full border border-[#34324a] bg-[#1c1b27] px-2 py-0.5 text-xs text-zinc-300 hover:border-[#4a4870]"
                        >
                          <span className="font-semibold">
                            {c.country_code === "UNKNOWN" ? "??" : c.country_code}
                          </span>
                          <span className="tabular-nums text-zinc-400">
                            {fmt(c.clicks)}
                          </span>
                        </button>
                      ))}
                      {u.countries.length > 5 ? (
                        <span className="px-1 py-0.5 text-xs text-zinc-500">
                          +{u.countries.length - 5} more
                        </span>
                      ) : null}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </AdminTableWrap>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-sm text-zinc-400">
            <span>
              {fmt(total)} {userRole === "creator" ? "creators" : "publishers"}
            </span>
            <div className="flex items-center gap-2">
              <AdminButton
                variant="secondary"
                disabled={page <= 1 || usersLoading}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                Previous
              </AdminButton>
              <span className="tabular-nums">
                Page {page} of {lastPage}
              </span>
              <AdminButton
                variant="secondary"
                disabled={page >= lastPage || usersLoading}
                onClick={() => setPage((p) => p + 1)}
              >
                Next
              </AdminButton>
            </div>
          </div>
        </AdminPanel>
      ) : null}
    </div>
  );
}
