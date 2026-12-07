import { getApiBaseUrl } from "@/lib/config";
import { resolvePhotoUrl } from "@/lib/topEarners";

/** #1 creator shown in the home-page banner card. */
export type HomeTopCreator = {
  handle: string;
  name: string;
  photoUrl: string | null;
  niche: string | null;
  /** "week" = last 7 days, "all_time" = fallback when nobody earned this week. */
  period: "week" | "all_time";
  earningsUsd: number;
  /** Change vs previous week in %, or null when it cannot be computed. */
  changePercent: number | null;
  views: number;
  clicks: number;
  campaigns: number;
};

/** One entry of the "Recent Earnings" ticker. */
export type HomeRecentEarning = {
  handle: string;
  name: string;
  photoUrl: string | null;
  earnedUsd: number;
};

export type HomeHighlights = {
  topCreator: HomeTopCreator | null;
  recentEarnings: HomeRecentEarning[];
};

const EMPTY: HomeHighlights = { topCreator: null, recentEarnings: [] };

type Raw = Record<string, unknown>;

function num(v: unknown): number {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
}

function parse(data: Raw): HomeHighlights {
  const t = data.top_creator as Raw | null | undefined;
  const topCreator: HomeTopCreator | null =
    t && t.handle
      ? {
          handle: String(t.handle),
          name: String(t.name ?? t.handle),
          photoUrl: resolvePhotoUrl(t.photo_url),
          niche: t.niche ? String(t.niche) : null,
          period: t.period === "all_time" ? "all_time" : "week",
          earningsUsd: num(t.earnings_usd),
          changePercent: t.change_percent == null ? null : num(t.change_percent),
          views: num(t.views),
          clicks: num(t.clicks),
          campaigns: num(t.campaigns),
        }
      : null;

  const list = Array.isArray(data.recent_earnings) ? (data.recent_earnings as Raw[]) : [];
  const recentEarnings: HomeRecentEarning[] = list
    .filter((r) => r && r.handle)
    .map((r) => ({
      handle: String(r.handle),
      name: String(r.name ?? r.handle),
      photoUrl: resolvePhotoUrl(r.photo_url),
      earnedUsd: num(r.earned_usd),
    }))
    .filter((r) => r.earnedUsd > 0);

  return { topCreator, recentEarnings };
}

let cache: Promise<HomeHighlights> | null = null;

async function load(): Promise<HomeHighlights> {
  const res = await fetch(`${getApiBaseUrl()}/api/v1/public/home-highlights`, {
    headers: { Accept: "application/json" },
  });
  const json = await res.json();
  if (!json?.success || !json.data) return EMPTY;
  return parse(json.data as Raw);
}

/**
 * Live creator data for the home page (Top Creator card + Recent Earnings ticker).
 * One request per page load, shared by every component that asks for it.
 */
export function fetchHomeHighlights(): Promise<HomeHighlights> {
  if (!cache) {
    cache = load().catch(() => {
      cache = null;
      return EMPTY;
    });
  }
  return cache;
}

/** 1200 -> "1.2K", 1_200_000 -> "1.2M"; small numbers stay as they are. */
export function compactNumber(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1).replace(/\.0$/, "")}M`;
  if (n >= 10_000) return `${(n / 1_000).toFixed(1).replace(/\.0$/, "")}K`;
  return new Intl.NumberFormat("en-US").format(Math.round(n));
}

/** $1,420 for whole amounts, $12.50 when there are cents. */
export function formatUsd(n: number): string {
  const whole = Math.abs(n - Math.round(n)) < 0.005;
  return `$${new Intl.NumberFormat("en-US", {
    minimumFractionDigits: whole ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(n)}`;
}
