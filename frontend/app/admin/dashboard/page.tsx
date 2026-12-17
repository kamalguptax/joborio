"use client";

import ClickGeoPanel from "@/components/admin/ClickGeoPanel";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import {
  adminOverview,
  type AdminOpsCampaignType,
  type AdminOpsRange,
  type AdminOpsSnapshot,
  type AdminOverview,
} from "@/lib/api/admin";
import {
  AdminAlert,
  AdminLinkButton,
  AdminSelect,
} from "@/components/admin/admin-ui";
import { PageSkeleton } from "@/components/ui/Skeleton";
import { adminPath } from "@/lib/adminNav";
import { adminUserPath } from "@/lib/staticExport";
import { formatMoney } from "@/lib/money";
import {
  AdminBarList,
  AdminLineChart,
  AdminSparkline,
  AdminStackBar,
  CHART_CARD,
  CHART_TITLE,
  ChartLegend,
  CLICK_COLOR,
  CONV_COLOR,
  BAD_COLOR,
  WARN_COLOR,
  type ChartSeries,
} from "@/components/admin/charts";

const RANGE_OPTIONS: Array<{ id: AdminOpsRange; label: string }> = [
  { id: "today", label: "Today" },
  { id: "yesterday", label: "Yesterday" },
  { id: "week", label: "1 week" },
  { id: "month", label: "1 month" },
  { id: "custom", label: "Custom" },
];

const CAMPAIGN_OPTIONS: Array<{ id: AdminOpsCampaignType; label: string }> = [
  { id: "all", label: "All" },
  { id: "ppc", label: "PPC" },
  { id: "ppr", label: "PPR" },
  { id: "job", label: "Jobs" },
  { id: "other", label: "Other" },
];

function fmt(n: number) {
  return Number(n || 0).toLocaleString();
}

function money(n: number | null | undefined) {
  if (n == null || Number.isNaN(Number(n))) return "—";
  return formatMoney(Number(n), "USD", Number(n) >= 100 ? 0 : 2);
}

function Kpi({
  label,
  value,
  hint,
  href,
  hero,
  sm,
  tone,
  spark,
  color,
}: {
  label: string;
  value: string | number;
  hint?: string;
  href: string;
  hero?: boolean;
  sm?: boolean;
  tone?: "bad" | "warn";
  spark?: number[];
  color?: string;
}) {
  const toneClass =
    tone === "bad"
      ? "border-[#4a1c24] bg-[linear-gradient(180deg,#1a0a0e,#15141e)] hover:border-[#6b2430]"
      : tone === "warn"
        ? "border-[#3a3212] bg-[linear-gradient(180deg,#161206,#15141e)] hover:border-[#5a4a18]"
        : hero
          ? "border-[#3a2412] bg-[linear-gradient(180deg,#160d06,#15141e)] hover:border-[#34324a]"
          : "border-[#2a2839] bg-[#15141e] hover:border-[#34324a]";

  return (
    <Link
      href={adminPath(href)}
      className={`flex flex-col gap-0.5 rounded-xl border px-3.5 pb-2.5 pt-3 text-left transition hover:bg-[#1c1b27] ${toneClass}`}
    >
      <span className="truncate text-[12.5px] font-medium text-[#b4b2c6]">{label}</span>
      <span
        className={`font-[family-name:var(--font-admin-display)] font-semibold tabular-nums tracking-tight ${
          tone === "bad" ? "text-[#ff8a96]" : "text-[#f4f3fa]"
        } ${sm ? "text-[22px]" : "text-[24px]"}`}
      >
        {value}
      </span>
      <span className="truncate text-[11.5px] text-[#8e8ca3]">{hint || "\u00a0"}</span>
      <div className="mt-1.5">
        <AdminSparkline values={spark ?? []} color={color} height={38} />
      </div>
    </Link>
  );
}

type DayPoint = { date: string; label: string; clicks: number; conversions: number };

function buildEmptyDays(period = 30): DayPoint[] {
  const out: DayPoint[] = [];
  const now = new Date();
  for (let i = period - 1; i >= 0; i--) {
    const d = new Date(now);
    d.setHours(12, 0, 0, 0);
    d.setDate(d.getDate() - i);
    out.push({
      date: d.toISOString().slice(0, 10),
      label: d.toLocaleDateString(undefined, { day: "2-digit", month: "short" }),
      clicks: 0,
      conversions: 0,
    });
  }
  return out;
}

const CLICK_CONV_SERIES: ChartSeries[] = [
  { key: "clicks", name: "Clicks", color: CLICK_COLOR, axis: "left" },
  { key: "conversions", name: "Conv.", color: CONV_COLOR, axis: "right" },
];

function toneDot(tone: string) {
  if (tone === "good") return "#3ee08f";
  if (tone === "bad") return "#e5484d";
  if (tone === "warn") return "#f2c94c";
  return "#6664a8";
}

import DashboardHero from "@/components/admin/DashboardHero";

export default function AdminDashboardPage() {
  const [data, setData] = useState<AdminOverview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [range, setRange] = useState<AdminOpsRange>("month");
  const [campaignType, setCampaignType] = useState<AdminOpsCampaignType>("all");
  const [customFrom, setCustomFrom] = useState("");
  const [customTo, setCustomTo] = useState("");

  useEffect(() => {
    if (range === "custom" && (!customFrom || !customTo)) {
      return;
    }
    let cancelled = false;
    setLoading(true);
    setError(null);
    adminOverview({
      range,
      campaign_type: campaignType,
      date_from: range === "custom" ? customFrom : undefined,
      date_to: range === "custom" ? customTo : undefined,
    })
      .then((res) => {
        if (!cancelled) setData(res);
      })
      .catch(() => {
        if (!cancelled) setError("Failed to load overview");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [range, campaignType, customFrom, customTo]);

  const ops: AdminOpsSnapshot | null = data?.ops ?? null;
  const c = data?.counts ?? {};
  const periodLabel =
    ops?.period_label ??
    data?.filters?.label ??
    (ops?.period_days ? `Last ${ops.period_days} days` : "Last 30 days");

  const chartDays = useMemo(() => {
    const fromOps = ops?.days ?? [];
    if (fromOps.length > 0) return fromOps;

    const base = buildEmptyDays(ops?.period_days ?? 30);
    const byDate = new Map(base.map((d) => [d.date, { ...d }]));
    for (const row of data?.recent_clicks ?? []) {
      const raw = String(row.created_at ?? "");
      const key = raw.slice(0, 10);
      const bucket = byDate.get(key);
      if (!bucket) continue;
      bucket.clicks += 1;
    }
    for (const row of data?.recent_signups ?? []) {
      const key = String(row.created_at ?? "").slice(0, 10);
      const bucket = byDate.get(key);
      if (!bucket) continue;
      bucket.conversions += 1;
    }
    return Array.from(byDate.values());
  }, [ops, data]);

  const k = useMemo(() => {
    const o = ops?.kpis;
    if (o) {
      return {
        clicks: o.clicks ?? 0,
        unique_clicks: o.unique_clicks ?? 0,
        duplicate_clicks: o.duplicate_clicks ?? 0,
        unique_pct: o.unique_pct ?? 0,
        raw_conversions: o.raw_conversions ?? 0,
        approved: o.approved ?? 0,
        pending: o.pending ?? 0,
        pending_amount: o.pending_amount ?? 0,
        rejected: o.rejected ?? 0,
        spam_traffic: o.spam_traffic ?? 0,
        quality_pct: o.quality_pct ?? 0,
        advertiser_billable: o.advertiser_billable ?? 0,
        platform_commission: o.platform_commission ?? 0,
        creator_pool: o.creator_pool ?? 0,
        pending_payouts: o.pending_payouts ?? 0,
        completed_payouts: o.completed_payouts ?? 0,
        cost_per_approved: o.cost_per_approved ?? null,
      };
    }

    const dayClicks = chartDays.reduce((s, d) => s + d.clicks, 0);
    const dayConv = chartDays.reduce((s, d) => s + d.conversions, 0);
    const counted = Number(c.clicks_counted ?? 0);
    const events = Number(c.attribution_events ?? 0);
    const ppr = Number(c.ppr_registrations ?? 0);
    const ppa = Number(c.ppa_applications ?? 0);
    const clicksResolved = dayClicks > 0 ? dayClicks : counted > 0 ? counted : events;
    const unique = clicksResolved;
    const raw = dayConv > 0 ? dayConv : ppr + ppa;

    return {
      clicks: clicksResolved,
      unique_clicks: unique,
      duplicate_clicks: Number(c.clicks_duplicate ?? 0),
      unique_pct:
        clicksResolved > 0 ? Math.round((unique / clicksResolved) * 100) : 0,
      raw_conversions: raw,
      approved: 0,
      pending: 0,
      pending_amount: 0,
      rejected: 0,
      spam_traffic: Number(c.fraud_open ?? 0),
      quality_pct: 0,
      advertiser_billable: 0,
      platform_commission: 0,
      creator_pool: 0,
      pending_payouts: 0,
      completed_payouts: 0,
      cost_per_approved: null,
    };
  }, [ops, chartDays, c]);

  // Per-day numbers for each KPI card sparkline (backend `kpi_days`,
  // falling back to the clicks/conversions series when it is missing).
  const spark = useMemo(() => {
    const rows = ops?.kpi_days ?? [];
    const pick = (key: string, fallback?: (d: DayPoint) => number) =>
      rows.length > 0
        ? rows.map((r) => Number(r[key] ?? 0))
        : fallback
          ? chartDays.map(fallback)
          : [];
    return {
      clicks: pick("clicks", (d) => d.clicks),
      unique_clicks: pick("unique_clicks", (d) => d.clicks),
      duplicate_clicks: pick("duplicate_clicks"),
      raw_conversions: pick("raw_conversions", (d) => d.conversions),
      approved: pick("approved"),
      advertiser_billable: pick("advertiser_billable"),
      platform_commission: pick("platform_commission"),
      spam_traffic: pick("spam_traffic"),
      pending_amount: pick("pending_amount"),
      rejected: pick("rejected"),
      creator_pool: pick("creator_pool"),
      pending_payouts: pick("pending_payouts"),
      completed_payouts: pick("completed_payouts"),
      cost_per_approved: pick("cost_per_approved"),
    };
  }, [ops, chartDays]);

  if (error && !data) {
    return <AdminAlert tone="error">{error}</AdminAlert>;
  }

  if (!data && loading) {
    return <PageSkeleton />;
  }

  if (!data) {
    return <PageSkeleton />;
  }

  const tz = ops?.timezone?.replace("_", " ") ?? "UTC";
  const feeds = data.syndication_feeds ?? [];
  const campaignLabel =
    CAMPAIGN_OPTIONS.find((o) => o.id === campaignType)?.label ?? "All";

  return (
    <>
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-[family-name:var(--font-admin-display)] text-[22px] font-semibold tracking-tight text-[#f4f3fa]">
            Operations overview
          </h1>
          <p className="mt-1 text-[13px] text-[#b4b2c6]">
            {periodLabel}
            {campaignType !== "all" ? ` · ${campaignLabel}` : ""}
            {" · "}reporting timezone {tz}
            {loading ? " · updating…" : ""}
          </p>
        </div>
        <div className="ml-auto flex flex-wrap items-end justify-end gap-2.5">
          <label className="flex min-w-[8.5rem] flex-col gap-1">
            <span className="text-[11.5px] font-medium uppercase tracking-wide text-[#8e8ca3]">
              Date
            </span>
            <AdminSelect
              value={range}
              onChange={(e) => {
                const next = e.target.value as AdminOpsRange;
                if (next === "custom" && (!customFrom || !customTo)) {
                  const to = new Date();
                  const from = new Date();
                  from.setDate(from.getDate() - 29);
                  const iso = (d: Date) => d.toISOString().slice(0, 10);
                  setCustomFrom(iso(from));
                  setCustomTo(iso(to));
                }
                setRange(next);
              }}
              className="w-auto min-w-[8.5rem] py-2 pl-3 pr-8 text-[12.5px]"
              aria-label="Date range"
            >
              {RANGE_OPTIONS.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.label}
                </option>
              ))}
            </AdminSelect>
          </label>
          <label className="flex min-w-[8.5rem] flex-col gap-1">
            <span className="text-[11.5px] font-medium uppercase tracking-wide text-[#8e8ca3]">
              Campaign
            </span>
            <AdminSelect
              value={campaignType}
              onChange={(e) =>
                setCampaignType(e.target.value as AdminOpsCampaignType)
              }
              className="w-auto min-w-[8.5rem] py-2 pl-3 pr-8 text-[12.5px]"
              aria-label="Campaign type"
            >
              {CAMPAIGN_OPTIONS.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.label}
                </option>
              ))}
            </AdminSelect>
          </label>
          {range === "custom" ? (
            <div className="flex flex-wrap items-end gap-2">
              <label className="flex flex-col gap-1 text-[12px] text-[#b4b2c6]">
                <span className="text-[11.5px] font-medium uppercase tracking-wide text-[#8e8ca3]">
                  From
                </span>
                <input
                  type="date"
                  value={customFrom}
                  onChange={(e) => setCustomFrom(e.target.value)}
                  className="rounded-[10px] border border-[#34324a] bg-[#0f0e16] px-3 py-2 text-[12.5px] text-[#f4f3fa]"
                />
              </label>
              <label className="flex flex-col gap-1 text-[12px] text-[#b4b2c6]">
                <span className="text-[11.5px] font-medium uppercase tracking-wide text-[#8e8ca3]">
                  To
                </span>
                <input
                  type="date"
                  value={customTo}
                  onChange={(e) => setCustomTo(e.target.value)}
                  className="rounded-[10px] border border-[#34324a] bg-[#0f0e16] px-3 py-2 text-[12.5px] text-[#f4f3fa]"
                />
              </label>
            </div>
          ) : null}
          <div className="flex flex-wrap gap-2 self-end">
            <AdminLinkButton href={adminPath("/admin/client-api")}>
              Add client API link
            </AdminLinkButton>
            <AdminLinkButton
              href={adminPath("/admin/users/?roles=admin,sub_admin")}
              variant="primary"
            >
              Users
            </AdminLinkButton>
          </div>
        </div>
      </div>

      {error ? (
        <p className="mb-4 text-[12.5px] text-[#ff8a96]">{error}</p>
      ) : null}

      <DashboardHero
        counts={c as unknown as Record<string, number>}
        billable={k.advertiser_billable}
        quality={k.quality_pct}
        approved={k.approved}
        days={chartDays}
        attention={ops?.attention ?? []}
      />

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
        <Kpi
          spark={spark.clicks}
          color={CLICK_COLOR}
          label="Total clicks"
          value={fmt(k.clicks)}
          hint="all tracked links"
          href="/admin/activity/?panel=conversions"
          hero
        />
        <Kpi
          spark={spark.unique_clicks}
          color={CLICK_COLOR}
          label="Unique clicks"
          value={fmt(k.unique_clicks)}
          hint={`${k.unique_pct}% of clicks`}
          href="/admin/activity/?panel=conversions"
        />
        <Kpi
          spark={spark.duplicate_clicks}
          color={WARN_COLOR}
          label="Duplicate clicks"
          value={fmt(k.duplicate_clicks)}
          hint="repeat clicks (dedup)"
          href="/admin/activity/?panel=conversions"
        />
        <Kpi
          spark={spark.raw_conversions}
          color={CONV_COLOR}
          label="Raw conversions"
          value={fmt(k.raw_conversions)}
          hint="before validation"
          href="/admin/activity/?panel=conversions"
        />
        <Kpi
          spark={spark.approved}
          color={CONV_COLOR}
          label="Approved"
          value={fmt(k.approved)}
          hint={`${k.quality_pct}% quality`}
          href="/admin/activity/?panel=conversions"
        />
        <Kpi
          spark={spark.advertiser_billable}
          color={CONV_COLOR}
          label="Advertiser billable"
          value={money(k.advertiser_billable)}
          hint="approved only"
          href="/admin/campaign-earnings"
          hero
        />
        <Kpi
          spark={spark.platform_commission}
          color={CLICK_COLOR}
          label="Upclift commission"
          value={money(k.platform_commission)}
          hint={`${ops?.commission_percent ?? 30}% default`}
          href="/admin/ledger"
        />
        <Kpi
          spark={spark.spam_traffic}
          color={BAD_COLOR}
          label="Spam traffic"
          value={fmt(k.spam_traffic)}
          hint="dedup, self-click, velocity…"
          href="/admin/fraud#spam-traffic"
          tone="bad"
        />
        <Kpi
          spark={spark.pending_amount}
          color={WARN_COLOR}
          label="Pending amount"
          value={money(k.pending_amount)}
          hint={`${fmt(k.pending)} awaiting decision`}
          href="/admin/activity/?panel=conversions"
          tone="warn"
        />
        <Kpi
          spark={spark.rejected}
          color={BAD_COLOR}
          label="Rejected"
          value={fmt(k.rejected)}
          hint="with reasons"
          href="/admin/fraud"
        />
        <Kpi
          spark={spark.creator_pool}
          color={CLICK_COLOR}
          label="Creator-side pool"
          value={money(k.creator_pool)}
          hint={`${ops?.creator_percent ?? 70}% default`}
          href="/admin/payouts"
        />
        <Kpi
          spark={spark.pending_payouts}
          color={WARN_COLOR}
          label="Pending payouts"
          value={money(k.pending_payouts)}
          hint="approved, not paid"
          href="/admin/payouts"
        />
        <Kpi
          spark={spark.completed_payouts}
          color={CONV_COLOR}
          label="Completed payouts"
          value={money(k.completed_payouts)}
          hint="in this range"
          href="/admin/withdrawals"
        />
        <Kpi
          spark={spark.cost_per_approved}
          color={CLICK_COLOR}
          label="Cost per approved"
          value={
            k.cost_per_approved != null ? money(k.cost_per_approved) : "—"
          }
          hint="advertiser side"
          href="/admin/reports"
        />
      </div>

      <div className="mt-5 grid gap-4 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <section className={CHART_CARD}>
          <h3 className={`${CHART_TITLE} mb-4 flex flex-wrap items-center gap-3`}>
            Clicks and conversions
            <ChartLegend
              items={[
                { name: "Clicks (left)", color: CLICK_COLOR },
                { name: "Conversions (right)", color: CONV_COLOR },
              ]}
            />
          </h3>
          <AdminLineChart
            points={chartDays}
            series={CLICK_CONV_SERIES}
            height={340}
            emptyText="No click / conversion activity in this range yet"
          />
        </section>

        <section className={CHART_CARD}>
          <div className="mb-3 flex items-center justify-between gap-2">
            <h3 className={CHART_TITLE}>Conversion status</h3>
            <Link
              href={adminPath("/admin/activity")}
              className="text-[12px] font-medium text-[#aeabe8] hover:underline"
            >
              Open
            </Link>
          </div>
          <AdminStackBar
            parts={[
              { label: `Approved ${k.approved}`, value: k.approved, color: CONV_COLOR },
              { label: `Pending ${k.pending}`, value: k.pending, color: WARN_COLOR },
              { label: `Rejected ${k.rejected}`, value: k.rejected, color: BAD_COLOR },
            ]}
          />
          <h3 className={`${CHART_TITLE} mb-3 mt-6`}>Billable by category</h3>
          <AdminBarList
            rows={(ops?.by_category ?? []).map((r) => [r.label, r.amount])}
            format={(v) => money(v)}
          />
        </section>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <section className={CHART_CARD}>
          <div className="mb-2.5 flex items-center justify-between gap-2">
            <h3 className="font-[family-name:var(--font-admin-display)] text-[13px] font-semibold text-[#f4f3fa]">
              Top 10 creators by earning
            </h3>
            <Link
              href={adminPath("/admin/users/?role=creator")}
              className="text-[12px] font-medium text-[#aeabe8] hover:underline"
            >
              All
            </Link>
          </div>
          {(ops?.top_earners ?? []).length === 0 ? (
            <p className="text-[13px] text-[#8e8ca3]">No data in this range.</p>
          ) : (
            <ol className="flex flex-col gap-1.5">
              {(ops?.top_earners ?? []).slice(0, 10).map((r, i) => {
                const rank = r.rank ?? i + 1;
                const label = r.handle
                  ? `@${r.handle}`
                  : r.name || (r.user_id ? `User #${r.user_id}` : "Creator");
                const href = r.user_id
                  ? adminUserPath(r.user_id, "payouts")
                  : adminPath("/admin/users/?role=creator");
                return (
                  <li key={`${r.creator_id ?? r.handle}-${rank}`}>
                    <Link
                      href={href}
                      className="flex items-center gap-2 rounded-md px-1 py-1 hover:bg-[#1c1b27]"
                    >
                      <span
                        className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-bold tabular-nums ${
                          rank === 1
                            ? "bg-amber-500/20 text-amber-200"
                            : rank === 2
                              ? "bg-slate-300/15 text-slate-200"
                              : rank === 3
                                ? "bg-orange-500/15 text-orange-200"
                                : "bg-white/5 text-[#b4b2c6]"
                        }`}
                      >
                        {rank}
                      </span>
                      <span className="min-w-0 flex-1 truncate text-[13px] text-[#f4f3fa]">
                        {label}
                        {r.name && r.handle ? (
                          <span className="ml-1 text-[11px] text-[#8e8ca3]">
                            {r.name}
                          </span>
                        ) : null}
                      </span>
                      <span className="shrink-0 text-right text-[12px] font-semibold tabular-nums text-emerald-300">
                        {money(r.amount)}
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ol>
          )}
          <h3 className="mb-2.5 mt-3.5 font-[family-name:var(--font-admin-display)] text-[13px] font-semibold text-[#f4f3fa]">
            Who gets what
          </h3>
          <AdminStackBar
            parts={[
              {
                label: `Upclift ${ops?.commission_percent ?? 30}%`,
                value: ops?.commission_percent ?? 30,
                color: "#6664a8",
              },
              {
                label: `Creator-side ${ops?.creator_percent ?? 70}% (publisher and members come out of this)`,
                value: ops?.creator_percent ?? 70,
                color: "#aeabe8",
              },
            ]}
          />
        </section>

        <section className={CHART_CARD}>
          <div className="mb-2.5 flex items-center justify-between gap-2">
            <h3 className="font-[family-name:var(--font-admin-display)] text-[13px] font-semibold text-[#f4f3fa]">
              Client data feeds
            </h3>
            <Link
              href={adminPath("/admin/client-api")}
              className="text-[12px] font-medium text-[#aeabe8] hover:underline"
            >
              Manage
            </Link>
          </div>
          <div>
            {feeds.length === 0 ? (
              <p className="text-[13px] text-[#8e8ca3]">
                No client API links yet. Add one to pull brand conversions.
              </p>
            ) : (
              feeds.slice(0, 6).map((f) => {
                const failing = Boolean(f.last_error);
                const status = failing
                  ? "failing"
                  : f.is_active
                    ? "active"
                    : "paused";
                const last = f.last_fetched_at
                  ? new Date(f.last_fetched_at).toLocaleString(undefined, {
                      month: "short",
                      day: "numeric",
                      hour: "2-digit",
                      minute: "2-digit",
                    })
                  : "never";
                return (
                  <Link
                    key={f.id}
                    href={adminPath("/admin/client-api")}
                    className="flex w-full items-center gap-2.5 border-t border-[#2a2839] py-2 text-left first:border-t-0 hover:bg-[#1c1b27]"
                  >
                    <span
                      className="h-1.5 w-1.5 shrink-0 rounded-full"
                      style={{
                        background: failing
                          ? "#e5484d"
                          : f.is_active
                            ? "#3ee08f"
                            : "#8e8ca3",
                      }}
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[13px] text-[#f4f3fa]">
                        {f.name}
                      </span>
                      <span className="block truncate text-[11px] text-[#8e8ca3]">
                        {f.format || "feed"} · last {last}
                      </span>
                    </span>
                    <span
                      className={`rounded px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wide ${
                        failing
                          ? "bg-[#2a1216] text-[#e5484d]"
                          : f.is_active
                            ? "bg-[#0f2318] text-[#3ee08f]"
                            : "bg-[#232231] text-[#8e8ca3]"
                      }`}
                    >
                      {status}
                    </span>
                  </Link>
                );
              })
            )}
          </div>
          <h3 className="mb-2 mt-3.5 font-[family-name:var(--font-admin-display)] text-[13px] font-semibold text-[#f4f3fa]">
            Latest client report
          </h3>
          <p className="m-0 text-[13px] text-[#8e8ca3]">
            No client report matched yet. Use Client API links or Conversions to
            review tracked traffic.
          </p>
        </section>
      </div>

      <section className={`mt-4 ${CHART_CARD}`}>
        <h3 className="mb-2.5 font-[family-name:var(--font-admin-display)] text-[13px] font-semibold text-[#f4f3fa]">
          Everything in the network
        </h3>
        <div className="flex flex-wrap gap-2">
          {[
            ["Brands", c.employers ?? 0, "/admin/brands"],
            ["Campaigns", c.programs ?? 0, "/admin/campaigns"],
            ["Creators", c.creators ?? 0, "/admin/users/?role=creator"],
            ["Publishers", c.publishers ?? 0, "/admin/publishers"],
            ["Tracking links", c.tracked_websites ?? 0, "/admin/website-tracking"],
            ["Job listings", c.listings_active ?? 0, "/admin/listings"],
            ["API links", c.syndication_feeds_total ?? feeds.length, "/admin/client-api"],
            ["XML jobs", c.syndication_jobs ?? 0, "/admin/jobs"],
          ].map(([label, value, href]) => (
            <Link
              key={String(label)}
              href={adminPath(String(href))}
              className="flex items-baseline gap-1.5 rounded-lg border border-[#2a2839] bg-[#15141e] px-2.5 py-1.5 hover:bg-[#1c1b27]"
            >
              <b className="font-[family-name:var(--font-admin-display)] text-[14px] font-semibold tabular-nums text-[#f4f3fa]">
                {fmt(Number(value))}
              </b>
              <span className="text-[12px] text-[#b4b2c6]">{label}</span>
            </Link>
          ))}
        </div>
      </section>
      <div className="mt-8">
        <ClickGeoPanel role="all" />
      </div>
    </>
  );
}
