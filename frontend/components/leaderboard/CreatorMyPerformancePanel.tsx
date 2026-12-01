"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { Trophy, ArrowUpRight } from "lucide-react";
import { fetchCreatorDashboard } from "@/lib/api/creator";
import { formatMoney } from "@/lib/money";
import type { LeaderboardRow } from "@/components/leaderboard/CreatorLeaderboardBoard";

type Props = {
  handle: string | null;
  leaderboard: LeaderboardRow[];
  periodDays?: number | null;
};

export default function CreatorMyPerformancePanel({
  handle,
  leaderboard,
  periodDays = 30,
}: Props) {
  const [data, setData] = useState<Record<string, unknown> | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    fetchCreatorDashboard()
      .then((res) => {
        setData(res);
        setError(null);
      })
      .catch(() => {
        setData(null);
        setError("Could not load your performance.");
      })
      .finally(() => setLoading(false));
  }, []);

  const you = (handle || "").replace(/^@/, "").toLowerCase();
  const boardRow = useMemo(
    () =>
      you
        ? leaderboard.find((r) => r.handle.toLowerCase() === you) ?? null
        : null,
    [leaderboard, you],
  );

  const creator = (data?.creator ?? {}) as {
    handle?: string;
    trust_tier?: string;
  };
  const metrics = (data?.metrics ?? {}) as Record<string, number>;
  const earnings = (data?.earnings_usd ?? {}) as Record<string, number>;
  const currency = String(data?.currency ?? "USD");

  const displayHandle = creator.handle || handle || "you";
  const clicks30 =
    boardRow?.verified_clicks_30d ??
    Number(metrics.clicks_30d ?? metrics.clicks ?? 0);
  const earned30 =
    typeof boardRow?.earnings_usd_30d === "number"
      ? boardRow.earnings_usd_30d
      : Number(earnings.payable ?? 0) +
        Number(earnings.approved ?? 0) +
        Number(earnings.paid ?? 0) +
        Number(earnings.pending ?? 0);
  const pending = Number(earnings.pending ?? 0);
  const paid = Number(earnings.paid ?? 0);
  const rank = boardRow?.rank ?? null;
  const periodLabel =
    periodDays && periodDays > 0 ? `Last ${periodDays} days` : "All time";

  return (
    <aside className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-[0_1px_2px_rgba(10,33,80,0.04),0_18px_40px_-30px_rgba(10,33,80,0.25)] lg:sticky lg:top-24">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wider text-violet-600">
            Your performance
          </p>
          <h2 className="mt-1 text-lg font-bold text-[#0A2150]">
            @{displayHandle}
          </h2>
          <p className="mt-0.5 text-xs font-semibold uppercase tracking-wide text-slate-400">
            {periodLabel}
          </p>
        </div>
        <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-violet-50 text-violet-600">
          <Trophy size={20} />
        </span>
      </div>

      {loading ? (
        <div className="mt-5 space-y-3">
          <div className="h-16 animate-pulse rounded-2xl bg-slate-100" />
          <div className="h-16 animate-pulse rounded-2xl bg-slate-100" />
          <div className="h-16 animate-pulse rounded-2xl bg-slate-100" />
        </div>
      ) : error ? (
        <p className="mt-5 text-sm text-rose-600">{error}</p>
      ) : (
        <>
          <div className="mt-5 grid grid-cols-2 gap-3">
            <div className="rounded-2xl border border-slate-100 bg-slate-50/80 px-3 py-3">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                Rank
              </p>
              <p className="mt-1 text-2xl font-bold tabular-nums text-[#0A2150]">
                {rank != null ? `#${rank}` : "—"}
              </p>
              <p className="mt-0.5 text-[11px] text-slate-500">
                {rank != null ? "On the board" : "Not ranked yet"}
              </p>
            </div>
            <div className="rounded-2xl border border-slate-100 bg-slate-50/80 px-3 py-3">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                Verified clicks
              </p>
              <p className="mt-1 text-2xl font-bold tabular-nums text-[#0A2150]">
                {clicks30.toLocaleString()}
              </p>
              <p className="mt-0.5 text-[11px] text-slate-500">{periodLabel}</p>
            </div>
            <div className="rounded-2xl border border-emerald-100 bg-emerald-50/60 px-3 py-3 col-span-2">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-emerald-700/80">
                Earnings
              </p>
              <p className="mt-1 text-2xl font-bold tabular-nums text-emerald-800">
                {formatMoney(earned30, currency)}
              </p>
              <p className="mt-0.5 text-[11px] text-emerald-700/70">
                Pending {formatMoney(pending, currency)} · Paid{" "}
                {formatMoney(paid, currency)}
              </p>
            </div>
          </div>

          <Link
            href="/creator/performance"
            className="mt-5 inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#0A2150] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#14306e]"
          >
            Open full performance
            <ArrowUpRight size={16} />
          </Link>
        </>
      )}
    </aside>
  );
}
