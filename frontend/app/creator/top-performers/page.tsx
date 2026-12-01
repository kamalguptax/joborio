"use client";

import { useCallback, useEffect, useState } from "react";
import CreatorLeaderboardBoard, {
  type LeaderboardRow,
} from "@/components/leaderboard/CreatorLeaderboardBoard";
import CreatorMyPerformancePanel from "@/components/leaderboard/CreatorMyPerformancePanel";
import { fetchMe } from "@/lib/api/auth";
import { getApiBaseUrl } from "@/lib/config";
import { getAuthToken } from "@/lib/auth/session";
import PageHeader from "@/components/layout/PageHeader";

export default function CreatorTopPerformersPage() {
  const [handle, setHandle] = useState<string | null>(null);
  const [rows, setRows] = useState<LeaderboardRow[]>([]);
  const [periodDays, setPeriodDays] = useState<number | null>(30);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchMe()
      .then((u) => setHandle(u.creator?.handle ?? null))
      .catch(() => setHandle(null));
  }, []);

  const loadBoard = useCallback(() => {
    setLoading(true);
    const token = getAuthToken();
    fetch(`${getApiBaseUrl()}/api/v1/public/leaderboard`, {
      headers: {
        Accept: "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
    })
      .then((r) => r.json())
      .then((j) => {
        if (j.success) {
          setRows((j.data.leaderboard ?? []) as LeaderboardRow[]);
          setPeriodDays(Number(j.data?.period_days ?? 30) || null);
        } else {
          setRows([]);
        }
      })
      .catch(() => setRows([]))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    loadBoard();
  }, [loadBoard]);

  return (
    <>
      <PageHeader title="Top performers" />
      <div className="mb-8">
        <p className="text-sm font-semibold uppercase tracking-wider text-amber-700">
          Leaderboard
        </p>
        <p className="mt-2 max-w-2xl text-sm text-slate-500">
          Top creators by earnings
          {periodDays && periodDays > 0
            ? ` in the last ${periodDays} days`
            : ""}
          . Other creators&apos; names stay hidden. Your stats are on the right.
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px] xl:grid-cols-[minmax(0,1fr)_360px]">
        <CreatorLeaderboardBoard
          blurOthers
          currentHandle={handle}
          rows={rows}
          loading={loading}
        />
        <CreatorMyPerformancePanel
          handle={handle}
          leaderboard={rows}
          periodDays={periodDays}
        />
      </div>
    </>
  );
}
