"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import {
  fetchCreatorCampaigns,
  fetchCreatorDashboard,
  fetchCreatorRegistrations,
  type CreatorCampaignRow,
  type CreatorDashboardRange,
  type CreatorRegistrationRow,
} from "@/lib/api/creator";
import { formatMoney } from "@/lib/money";
import { ListSkeleton, SectionSkeleton } from "@/components/ui/Skeleton";
import PageHeader from "@/components/layout/PageHeader";

type PromoteId = "all" | "ppc" | "ppr" | "ppa" | "ppe";

const PROMOTE_TYPES = [
  {
    id: "ppc" as const,
    label: "Pay per click (PPC)",
    desc: "Tracked job / listing clicks from your share links.",
  },
  {
    id: "ppr" as const,
    label: "Pay per registration (PPR)",
    desc: "Email-verified sign up attributed to your link.",
  },
  {
    id: "ppa" as const,
    label: "Pay per application (PPA)",
    desc: "Employer-confirmed applications from campaigns.",
  },
  {
    id: "ppe" as const,
    label: "Pay per engagement (PPE)",
    desc: "Approved like / comment / repost on post-promote campaigns.",
  },
];

const RANGE_OPTIONS: Array<{ id: CreatorDashboardRange; label: string }> = [
  { id: "1d", label: "Today" },
  { id: "yesterday", label: "Yesterday" },
  { id: "3d", label: "Last 3 days" },
  { id: "7d", label: "Last 7 days" },
  { id: "30d", label: "Last 30 days" },
  { id: "all", label: "All time" },
];

// Maps the selected range to the matching metric keys returned by the API.
const RANGE_METRIC_SUFFIX: Record<CreatorDashboardRange, string> = {
  "1d": "_1d",
  yesterday: "_yesterday",
  "3d": "_3d",
  "7d": "_7d",
  "30d": "_30d",
  all: "",
};

const REG_STATUS_FILTERS = [
  { value: "", label: "All" },
  { value: "pending_verification", label: "Pending verify" },
  { value: "verified", label: "Verified" },
  { value: "rejected", label: "Rejected" },
];

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object"
    ? (value as Record<string, unknown>)
    : {};
}

function campaignModel(row: Record<string, unknown> | CreatorCampaignRow): string {
  const base = asRecord(row);
  const program = asRecord(base.program);
  return String(
    program.pricing_model ??
      program.promotion_type ??
      base.pricing_model ??
      base.promotion_type ??
      "",
  ).toLowerCase();
}

function campaignTitle(row: Record<string, unknown> | CreatorCampaignRow): string {
  const base = asRecord(row);
  const program = asRecord(base.program);
  return String(program.title ?? base.title ?? "Campaign");
}

function campaignId(row: Record<string, unknown> | CreatorCampaignRow): number | null {
  const base = asRecord(row);
  const program = asRecord(base.program);
  const id = Number(program.id ?? base.id);
  return Number.isFinite(id) && id > 0 ? id : null;
}

export default function CreatorPerformancePage() {
  const [data, setData] = useState<Record<string, unknown> | null>(null);
  const [joinedCampaigns, setJoinedCampaigns] = useState<CreatorCampaignRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [promoteFilter, setPromoteFilter] = useState<PromoteId>("all");
  const [range, setRange] = useState<CreatorDashboardRange>("all");
  const [rangeLoading, setRangeLoading] = useState(false);
  const [selectedProgramId, setSelectedProgramId] = useState<number | null>(null);
  const [regStatus, setRegStatus] = useState("");
  const [registrations, setRegistrations] = useState<CreatorRegistrationRow[]>([]);
  const [regError, setRegError] = useState<string | null>(null);
  const [regLoading, setRegLoading] = useState(false);

  useEffect(() => {
    try {
      const tab = new URLSearchParams(window.location.search).get("tab");
      if (tab === "ppr" || tab === "ppc" || tab === "ppa" || tab === "ppe") {
        setPromoteFilter(tab);
      }
    } catch {
      /* ignore */
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    setRangeLoading(true);
    fetchCreatorDashboard(range)
      .then((res) => {
        if (cancelled) return;
        setError(null);
        setData(res);
      })
      .catch(() => {
        if (cancelled) return;
        setError("Could not load performance. Sign in as a creator.");
      })
      .finally(() => {
        if (!cancelled) setRangeLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [range]);

  useEffect(() => {
    fetchCreatorCampaigns()
      .then((rows) => setJoinedCampaigns(rows.filter((r) => r.joined)))
      .catch(() => setJoinedCampaigns([]));
  }, []);

  const earningsByType = (data?.earnings_by_type ?? {}) as Record<
    string,
    Record<string, number>
  >;
  // Clicks / registrations follow the selected PPC / PPR / PPA / PPE tab (not just "all").
  const metricsByCampaign = (data?.metrics_by_campaign ?? {}) as Record<
    string,
    { metrics?: Record<string, number> }
  >;
  const metrics = (metricsByCampaign[promoteFilter]?.metrics ??
    data?.metrics ??
    {}) as Record<string, number>;
  const earningsCampaigns = useMemo(
    () =>
      (data?.earnings_by_campaign ?? []) as Array<Record<string, unknown>>,
    [data],
  );
  const earningsByJob = useMemo(
    () =>
      (data?.earnings_by_job ?? []) as Array<{
        title?: string;
        listing_id?: number | null;
        earning_type?: string;
        click_count?: number;
        counted_count?: number;
        net_usd?: number;
        pending_usd?: number;
        approved_usd?: number;
        payable_usd?: number;
        paid_usd?: number;
      }>,
    [data],
  );
  const currency = String(data?.currency ?? "USD");
  const rangeLabel =
    RANGE_OPTIONS.find((opt) => opt.id === range)?.label ?? "All time";
  const rangeSuffix = RANGE_METRIC_SUFFIX[range];
  const rangeClicks = metrics[`clicks${rangeSuffix}`] ?? 0;
  const rangeRegistrations = metrics[`registrations${rangeSuffix}`] ?? 0;
  // Earnings for the selected tab + date range (the API already filters earnings by range).
  const rangeEarnings = (
    promoteFilter === "all" ? PROMOTE_TYPES.map((t) => t.id) : [promoteFilter]
  ).reduce((sum, id) => {
    const b = earningsByType[id] ?? {};
    return (
      sum +
      Number(b.pending_usd ?? 0) +
      Number(b.approved_usd ?? 0) +
      Number(b.payable_usd ?? 0) +
      Number(b.paid_usd ?? 0)
    );
  }, 0);
  const filterLabel = promoteFilter === "all" ? "" : ` · ${promoteFilter.toUpperCase()}`;

  const topJobs = useMemo(() => {
    const filtered =
      promoteFilter === "all"
        ? earningsByJob
        : earningsByJob.filter(
            (row) =>
              String(row.earning_type ?? "").toLowerCase() === promoteFilter,
          );
    return [...filtered]
      .map((row) => {
        const net = Number(row.net_usd ?? 0);
        const parts =
          Number(row.pending_usd ?? 0) +
          Number(row.approved_usd ?? 0) +
          Number(row.payable_usd ?? 0) +
          Number(row.paid_usd ?? 0);
        return {
          ...row,
          total_usd: net > 0 ? net : parts,
        };
      })
      .sort((a, b) => b.total_usd - a.total_usd)
      .slice(0, 10);
  }, [earningsByJob, promoteFilter]);

  const pprCampaignOptions = useMemo(() => {
    const fromJoined = joinedCampaigns.filter(
      (row) => campaignModel(row) === "ppr",
    );
    const fromEarnings = earningsCampaigns.filter(
      (row) => campaignModel(row) === "ppr" && campaignId(row) != null,
    );

    const map = new Map<number, { id: number; title: string; net_usd?: number }>();
    for (const row of fromEarnings) {
      const id = campaignId(row);
      if (id == null) continue;
      map.set(id, {
        id,
        title: campaignTitle(row),
        net_usd: Number(row.net_usd ?? row.gross_usd ?? 0),
      });
    }
    for (const row of fromJoined) {
      const id = campaignId(row);
      if (id == null || map.has(id)) continue;
      map.set(id, { id, title: campaignTitle(row), net_usd: 0 });
    }
    return Array.from(map.values());
  }, [joinedCampaigns, earningsCampaigns]);

  const filteredCampaigns = useMemo(() => {
    if (promoteFilter === "all") return earningsCampaigns;
    return earningsCampaigns.filter((row) => campaignModel(row) === promoteFilter);
  }, [earningsCampaigns, promoteFilter]);

  useEffect(() => {
    if (promoteFilter !== "ppr") {
      setSelectedProgramId(null);
      setRegistrations((prev) => (prev.length === 0 ? prev : []));
      setRegError(null);
      return;
    }
    if (selectedProgramId == null && pprCampaignOptions.length === 1) {
      setSelectedProgramId(pprCampaignOptions[0].id);
    }
  }, [promoteFilter, pprCampaignOptions, selectedProgramId]);

  useEffect(() => {
    if (promoteFilter !== "ppr" || selectedProgramId == null) {
      setRegistrations((prev) => (prev.length === 0 ? prev : []));
      return;
    }
    setRegLoading(true);
    setRegError(null);
    fetchCreatorRegistrations({
      program_id: selectedProgramId,
      ...(regStatus ? { status: regStatus } : {}),
    })
      .then(({ data: rows }) => setRegistrations(rows))
      .catch(() => {
        setRegistrations([]);
        setRegError("Could not load registrations for this campaign.");
      })
      .finally(() => setRegLoading(false));
  }, [promoteFilter, selectedProgramId, regStatus]);

  const selectedPpr = pprCampaignOptions.find((c) => c.id === selectedProgramId);

  return (
    <>
      <PageHeader title="Performance" />
      <div className="mb-8">
        <p className="text-sm font-semibold uppercase tracking-wider text-purple-600">
          Analytics
        </p>
        <p className="mt-2 max-w-2xl text-slate-500">
          See which promote link types are earning — PPC, PPR, PPA, and post-promote
          PPE. Open a PPR campaign to view its registrations.
        </p>
      </div>

      {error ? (
        <p className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </p>
      ) : null}

      {!data && !error ? <SectionSkeleton /> : null}

      {data ? (
        <>
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-2">
              {(
                [
                  { id: "all", label: "All" },
                  ...PROMOTE_TYPES.map((t) => ({ id: t.id, label: t.id.toUpperCase() })),
                ] as Array<{ id: PromoteId; label: string }>
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setPromoteFilter(tab.id)}
                  className={`rounded-full px-4 py-2 text-sm font-semibold ${
                    promoteFilter === tab.id
                      ? "bg-purple-600 text-white"
                      : "border border-slate-200 bg-white text-slate-600"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
            <select
              aria-label="Date range"
              value={range}
              onChange={(e) => setRange(e.target.value as CreatorDashboardRange)}
              disabled={rangeLoading}
              className="min-h-0 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-sm font-semibold text-[#2a4570] outline-none focus:border-purple-400 focus:ring-2 focus:ring-purple-500/10 disabled:opacity-60"
            >
              {RANGE_OPTIONS.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {PROMOTE_TYPES.filter(
              (type) => promoteFilter === "all" || promoteFilter === type.id,
            ).map((type) => {
              const bucket = earningsByType[type.id] ?? {};
              const total =
                Number(bucket.pending_usd ?? 0) +
                Number(bucket.approved_usd ?? 0) +
                Number(bucket.payable_usd ?? 0) +
                Number(bucket.paid_usd ?? 0);
              return (
                <article
                  key={type.id}
                  className={`rounded-2xl border bg-white p-5 shadow-sm ${
                    type.id === "ppr" && promoteFilter === "ppr"
                      ? "border-purple-300 ring-1 ring-purple-200"
                      : "border-slate-200"
                  }`}
                >
                  <p className="text-[10px] font-bold uppercase tracking-wider text-purple-600">
                    {type.id}
                  </p>
                  <h2 className="mt-1 font-bold text-[#2a4570]">{type.label}</h2>
                  <p className="mt-1 text-xs text-slate-500">{type.desc}</p>
                  <p className="mt-4 text-2xl font-bold">
                    {formatMoney(total, currency)}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    Pending {formatMoney(Number(bucket.pending_usd ?? 0), currency)} ·
                    Paid {formatMoney(Number(bucket.paid_usd ?? 0), currency)}
                  </p>
                  {type.id === "ppr" ? (
                    <button
                      type="button"
                      onClick={() => setPromoteFilter("ppr")}
                      className="mt-3 text-xs font-semibold text-purple-600"
                    >
                      View PPR registrations →
                    </button>
                  ) : null}
                </article>
              );
            })}
          </div>

          <div className="mt-8 grid gap-4 sm:grid-cols-3">
            <div className="rounded-2xl border border-slate-200 bg-white p-5">
              <p className="text-xs font-bold uppercase text-slate-400">
                Verified clicks · {rangeLabel}
                {filterLabel}
              </p>
              <p className="mt-2 text-3xl font-bold">{rangeClicks}</p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-5">
              <p className="text-xs font-bold uppercase text-slate-400">
                Registrations · {rangeLabel}
                {filterLabel}
              </p>
              <p className="mt-2 text-3xl font-bold">{rangeRegistrations}</p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-5">
              <p className="text-xs font-bold uppercase text-slate-400">
                Earnings · {rangeLabel}
                {filterLabel}
              </p>
              <p className="mt-2 text-3xl font-bold">
                {formatMoney(rangeEarnings, currency)}
              </p>
            </div>
          </div>

          <section className="mt-8 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-lg font-bold">Top 10 jobs</h2>
                <p className="mt-1 text-sm text-slate-500">
                  Highest earning jobs first
                  {promoteFilter !== "all"
                    ? ` · ${promoteFilter.toUpperCase()}`
                    : ""}
                  .
                </p>
              </div>
              <Link
                href="/creator/dashboard"
                className="text-sm font-semibold text-purple-600"
              >
                Dashboard traffic →
              </Link>
            </div>
            {topJobs.length === 0 ? (
              <p className="mt-4 text-sm text-slate-500">
                No job earnings yet
                {promoteFilter !== "all"
                  ? ` for ${promoteFilter.toUpperCase()}`
                  : ""}
                . Share tracked job links to start earning.
              </p>
            ) : (
              <ol className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {topJobs.map((row, idx) => {
                  const detail =
                    row.counted_count != null
                      ? `${row.counted_count} payable`
                      : row.click_count != null
                        ? `${row.click_count} clicks`
                        : null;
                  return (
                    <li
                      key={`${row.listing_id ?? row.title ?? "job"}-${idx}`}
                      className="group relative flex flex-col justify-between overflow-hidden rounded-2xl border border-slate-200 bg-gradient-to-br from-white to-slate-50 p-4 shadow-sm transition duration-200 hover:-translate-y-0.5 hover:border-violet-200 hover:shadow-md"
                    >
                      <div className="flex items-center justify-between">
                        <span
                          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                            idx === 0
                              ? "bg-amber-100 text-amber-700"
                              : idx === 1
                                ? "bg-slate-200 text-slate-700"
                                : idx === 2
                                  ? "bg-orange-100 text-orange-700"
                                  : "bg-violet-100 text-violet-700"
                          }`}
                        >
                          {idx + 1}
                        </span>
                        <span className="rounded-full bg-violet-50 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-violet-700">
                          {String(row.earning_type || "ppc").toUpperCase()}
                        </span>
                      </div>

                      <p
                        className="mt-3 line-clamp-2 min-h-[2.75rem] text-sm font-semibold leading-snug text-[#2a4570]"
                        title={row.title || "Job"}
                      >
                        {row.title || "Job"}
                      </p>

                      <div className="mt-4 flex items-end justify-between border-t border-slate-100 pt-3">
                        <p className="text-xs uppercase text-slate-500">
                          {detail ?? ""}
                        </p>
                        <p className="text-lg font-bold tabular-nums text-purple-700">
                          {formatMoney(row.total_usd, currency)}
                        </p>
                      </div>
                    </li>
                  );
                })}
              </ol>
            )}
          </section>

          <section className="mt-8 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-lg font-bold">
                {promoteFilter === "all"
                  ? "By campaign / promote link"
                  : `${promoteFilter.toUpperCase()} campaigns`}
              </h2>
              <Link
                href="/creator/campaigns"
                className="text-sm font-semibold text-purple-600"
              >
                Manage campaigns →
              </Link>
            </div>
            {filteredCampaigns.length === 0 ? (
              <p className="mt-4 text-sm text-slate-500">
                No campaign earnings yet
                {promoteFilter !== "all" ? ` for ${promoteFilter.toUpperCase()}` : ""}.
                Join a campaign or share tracked links.
              </p>
            ) : (
              <ul className="mt-4 space-y-2">
                {filteredCampaigns.map((row, idx) => {
                  const id = campaignId(row);
                  const isPpr = campaignModel(row) === "ppr";
                  const selected = isPpr && id != null && id === selectedProgramId;
                  return (
                    <li key={String(id ?? idx)}>
                      <button
                        type="button"
                        disabled={!isPpr || id == null}
                        onClick={() => {
                          if (!isPpr || id == null) return;
                          setPromoteFilter("ppr");
                          setSelectedProgramId(id);
                        }}
                        className={`flex w-full flex-wrap items-center justify-between gap-2 rounded-xl border px-4 py-3 text-left text-sm ${
                          selected
                            ? "border-purple-300 bg-purple-50"
                            : "border-slate-100 bg-slate-50"
                        } ${isPpr && id != null ? "cursor-pointer hover:border-purple-200" : ""}`}
                      >
                        <div>
                          <p className="font-semibold">{campaignTitle(row)}</p>
                          <p className="text-xs uppercase text-slate-500">
                            {campaignModel(row) || "link"}
                            {isPpr ? " · tap to view registrations" : ""}
                          </p>
                        </div>
                        <p className="font-bold text-purple-700">
                          {formatMoney(Number(row.net_usd ?? row.gross_usd ?? 0), currency)}
                        </p>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          {promoteFilter === "ppr" ? (
            <section className="mt-8 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold uppercase tracking-wider text-purple-600">
                    PPR · Pay per registration
                  </p>
                  <h2 className="mt-1 text-lg font-bold">
                    {selectedPpr
                      ? `Registrations · ${selectedPpr.title}`
                      : "Registrations by campaign"}
                  </h2>
                  <p className="mt-1 text-sm text-slate-500">
                    Signups for the selected PPR campaign. Email must verify within 24
                    hours before earnings move to the ledger.
                  </p>
                </div>
                <Link
                  href="/creator/earnings"
                  className="text-sm font-semibold text-purple-600"
                >
                  Earnings ledger →
                </Link>
              </div>

              {pprCampaignOptions.length === 0 ? (
                <p className="mt-4 text-sm text-slate-500">
                  No PPR campaigns joined yet.{" "}
                  <Link href="/creator/campaigns" className="font-semibold text-purple-600">
                    Browse campaigns
                  </Link>
                </p>
              ) : (
                <>
                  <div className="mt-4 flex flex-wrap gap-2">
                    {pprCampaignOptions.map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => setSelectedProgramId(c.id)}
                        className={`rounded-full px-4 py-2 text-sm font-semibold ${
                          selectedProgramId === c.id
                            ? "bg-purple-600 text-white"
                            : "border border-slate-200 bg-white text-slate-600"
                        }`}
                      >
                        {c.title}
                      </button>
                    ))}
                  </div>

                  {selectedProgramId != null ? (
                    <>
                      <div className="mt-4 flex flex-wrap gap-2">
                        {REG_STATUS_FILTERS.map((f) => (
                          <button
                            key={f.value || "all"}
                            type="button"
                            onClick={() => setRegStatus(f.value)}
                            className={`rounded-full px-3 py-1.5 text-xs font-semibold ${
                              regStatus === f.value
                                ? "bg-slate-900 text-white"
                                : "border border-slate-200 bg-white text-slate-600"
                            }`}
                          >
                            {f.label}
                          </button>
                        ))}
                      </div>

                      {regError ? (
                        <p className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                          {regError}
                        </p>
                      ) : null}

                      <div className="mt-4 overflow-hidden rounded-2xl border border-slate-200">
                        <div className="overflow-x-auto"><table className="w-full min-w-[560px] text-left text-sm">
                          <thead className="border-b border-slate-100 bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                            <tr>
                              <th className="px-4 py-3">Listing</th>
                              <th className="px-4 py-3">Email</th>
                              <th className="px-4 py-3">Status</th>
                              <th className="hidden px-4 py-3 sm:table-cell">Earning</th>
                              <th className="hidden px-4 py-3 md:table-cell">Date</th>
                            </tr>
                          </thead>
                          <tbody>
                            {registrations.map((row) => (
                              <tr
                                key={row.id}
                                className="border-b border-slate-50 last:border-0"
                              >
                                <td className="px-4 py-3">
                                  {row.listing?.title ?? `Listing #${row.id}`}
                                  {row.listing?.company_name ? (
                                    <span className="block text-xs text-slate-400">
                                      {row.listing.company_name}
                                    </span>
                                  ) : null}
                                </td>
                                <td className="px-4 py-3 font-mono text-xs">
                                  {row.email_masked}
                                </td>
                                <td className="px-4 py-3">
                                  <StatusBadge status={row.status} />
                                </td>
                                <td className="hidden px-4 py-3 sm:table-cell">
                                  {row.earning ? (
                                    <span className="font-semibold">
                                      ${Number(row.earning.net_usd).toFixed(2)}{" "}
                                      <span className="text-xs font-normal text-slate-400">
                                        ({row.earning.state})
                                      </span>
                                    </span>
                                  ) : (
                                    <span className="text-slate-400">—</span>
                                  )}
                                </td>
                                <td className="hidden px-4 py-3 text-slate-500 md:table-cell">
                                  {new Date(row.created_at).toLocaleDateString()}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table></div>
                        {regLoading ? (
                          <div className="p-4"><ListSkeleton rows={3} /></div>
                        ) : null}
                        {!regLoading && registrations.length === 0 && !regError ? (
                          <p className="p-8 text-center text-sm text-slate-500">
                            No registrations for this PPR campaign yet. Share tracked
                            signup links for this campaign.
                          </p>
                        ) : null}
                      </div>
                    </>
                  ) : (
                    <p className="mt-4 text-sm text-slate-500">
                      Select a PPR campaign above to see its registrations.
                    </p>
                  )}
                </>
              )}
            </section>
          ) : null}
        </>
      ) : null}
    </>
  );
}

function StatusBadge({ status }: { status: string }) {
  const tones: Record<string, string> = {
    pending_verification: "bg-amber-50 text-amber-800",
    verified: "bg-emerald-50 text-emerald-800",
    rejected: "bg-red-50 text-red-700",
  };
  const label = status.replace(/_/g, " ");

  return (
    <span
      className={`rounded-full px-2 py-0.5 text-xs font-semibold capitalize ${
        tones[status] ?? "bg-slate-100 text-slate-600"
      }`}
    >
      {label}
    </span>
  );
}
