"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import {
  adminOverview,
  type AdminOpsCampaignType,
  type AdminOpsRange,
  type AdminOpsSnapshot,
  type AdminOverview,
} from "@/lib/api/admin";
import { AdminAlert, AdminLinkButton } from "@/components/admin/admin-ui";
import { PageSkeleton } from "@/components/ui/Skeleton";
import { adminPath } from "@/lib/adminNav";
import { adminUserPath } from "@/lib/staticExport";
import { formatMoney } from "@/lib/money";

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

function filterChipClass(active: boolean) {
  return active
    ? "border-[#2a7de1] bg-[#122033] text-[#ecf0f5]"
    : "border-[#24303f] bg-[#070d15] text-[#98a6b8] hover:border-[#2a7de1]/hover:text-[#ecf0f5]";
}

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
}: {
  label: string;
  value: string | number;
  hint?: string;
  href: string;
  hero?: boolean;
  sm?: boolean;
  tone?: "bad" | "warn";
}) {
  const toneClass =
    tone === "bad"
      ? "border-[#4a1c24] bg-[linear-gradient(180deg,#1a0a0e,#070d15)] hover:border-[#6b2430]"
      : tone === "warn"
        ? "border-[#3a3212] bg-[linear-gradient(180deg,#161206,#070d15)] hover:border-[#5a4a18]"
        : hero
          ? "border-[#3a2412] bg-[linear-gradient(180deg,#160d06,#070d15)] hover:border-[#24303f]"
          : "border-[#182433] bg-[#070d15] hover:border-[#24303f]";

  return (
    <Link
      href={adminPath(href)}
      className={`flex flex-col gap-0.5 rounded-lg border px-3 py-2.5 text-left transition hover:bg-[#0b131d] ${toneClass}`}
    >
      <span className="text-[11.5px] text-[#98a6b8]">{label}</span>
      <span
        className={`font-[family-name:var(--font-admin-display)] font-semibold tabular-nums tracking-tight ${
          tone === "bad" ? "text-[#ff8a96]" : "text-[#ecf0f5]"
        } ${sm ? "text-[17px]" : "text-[22px]"}`}
      >
        {value}
      </span>
      <span className="text-[11px] text-[#7b8899]">{hint || "\u00a0"}</span>
    </Link>
  );
}

function HBar({
  rows,
  format = (v) => String(v),
}: {
  rows: Array<[string, number]>;
  format?: (v: number) => string;
}) {
  const max = Math.max(...rows.map((r) => r[1]), 1);
  if (rows.length === 0) {
    return <p className="text-[13px] text-[#7b8899]">No data in this range.</p>;
  }
  return (
    <div className="flex flex-col gap-2">
      {rows.map(([label, value]) => (
        <div key={label} className="flex items-center gap-2">
          <span
            className="w-24 shrink-0 truncate text-[13px] text-[#98a6b8]"
            title={label}
          >
            {label}
          </span>
          <span className="h-2 flex-1 overflow-hidden rounded bg-[#101925]">
            <i
              className="block h-full bg-[#2a7de1]"
              style={{ width: `${(value / max) * 100}%` }}
            />
          </span>
          <span className="w-[70px] shrink-0 text-right text-[12px] tabular-nums text-[#ecf0f5]">
            {format(value)}
          </span>
        </div>
      ))}
    </div>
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

function tickIndexes(n: number, count = 7): number[] {
  if (n <= 1) return [0];
  const out: number[] = [];
  for (let i = 0; i < count; i++) {
    out.push(Math.round((i / (count - 1)) * (n - 1)));
  }
  return [...new Set(out)];
}

const CLICK_COLOR = "#f0b429";
const CONV_COLOR = "#3dd68c";

function LineChart({ days }: { days: DayPoint[] }) {
  const [hover, setHover] = useState<number | null>(null);
  const series = days.length > 0 ? days : buildEmptyDays(30);
  const W = 720;
  const H = 240;
  const pl = 48;
  const pr = 44;
  const pt = 18;
  const pb = 26;
  const n = series.length;
  const maxC = Math.max(...series.map((d) => d.clicks), 1);
  const maxV = Math.max(...series.map((d) => d.conversions), 1);
  const nice = (v: number, steps: number) => {
    const x = Math.max(v, 1) / steps;
    const p = 10 ** Math.floor(Math.log10(x));
    const m = x / p;
    const s = (m <= 1 ? 1 : m <= 2 ? 2 : m <= 5 ? 5 : 10) * p;
    return Math.max(1, s) * steps;
  };
  const mc = nice(maxC, 4);
  const mv = nice(maxV, 4);
  const X = (i: number) =>
    pl + (n > 1 ? (i / (n - 1)) * (W - pl - pr) : 0.5 * (W - pl - pr));
  const Yc = (v: number) => H - pb - (v / mc) * (H - pb - pt);
  const Yv = (v: number) => H - pb - (v / mv) * (H - pb - pt);
  const pc = series
    .map((d, i) => `${X(i).toFixed(1)},${Yc(d.clicks).toFixed(1)}`)
    .join(" ");
  const pv = series
    .map((d, i) => `${X(i).toFixed(1)},${Yv(d.conversions).toFixed(1)}`)
    .join(" ");
  const hasSignal = series.some((d) => d.clicks > 0 || d.conversions > 0);
  const active = hover != null && series[hover] ? hover : null;
  const tip = active != null ? series[active] : null;
  const tipX = active != null ? X(active) : 0;
  const tipLeftPct = Math.min(78, Math.max(8, (tipX / W) * 100));

  const grid = [0, 1, 2, 3, 4].map((i) => {
    const y = H - pb - (i / 4) * (H - pb - pt);
    return (
      <g key={i}>
        <line
          x1={pl}
          x2={W - pr}
          y1={y}
          y2={y}
          stroke="#182433"
          strokeDasharray={i === 0 ? undefined : "3 4"}
        />
        <text x={pl - 6} y={y + 3} textAnchor="end" fill="#98a6b8" fontSize="10">
          {fmt(Math.round((mc * i) / 4))}
        </text>
        <text x={W - pr + 6} y={y + 3} fill={CONV_COLOR} fontSize="10">
          {fmt(Math.round((mv * i) / 4))}
        </text>
      </g>
    );
  });
  const labs = tickIndexes(n, 7)
    .filter((i) => series[i])
    .map((i) => (
      <text
        key={i}
        x={X(i)}
        y={H - 8}
        textAnchor={
          i === 0 && n > 1 ? "start" : i === n - 1 && n > 1 ? "end" : "middle"
        }
        fill="#98a6b8"
        fontSize="10"
      >
        {series[i].label}
      </text>
    ));

  return (
    <div className="relative w-full" onMouseLeave={() => setHover(null)}>
      <svg
        className="block h-auto min-h-[200px] w-full"
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label="Clicks and conversions per day"
      >
        {grid}
        {n > 1 ? (
          <polygon
            points={`${pl},${H - pb} ${pc} ${X(n - 1)},${H - pb}`}
            fill={CLICK_COLOR}
            opacity={0.1}
          />
        ) : null}
        <polyline
          points={pc}
          fill="none"
          stroke={CLICK_COLOR}
          strokeWidth="2.2"
          strokeLinejoin="round"
          strokeLinecap="round"
        />
        <polyline
          points={pv}
          fill="none"
          stroke={CONV_COLOR}
          strokeWidth="2.4"
          strokeLinejoin="round"
          strokeLinecap="round"
        />
        {series.map((d, i) => (
          <g key={d.date} opacity={active == null || active === i ? 1 : 0.35}>
            <circle
              cx={X(i)}
              cy={Yc(d.clicks)}
              r={active === i ? 5 : 2.5}
              fill={CLICK_COLOR}
              stroke="#070d15"
              strokeWidth={active === i ? 2 : 1}
            />
            <circle
              cx={X(i)}
              cy={Yv(d.conversions)}
              r={active === i ? 5 : 2.5}
              fill={CONV_COLOR}
              stroke="#070d15"
              strokeWidth={active === i ? 2 : 1}
            />
          </g>
        ))}
        {active != null && tip ? (
          <line
            x1={X(active)}
            x2={X(active)}
            y1={pt}
            y2={H - pb}
            stroke="#98a6b8"
            strokeDasharray="3 3"
            opacity={0.55}
          />
        ) : null}
        {labs}
        {series.map((d, i) => {
          const left = n > 1 ? X(Math.max(0, i - 0.5)) : pl;
          const right = n > 1 ? X(Math.min(n - 1, i + 0.5)) : W - pr;
          return (
            <rect
              key={`hit-${d.date}`}
              x={left}
              y={pt}
              width={Math.max(8, right - left)}
              height={H - pb - pt}
              fill="transparent"
              onMouseEnter={() => setHover(i)}
              onFocus={() => setHover(i)}
              style={{ cursor: "crosshair" }}
            />
          );
        })}
      </svg>
      {tip ? (
        <div
          className="pointer-events-none absolute top-2 z-10 min-w-[132px] rounded-lg border border-[#24303f] bg-[#0b131d]/95 px-2.5 py-2 shadow-lg backdrop-blur-sm"
          style={{ left: `${tipLeftPct}%`, transform: "translateX(-50%)" }}
        >
          <p className="text-[11px] font-medium text-[#98a6b8]">{tip.label}</p>
          <p className="mt-1 flex items-center justify-between gap-3 text-[12.5px] tabular-nums text-[#ecf0f5]">
            <span className="inline-flex items-center gap-1.5">
              <i
                className="inline-block h-2 w-2 rounded-full"
                style={{ background: CLICK_COLOR }}
              />
              Clicks
            </span>
            <strong>{fmt(tip.clicks)}</strong>
          </p>
          <p className="mt-0.5 flex items-center justify-between gap-3 text-[12.5px] tabular-nums text-[#ecf0f5]">
            <span className="inline-flex items-center gap-1.5">
              <i
                className="inline-block h-2 w-2 rounded-full"
                style={{ background: CONV_COLOR }}
              />
              Conv.
            </span>
            <strong>{fmt(tip.conversions)}</strong>
          </p>
        </div>
      ) : null}
      {!hasSignal ? (
        <p className="pointer-events-none absolute inset-0 flex items-center justify-center text-[13px] text-[#7b8899]">
          No click / conversion activity in this range yet
        </p>
      ) : null}
    </div>
  );
}

function toneDot(tone: string) {
  if (tone === "good") return "#3dd68c";
  if (tone === "bad") return "#ff5d6c";
  if (tone === "warn") return "#f2c94c";
  return "#2a7de1";
}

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

  const statusTotal = useMemo(
    () => Math.max(1, k.approved + k.pending + k.rejected),
    [k],
  );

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
          <h1 className="font-[family-name:var(--font-admin-display)] text-[22px] font-semibold tracking-tight text-[#ecf0f5]">
            Operations overview
          </h1>
          <p className="mt-1 text-[13px] text-[#98a6b8]">
            {periodLabel}
            {campaignType !== "all" ? ` · ${campaignLabel}` : ""}
            {" · "}reporting timezone {tz}
            {loading ? " · updating…" : ""}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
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

      <div className="mb-4 flex flex-col gap-3 rounded-[10px] border border-[#182433] bg-[#070d15] p-3.5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="mr-1 text-[11.5px] font-medium uppercase tracking-wide text-[#7b8899]">
            Date
          </span>
          {RANGE_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => {
                if (opt.id === "custom" && (!customFrom || !customTo)) {
                  const to = new Date();
                  const from = new Date();
                  from.setDate(from.getDate() - 29);
                  const iso = (d: Date) => d.toISOString().slice(0, 10);
                  setCustomFrom(iso(from));
                  setCustomTo(iso(to));
                }
                setRange(opt.id);
              }}
              className={`rounded-md border px-2.5 py-1 text-[12.5px] font-medium transition ${filterChipClass(
                range === opt.id,
              )}`}
            >
              {opt.label}
            </button>
          ))}
          {range === "custom" ? (
            <div className="flex flex-wrap items-center gap-2">
              <label className="flex items-center gap-1.5 text-[12px] text-[#98a6b8]">
                From
                <input
                  type="date"
                  value={customFrom}
                  onChange={(e) => setCustomFrom(e.target.value)}
                  className="rounded-md border border-[#24303f] bg-[#0b131d] px-2 py-1 text-[12.5px] text-[#ecf0f5]"
                />
              </label>
              <label className="flex items-center gap-1.5 text-[12px] text-[#98a6b8]">
                To
                <input
                  type="date"
                  value={customTo}
                  onChange={(e) => setCustomTo(e.target.value)}
                  className="rounded-md border border-[#24303f] bg-[#0b131d] px-2 py-1 text-[12.5px] text-[#ecf0f5]"
                />
              </label>
            </div>
          ) : null}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="mr-1 text-[11.5px] font-medium uppercase tracking-wide text-[#7b8899]">
            Campaign
          </span>
          {CAMPAIGN_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setCampaignType(opt.id)}
              className={`rounded-md border px-2.5 py-1 text-[12.5px] font-medium transition ${filterChipClass(
                campaignType === opt.id,
              )}`}
            >
              {opt.label}
            </button>
          ))}
        </div>
        {error ? (
          <p className="text-[12.5px] text-[#ff8a96]">{error}</p>
        ) : null}
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        <Kpi
          label="Clicks"
          value={fmt(k.clicks)}
          hint="all tracked links"
          href="/admin/activity/?panel=creator_clicks"
          hero
        />
        <Kpi
          label="Unique clicks"
          value={fmt(k.unique_clicks)}
          hint={`${k.unique_pct}% of clicks`}
          href="/admin/activity/?panel=creator_clicks"
        />
        <Kpi
          label="Raw conversions"
          value={fmt(k.raw_conversions)}
          hint="before validation"
          href="/admin/activity/?panel=conversions"
        />
        <Kpi
          label="Approved"
          value={fmt(k.approved)}
          hint={`${k.quality_pct}% quality`}
          href="/admin/activity/?panel=signups"
        />
        <Kpi
          label="Advertiser billable"
          value={money(k.advertiser_billable)}
          hint="approved only"
          href="/admin/campaign-earnings"
          hero
        />
        <Kpi
          label="Upclift commission"
          value={money(k.platform_commission)}
          hint={`${ops?.commission_percent ?? 30}% default`}
          href="/admin/ledger"
        />
      </div>

      <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        <Kpi
          label="Spam traffic"
          value={fmt(k.spam_traffic)}
          hint="dedup, self-click, velocity…"
          href="/admin/fraud#spam-traffic"
          sm
          tone="bad"
        />
        <Kpi
          label="Pending amount"
          value={money(k.pending_amount)}
          hint={`${fmt(k.pending)} awaiting decision`}
          href="/admin/activity/?panel=conversions"
          sm
          tone="warn"
        />
        <Kpi
          label="Rejected"
          value={fmt(k.rejected)}
          hint="with reasons"
          href="/admin/fraud"
          sm
        />
        <Kpi
          label="Creator-side pool"
          value={money(k.creator_pool)}
          hint={`${ops?.creator_percent ?? 70}% default`}
          href="/admin/payouts"
          sm
        />
        <Kpi
          label="Pending payouts"
          value={money(k.pending_payouts)}
          hint="approved, not paid"
          href="/admin/payouts"
          sm
        />
        <Kpi
          label="Completed payouts"
          value={money(k.completed_payouts)}
          hint="in this range"
          href="/admin/withdrawals"
          sm
        />
        <Kpi
          label="Cost per approved"
          value={
            k.cost_per_approved != null ? money(k.cost_per_approved) : "—"
          }
          hint="advertiser side"
          href="/admin/reports"
          sm
        />
      </div>

      <div className="mt-4 grid gap-3 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <section className="rounded-[10px] border border-[#182433] bg-[#070d15] p-4 sm:p-5">
          <h3 className="mb-3 flex flex-wrap items-center gap-3 font-[family-name:var(--font-admin-display)] text-[15px] font-semibold text-[#ecf0f5]">
            Clicks and conversions
            <span className="flex flex-wrap gap-3 text-[12px] font-normal text-[#98a6b8]">
              <span className="inline-flex items-center gap-1.5">
                <b
                  className="inline-block h-2 w-2 rounded-full"
                  style={{ background: CLICK_COLOR }}
                />
                Clicks (left)
              </span>
              <span className="inline-flex items-center gap-1.5">
                <b
                  className="inline-block h-2 w-2 rounded-full"
                  style={{ background: CONV_COLOR }}
                />
                Conversions (right)
              </span>
            </span>
          </h3>
          <LineChart days={chartDays} />
        </section>

        <section className="rounded-[10px] border border-[#182433] bg-[#070d15] p-3.5">
          <div className="mb-2.5 flex items-center justify-between gap-2">
            <h3 className="font-[family-name:var(--font-admin-display)] text-[13px] font-semibold text-[#ecf0f5]">
              Conversion status
            </h3>
            <Link
              href={adminPath("/admin/activity")}
              className="text-[12px] font-medium text-[#8bb7ec] hover:underline"
            >
              Open
            </Link>
          </div>
          <div className="mb-2.5 flex h-3 gap-0.5 overflow-hidden rounded-md">
            <i
              className="block min-w-[2px] bg-[#3dd68c]"
              style={{
                width: `${(k.approved / statusTotal) * 100}%`,
              }}
              title={`approved ${k.approved}`}
            />
            <i
              className="block min-w-[2px] bg-[#f2c94c]"
              style={{
                width: `${(k.pending / statusTotal) * 100}%`,
              }}
              title={`pending ${k.pending}`}
            />
            <i
              className="block min-w-[2px] bg-[#ff5d6c]"
              style={{
                width: `${(k.rejected / statusTotal) * 100}%`,
              }}
              title={`rejected ${k.rejected}`}
            />
          </div>
          <div className="mb-3.5 flex flex-wrap gap-3 text-[12px] text-[#98a6b8]">
            <span className="inline-flex items-center gap-1.5">
              <b className="inline-block h-2 w-2 rounded-sm bg-[#3dd68c]" />
              Approved {k.approved}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <b className="inline-block h-2 w-2 rounded-sm bg-[#f2c94c]" />
              Pending {k.pending}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <b className="inline-block h-2 w-2 rounded-sm bg-[#ff5d6c]" />
              Rejected {k.rejected}
            </span>
          </div>
          <h3 className="mb-2.5 mt-3.5 font-[family-name:var(--font-admin-display)] text-[13px] font-semibold text-[#ecf0f5]">
            Billable by category
          </h3>
          <HBar
            rows={(ops?.by_category ?? []).map((r) => [r.label, r.amount])}
            format={(v) => money(v)}
          />
        </section>
      </div>

      <div className="mt-3 grid gap-3 lg:grid-cols-3">
        <section className="rounded-[10px] border border-[#182433] bg-[#070d15] p-3.5">
          <h3 className="mb-2.5 font-[family-name:var(--font-admin-display)] text-[13px] font-semibold text-[#ecf0f5]">
            Needs attention
          </h3>
          <div>
            {(ops?.attention?.length
              ? ops.attention
              : [
                  {
                    label: "Creators waiting for approval",
                    count: Number(c.creators_pending ?? 0),
                    href: "/admin/users/?approval=pending",
                    tone: "warn",
                  },
                  {
                    label: "Campaigns under review",
                    count: Number(c.programs_review ?? 0),
                    href: "/admin/campaigns",
                    tone: "warn",
                  },
                  {
                    label: "Publishers pending activation",
                    count: Number(c.publishers_pending ?? 0),
                    href: "/admin/publishers",
                    tone: "warn",
                  },
                  {
                    label: "Payouts ready to approve",
                    count: Number(c.withdrawals_pending ?? 0),
                    href: "/admin/payouts",
                    tone: "good",
                  },
                  {
                    label: "Open fraud alerts",
                    count: Number(c.fraud_open ?? 0),
                    href: "/admin/fraud",
                    tone: "bad",
                  },
                ]
            ).map((a) => (
              <Link
                key={a.label}
                href={adminPath(a.href)}
                className="flex w-full items-center gap-2.5 border-t border-[#182433] py-2 text-left text-[13px] first:border-t-0 hover:bg-[#0b131d]"
              >
                <span
                  className="h-1.5 w-1.5 shrink-0 rounded-full"
                  style={{
                    background: a.count > 0 ? toneDot(a.tone) : "#24303f",
                  }}
                />
                <span className="min-w-[30px] font-[family-name:var(--font-admin-display)] text-[15px] font-semibold tabular-nums text-[#ecf0f5]">
                  {a.count}
                </span>
                <span className="min-w-0 flex-1 text-[#98a6b8]">{a.label}</span>
                <span className="text-[#7b8899]">›</span>
              </Link>
            ))}
          </div>
        </section>

        <section className="rounded-[10px] border border-[#182433] bg-[#070d15] p-3.5">
          <div className="mb-2.5 flex items-center justify-between gap-2">
            <h3 className="font-[family-name:var(--font-admin-display)] text-[13px] font-semibold text-[#ecf0f5]">
              Top 10 creators by earning
            </h3>
            <Link
              href={adminPath("/admin/users/?role=creator")}
              className="text-[12px] font-medium text-[#8bb7ec] hover:underline"
            >
              All
            </Link>
          </div>
          {(ops?.top_earners ?? []).length === 0 ? (
            <p className="text-[13px] text-[#7b8899]">No data in this range.</p>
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
                      className="flex items-center gap-2 rounded-md px-1 py-1 hover:bg-[#0b131d]"
                    >
                      <span
                        className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-bold tabular-nums ${
                          rank === 1
                            ? "bg-amber-500/20 text-amber-200"
                            : rank === 2
                              ? "bg-slate-300/15 text-slate-200"
                              : rank === 3
                                ? "bg-orange-500/15 text-orange-200"
                                : "bg-white/5 text-[#98a6b8]"
                        }`}
                      >
                        {rank}
                      </span>
                      <span className="min-w-0 flex-1 truncate text-[13px] text-[#ecf0f5]">
                        {label}
                        {r.name && r.handle ? (
                          <span className="ml-1 text-[11px] text-[#7b8899]">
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
          <h3 className="mb-2.5 mt-3.5 font-[family-name:var(--font-admin-display)] text-[13px] font-semibold text-[#ecf0f5]">
            Who gets what
          </h3>
          <div className="mb-2 flex h-3 overflow-hidden rounded-md">
            <i
              className="block bg-[#2a7de1]"
              style={{ width: `${ops?.commission_percent ?? 30}%` }}
            />
            <i className="block flex-1 bg-[#8bb7ec]" />
          </div>
          <div className="flex flex-wrap gap-3 text-[12px] text-[#98a6b8]">
            <span className="inline-flex items-center gap-1.5">
              <b className="inline-block h-2 w-2 rounded-sm bg-[#2a7de1]" />
              Upclift {ops?.commission_percent ?? 30}%
            </span>
            <span className="inline-flex items-center gap-1.5">
              <b className="inline-block h-2 w-2 rounded-sm bg-[#8bb7ec]" />
              Creator-side {ops?.creator_percent ?? 70}% (publisher and
              members come out of this)
            </span>
          </div>
        </section>

        <section className="rounded-[10px] border border-[#182433] bg-[#070d15] p-3.5">
          <div className="mb-2.5 flex items-center justify-between gap-2">
            <h3 className="font-[family-name:var(--font-admin-display)] text-[13px] font-semibold text-[#ecf0f5]">
              Client data feeds
            </h3>
            <Link
              href={adminPath("/admin/client-api")}
              className="text-[12px] font-medium text-[#8bb7ec] hover:underline"
            >
              Manage
            </Link>
          </div>
          <div>
            {feeds.length === 0 ? (
              <p className="text-[13px] text-[#7b8899]">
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
                    className="flex w-full items-center gap-2.5 border-t border-[#182433] py-2 text-left first:border-t-0 hover:bg-[#0b131d]"
                  >
                    <span
                      className="h-1.5 w-1.5 shrink-0 rounded-full"
                      style={{
                        background: failing
                          ? "#ff5d6c"
                          : f.is_active
                            ? "#3dd68c"
                            : "#7b8899",
                      }}
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[13px] text-[#ecf0f5]">
                        {f.name}
                      </span>
                      <span className="block truncate text-[11px] text-[#7b8899]">
                        {f.format || "feed"} · last {last}
                      </span>
                    </span>
                    <span
                      className={`rounded px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wide ${
                        failing
                          ? "bg-[#2a1216] text-[#ff5d6c]"
                          : f.is_active
                            ? "bg-[#0f2318] text-[#3dd68c]"
                            : "bg-[#101925] text-[#7b8899]"
                      }`}
                    >
                      {status}
                    </span>
                  </Link>
                );
              })
            )}
          </div>
          <h3 className="mb-2 mt-3.5 font-[family-name:var(--font-admin-display)] text-[13px] font-semibold text-[#ecf0f5]">
            Latest client report
          </h3>
          <p className="m-0 text-[13px] text-[#7b8899]">
            No client report matched yet. Use Client API links or Conversions to
            review tracked traffic.
          </p>
        </section>
      </div>

      <section className="mt-3 rounded-[10px] border border-[#182433] bg-[#070d15] p-3.5">
        <h3 className="mb-2.5 font-[family-name:var(--font-admin-display)] text-[13px] font-semibold text-[#ecf0f5]">
          Everything in the network
        </h3>
        <div className="flex flex-wrap gap-2">
          {[
            ["Brands", c.employers ?? 0, "/admin/brands"],
            ["Campaigns", c.programs ?? 0, "/admin/campaigns"],
            ["Creators", c.creators ?? 0, "/admin/users/?role=creator"],
            ["Publishers", c.publishers ?? 0, "/admin/publishers"],
            ["Network members", c.communities ?? 0, "/admin/communities"],
            ["Communities", c.communities_active ?? c.communities ?? 0, "/admin/communities"],
            ["Tracking links", c.attribution_events ?? 0, "/admin/website-tracking"],
            ["Listings", c.listings_active ?? 0, "/admin/listings"],
            ["API links", c.syndication_feeds_total ?? feeds.length, "/admin/client-api"],
            ["XML jobs", c.syndication_jobs ?? 0, "/admin/jobs"],
          ].map(([label, value, href]) => (
            <Link
              key={String(label)}
              href={adminPath(String(href))}
              className="flex items-baseline gap-1.5 rounded-lg border border-[#182433] bg-[#070d15] px-2.5 py-1.5 hover:bg-[#0b131d]"
            >
              <b className="font-[family-name:var(--font-admin-display)] text-[14px] font-semibold tabular-nums text-[#ecf0f5]">
                {fmt(Number(value))}
              </b>
              <span className="text-[12px] text-[#98a6b8]">{label}</span>
            </Link>
          ))}
        </div>
      </section>
    </>
  );
}
