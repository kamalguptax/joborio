"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import {
  adminOverview,
  type AdminOpsSnapshot,
  type AdminOverview,
} from "@/lib/api/admin";
import { AdminAlert, AdminLinkButton } from "@/components/admin/admin-ui";
import { PageSkeleton } from "@/components/ui/Skeleton";
import { adminPath } from "@/lib/adminNav";
import { formatMoney } from "@/lib/money";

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
}: {
  label: string;
  value: string | number;
  hint?: string;
  href: string;
  hero?: boolean;
  sm?: boolean;
}) {
  return (
    <Link
      href={adminPath(href)}
      className={`flex flex-col gap-0.5 rounded-lg border px-3 py-2.5 text-left transition hover:border-[#2b2f38] hover:bg-[#111317] ${
        hero
          ? "border-[#3a2412] bg-[linear-gradient(180deg,#160d06,#0b0c0f)]"
          : "border-[#1e2128] bg-[#0b0c0f]"
      }`}
    >
      <span className="text-[11.5px] text-[#9096a1]">{label}</span>
      <span
        className={`font-[family-name:var(--font-admin-display)] font-semibold tabular-nums tracking-tight text-[#ecedef] ${
          sm ? "text-[17px]" : "text-[22px]"
        }`}
      >
        {value}
      </span>
      <span className="text-[11px] text-[#626875]">{hint || "\u00a0"}</span>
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
    return <p className="text-[13px] text-[#626875]">No data in this range.</p>;
  }
  return (
    <div className="flex flex-col gap-2">
      {rows.map(([label, value]) => (
        <div key={label} className="flex items-center gap-2">
          <span
            className="w-24 shrink-0 truncate text-[13px] text-[#9096a1]"
            title={label}
          >
            {label}
          </span>
          <span className="h-2 flex-1 overflow-hidden rounded bg-[#181b21]">
            <i
              className="block h-full bg-[#ff8a3d]"
              style={{ width: `${(value / max) * 100}%` }}
            />
          </span>
          <span className="w-[70px] shrink-0 text-right text-[12px] tabular-nums text-[#ecedef]">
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

function LineChart({ days }: { days: DayPoint[] }) {
  const series = days.length > 0 ? days : buildEmptyDays(30);
  const W = 720;
  const H = 240;
  const pl = 48;
  const pr = 44;
  const pt = 14;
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
  const grid = [0, 1, 2, 3, 4].map((i) => {
    const y = H - pb - (i / 4) * (H - pb - pt);
    return (
      <g key={i}>
        <line
          x1={pl}
          x2={W - pr}
          y1={y}
          y2={y}
          stroke="#1e2128"
          strokeDasharray={i === 0 ? undefined : "3 4"}
        />
        <text x={pl - 6} y={y + 3} textAnchor="end" fill="#9096a1" fontSize="10">
          {fmt(Math.round((mc * i) / 4))}
        </text>
        <text x={W - pr + 6} y={y + 3} fill="#ffb27a" fontSize="10">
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
        fill="#9096a1"
        fontSize="10"
      >
        {series[i].label}
      </text>
    ));
  const last = series[n - 1];

  return (
    <div className="relative w-full">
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
            fill="#6ea8ff"
            opacity={0.13}
          />
        ) : null}
        <polyline
          points={pc}
          fill="none"
          stroke="#6ea8ff"
          strokeWidth="1.6"
          strokeLinejoin="round"
          strokeLinecap="round"
        />
        <polyline
          points={pv}
          fill="none"
          stroke="#ff8a3d"
          strokeWidth="1.8"
          strokeLinejoin="round"
          strokeLinecap="round"
        />
        {last ? (
          <>
            <circle
              cx={X(n - 1)}
              cy={Yv(last.conversions)}
              r="3.5"
              fill="#ff8a3d"
            />
            <circle cx={X(n - 1)} cy={Yc(last.clicks)} r="3" fill="#6ea8ff" />
          </>
        ) : null}
        {labs}
      </svg>
      {!hasSignal ? (
        <p className="pointer-events-none absolute inset-0 flex items-center justify-center text-[13px] text-[#626875]">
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
  return "#ff8a3d";
}

export default function AdminDashboardPage() {
  const [data, setData] = useState<AdminOverview | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    adminOverview()
      .then(setData)
      .catch(() => setError("Failed to load overview"));
  }, []);

  const ops: AdminOpsSnapshot | null = data?.ops ?? null;
  const c = data?.counts ?? {};

  const chartDays = useMemo(() => {
    const fromOps = ops?.days ?? [];
    const opsHasSignal = fromOps.some((d) => d.clicks > 0 || d.conversions > 0);
    if (fromOps.length > 0 && opsHasSignal) return fromOps;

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
    // Prefer ops.days shape even when empty so axes stay stable when no recent rows.
    if (fromOps.length > 0 && (data?.recent_clicks?.length ?? 0) === 0) {
      return fromOps;
    }
    return Array.from(byDate.values());
  }, [ops, data]);

  const k = useMemo(() => {
    const o = ops?.kpis;
    const dayClicks = chartDays.reduce((s, d) => s + d.clicks, 0);
    const dayConv = chartDays.reduce((s, d) => s + d.conversions, 0);
    const counted = Number(c.clicks_counted ?? 0);
    const events = Number(c.attribution_events ?? 0);
    const ppr = Number(c.ppr_registrations ?? 0);
    const ppa = Number(c.ppa_applications ?? 0);

    // Prefer live ops KPIs; if API ops is missing/empty, use chart + overview counts.
    const clicksResolved =
      (o?.clicks ?? 0) > 0
        ? o!.clicks
        : dayClicks > 0
          ? dayClicks
          : counted > 0
            ? counted
            : events;

    const unique =
      (o?.unique_clicks ?? 0) > 0 ? o!.unique_clicks : clicksResolved;

    const raw =
      (o?.raw_conversions ?? 0) > 0
        ? o!.raw_conversions
        : dayConv > 0
          ? dayConv
          : ppr + ppa;

    const approved = o?.approved ?? 0;
    const pending = o?.pending ?? 0;
    const rejected = o?.rejected ?? 0;
    const quality =
      o?.quality_pct ??
      (raw > 0 ? Math.round((approved / Math.max(1, raw)) * 100) : 0);
    const uniquePct =
      o?.unique_pct ??
      (clicksResolved > 0
        ? Math.round((unique / clicksResolved) * 100)
        : 0);

    return {
      clicks: clicksResolved,
      unique_clicks: unique,
      unique_pct: uniquePct,
      raw_conversions: raw,
      approved,
      pending,
      rejected,
      quality_pct: quality,
      advertiser_billable: o?.advertiser_billable ?? 0,
      platform_commission: o?.platform_commission ?? 0,
      creator_pool: o?.creator_pool ?? 0,
      pending_payouts: o?.pending_payouts ?? 0,
      completed_payouts: o?.completed_payouts ?? 0,
      cost_per_approved: o?.cost_per_approved ?? null,
    };
  }, [ops, chartDays, c]);

  const statusTotal = useMemo(() => {
    return Math.max(1, k.approved + k.pending + k.rejected);
  }, [k]);

  if (error) {
    return <AdminAlert tone="error">{error}</AdminAlert>;
  }

  if (!data) {
    return <PageSkeleton />;
  }

  const period = ops?.period_days ?? 30;
  const tz = ops?.timezone?.replace("_", " ") ?? "UTC";
  const feeds = data.syndication_feeds ?? [];

  return (
    <>
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-[family-name:var(--font-admin-display)] text-[22px] font-semibold tracking-tight text-[#ecedef]">
            Operations overview
          </h1>
          <p className="mt-1 text-[13px] text-[#9096a1]">
            Last {period} days · reporting timezone {tz}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <AdminLinkButton href={adminPath("/admin/import")}>
            Match a client report
          </AdminLinkButton>
          <AdminLinkButton href={adminPath("/admin/client-api")}>
            Add client API link
          </AdminLinkButton>
          <AdminLinkButton href={adminPath("/admin/sub-admins")} variant="primary">
            Add sub-admin
          </AdminLinkButton>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        <Kpi
          label="Clicks"
          value={fmt(k.clicks)}
          hint="all tracked links"
          href="/admin/website-tracking"
          hero
        />
        <Kpi
          label="Unique clicks"
          value={fmt(k.unique_clicks)}
          hint={`${k.unique_pct}% of clicks`}
          href="/admin/website-tracking"
        />
        <Kpi
          label="Raw conversions"
          value={fmt(k.raw_conversions)}
          hint="before validation"
          href="/admin/activity"
        />
        <Kpi
          label="Approved"
          value={fmt(k.approved)}
          hint={`${k.quality_pct}% quality`}
          href="/admin/activity"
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
          label="Pending"
          value={fmt(k.pending)}
          hint="awaiting decision"
          href="/admin/activity"
          sm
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
        <section className="rounded-[10px] border border-[#1e2128] bg-[#0b0c0f] p-4 sm:p-5">
          <h3 className="mb-3 flex flex-wrap items-center gap-3 font-[family-name:var(--font-admin-display)] text-[15px] font-semibold text-[#ecedef]">
            Clicks and conversions
            <span className="flex flex-wrap gap-3 text-[12px] font-normal text-[#9096a1]">
              <span className="inline-flex items-center gap-1.5">
                <b className="inline-block h-2 w-2 rounded-sm bg-[#6ea8ff]" />
                Clicks (left)
              </span>
              <span className="inline-flex items-center gap-1.5">
                <b className="inline-block h-2 w-2 rounded-sm bg-[#ff8a3d]" />
                Conversions (right)
              </span>
            </span>
          </h3>
          <LineChart days={chartDays} />
        </section>

        <section className="rounded-[10px] border border-[#1e2128] bg-[#0b0c0f] p-3.5">
          <div className="mb-2.5 flex items-center justify-between gap-2">
            <h3 className="font-[family-name:var(--font-admin-display)] text-[13px] font-semibold text-[#ecedef]">
              Conversion status
            </h3>
            <Link
              href={adminPath("/admin/activity")}
              className="text-[12px] font-medium text-[#ffb27a] hover:underline"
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
          <div className="mb-3.5 flex flex-wrap gap-3 text-[12px] text-[#9096a1]">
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
          <h3 className="mb-2.5 mt-3.5 font-[family-name:var(--font-admin-display)] text-[13px] font-semibold text-[#ecedef]">
            Billable by category
          </h3>
          <HBar
            rows={(ops?.by_category ?? []).map((r) => [r.label, r.amount])}
            format={(v) => money(v)}
          />
        </section>
      </div>

      <div className="mt-3 grid gap-3 lg:grid-cols-3">
        <section className="rounded-[10px] border border-[#1e2128] bg-[#0b0c0f] p-3.5">
          <h3 className="mb-2.5 font-[family-name:var(--font-admin-display)] text-[13px] font-semibold text-[#ecedef]">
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
                className="flex w-full items-center gap-2.5 border-t border-[#1e2128] py-2 text-left text-[13px] first:border-t-0 hover:bg-[#111317]"
              >
                <span
                  className="h-1.5 w-1.5 shrink-0 rounded-full"
                  style={{
                    background: a.count > 0 ? toneDot(a.tone) : "#2b2f38",
                  }}
                />
                <span className="min-w-[30px] font-[family-name:var(--font-admin-display)] text-[15px] font-semibold tabular-nums text-[#ecedef]">
                  {a.count}
                </span>
                <span className="min-w-0 flex-1 text-[#9096a1]">{a.label}</span>
                <span className="text-[#626875]">›</span>
              </Link>
            ))}
          </div>
        </section>

        <section className="rounded-[10px] border border-[#1e2128] bg-[#0b0c0f] p-3.5">
          <div className="mb-2.5 flex items-center justify-between gap-2">
            <h3 className="font-[family-name:var(--font-admin-display)] text-[13px] font-semibold text-[#ecedef]">
              Top earners in range
            </h3>
            <Link
              href={adminPath("/admin/payouts")}
              className="text-[12px] font-medium text-[#ffb27a] hover:underline"
            >
              All
            </Link>
          </div>
          <HBar
            rows={(ops?.top_earners ?? []).map((r) => [
              `@${r.handle}`,
              r.amount,
            ])}
            format={(v) => money(v)}
          />
          <h3 className="mb-2.5 mt-3.5 font-[family-name:var(--font-admin-display)] text-[13px] font-semibold text-[#ecedef]">
            Who gets what
          </h3>
          <div className="mb-2 flex h-3 overflow-hidden rounded-md">
            <i
              className="block bg-[#ff8a3d]"
              style={{ width: `${ops?.commission_percent ?? 30}%` }}
            />
            <i className="block flex-1 bg-[#6ea8ff]" />
          </div>
          <div className="flex flex-wrap gap-3 text-[12px] text-[#9096a1]">
            <span className="inline-flex items-center gap-1.5">
              <b className="inline-block h-2 w-2 rounded-sm bg-[#ff8a3d]" />
              Upclift {ops?.commission_percent ?? 30}%
            </span>
            <span className="inline-flex items-center gap-1.5">
              <b className="inline-block h-2 w-2 rounded-sm bg-[#6ea8ff]" />
              Creator-side {ops?.creator_percent ?? 70}% (publisher and
              members come out of this)
            </span>
          </div>
        </section>

        <section className="rounded-[10px] border border-[#1e2128] bg-[#0b0c0f] p-3.5">
          <div className="mb-2.5 flex items-center justify-between gap-2">
            <h3 className="font-[family-name:var(--font-admin-display)] text-[13px] font-semibold text-[#ecedef]">
              Client data feeds
            </h3>
            <Link
              href={adminPath("/admin/client-api")}
              className="text-[12px] font-medium text-[#ffb27a] hover:underline"
            >
              Manage
            </Link>
          </div>
          <div>
            {feeds.length === 0 ? (
              <p className="text-[13px] text-[#626875]">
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
                    className="flex w-full items-center gap-2.5 border-t border-[#1e2128] py-2 text-left first:border-t-0 hover:bg-[#111317]"
                  >
                    <span
                      className="h-1.5 w-1.5 shrink-0 rounded-full"
                      style={{
                        background: failing
                          ? "#ff5d6c"
                          : f.is_active
                            ? "#3dd68c"
                            : "#626875",
                      }}
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[13px] text-[#ecedef]">
                        {f.name}
                      </span>
                      <span className="block truncate text-[11px] text-[#626875]">
                        {f.format || "feed"} · last {last}
                      </span>
                    </span>
                    <span
                      className={`rounded px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wide ${
                        failing
                          ? "bg-[#2a1216] text-[#ff5d6c]"
                          : f.is_active
                            ? "bg-[#0f2318] text-[#3dd68c]"
                            : "bg-[#181b21] text-[#626875]"
                      }`}
                    >
                      {status}
                    </span>
                  </Link>
                );
              })
            )}
          </div>
          <h3 className="mb-2 mt-3.5 font-[family-name:var(--font-admin-display)] text-[13px] font-semibold text-[#ecedef]">
            Latest client report
          </h3>
          <p className="m-0 text-[13px] text-[#626875]">
            No client report matched yet. Upload one on{" "}
            <Link
              href={adminPath("/admin/import")}
              className="text-[#ffb27a] hover:underline"
            >
              Data Import
            </Link>
            .
          </p>
        </section>
      </div>

      <section className="mt-3 rounded-[10px] border border-[#1e2128] bg-[#0b0c0f] p-3.5">
        <h3 className="mb-2.5 font-[family-name:var(--font-admin-display)] text-[13px] font-semibold text-[#ecedef]">
          Everything in the network
        </h3>
        <div className="flex flex-wrap gap-2">
          {[
            ["Brands", c.employers ?? 0, "/admin/brands"],
            ["Campaigns", c.programs ?? 0, "/admin/campaigns"],
            ["Creators", c.creators ?? 0, "/admin/users/?role=creator"],
            ["Publishers", c.publishers ?? 0, "/admin/publishers"],
            ["Network members", c.communities ?? 0, "/admin/portals"],
            ["Communities", c.communities_active ?? c.communities ?? 0, "/admin/portals"],
            ["Tracking links", c.attribution_events ?? 0, "/admin/website-tracking"],
            ["Listings", c.listings_active ?? 0, "/admin/listings"],
            ["API links", c.syndication_feeds_total ?? feeds.length, "/admin/client-api"],
            ["XML jobs", c.syndication_jobs ?? 0, "/admin/jobs"],
          ].map(([label, value, href]) => (
            <Link
              key={String(label)}
              href={adminPath(String(href))}
              className="flex items-baseline gap-1.5 rounded-lg border border-[#1e2128] bg-[#0b0c0f] px-2.5 py-1.5 hover:bg-[#111317]"
            >
              <b className="font-[family-name:var(--font-admin-display)] text-[14px] font-semibold tabular-nums text-[#ecedef]">
                {fmt(Number(value))}
              </b>
              <span className="text-[12px] text-[#9096a1]">{label}</span>
            </Link>
          ))}
        </div>
      </section>
    </>
  );
}
