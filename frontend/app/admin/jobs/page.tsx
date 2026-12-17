"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  adminActivity,
  adminListListings,
  adminListSyndicationFeeds,
  adminRefreshAllSyndicationFeeds,
  adminRefreshSyndicationFeed,
  adminSyndicationJobs,
  type SyndicationFeedRow,
  type SyndicationFilterOptions,
} from "@/lib/api/admin";
import { ApiClientError } from "@/lib/api/client";
import type { Listing } from "@/lib/api/types";
import { getApiBaseUrl } from "@/lib/config";
import { companyName } from "@/lib/jobs/companyName";
import { formatMoney } from "@/lib/money";
import { SITE_URL } from "@/lib/site";
import { adminPath } from "@/lib/adminNav";
import { syndicatedJobPath } from "@/lib/staticExport";
import { Skeleton } from "@/components/ui/Skeleton";
import { toast } from "@/components/ui/Toast";
import AdminExportButtons from "@/components/admin/AdminExportButtons";

type JobStat = {
  job_key: string;
  clicks: number;
  counted_clicks: number;
  duplicate_clicks: number;
  conversions: number;
  creators: number;
  earned_usd: number;
  gross_usd: number;
};

const EMPTY_STAT: JobStat = {
  job_key: "",
  clicks: 0,
  counted_clicks: 0,
  duplicate_clicks: 0,
  conversions: 0,
  creators: 0,
  earned_usd: 0,
  gross_usd: 0,
};

function xmlJobStatKeys(job: Record<string, unknown>): string[] {
  const ref = String(job.reference_id ?? "").trim();
  const title = String(job.title ?? "").trim().toLowerCase();
  const company = companyName(
    typeof job.company === "string" ? job.company : "",
    "",
  )
    .trim()
    .toLowerCase();
  const keys: string[] = [];
  if (ref) keys.push(`r:${ref}`);
  if (title && company) keys.push(`tc:${title}|${company}`);
  if (title) keys.push(`t:${title}`);
  return keys;
}

function lookupStat(
  map: Map<string, JobStat>,
  keys: string[],
): JobStat {
  for (const key of keys) {
    const hit = map.get(key);
    if (hit) return hit;
  }
  return EMPTY_STAT;
}

function StatCell({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-white/10 bg-black/20 px-2.5 py-2">
      <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
        {label}
      </p>
      <p className="mt-0.5 text-sm font-semibold tabular-nums text-zinc-100">
        {value}
      </p>
    </div>
  );
}

type JobFilters = {
  search: string;
  location: string;
  state: string;
  country: string;
  category: string;
  company: string;
  jobtype: string;
};

const emptyFilters: JobFilters = {
  search: "",
  location: "",
  state: "",
  country: "",
  category: "",
  company: "",
  jobtype: "",
};

function FilterSelect({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: string[];
  onChange: (next: string) => void;
}) {
  return (
    <label className="flex min-w-[140px] flex-1 flex-col gap-1 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
      {label}
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="rounded-lg border border-white/15 bg-[#1c1b27] px-2.5 py-2 text-sm font-medium normal-case text-zinc-100"
      >
        <option value="">All</option>
        {options.map((opt) => (
          <option key={opt} value={opt}>
            {opt}
          </option>
        ))}
      </select>
    </label>
  );
}

/** Prefer a readable local datetime; keep raw XML lastBuildDate if unparsable. */
function formatFeedWhen(value?: string | null): string | null {
  if (!value) return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  const parsed = new Date(trimmed);
  if (!Number.isNaN(parsed.getTime())) {
    return parsed.toLocaleString(undefined, {
      day: "numeric",
      month: "short",
      year: "numeric",
      hour: "numeric",
      minute: "2-digit",
    });
  }
  return trimmed;
}

function formatFeedWhenShort(value?: string | null): string | null {
  if (!value) return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  const parsed = new Date(trimmed);
  if (!Number.isNaN(parsed.getTime())) {
    return parsed.toLocaleDateString(undefined, {
      day: "numeric",
      month: "short",
      year: "numeric",
    });
  }
  return trimmed.length > 18 ? `${trimmed.slice(0, 16)}…` : trimmed;
}

export default function AdminJobsPage() {
  const [listings, setListings] = useState<Listing[]>([]);
  const [feeds, setFeeds] = useState<SyndicationFeedRow[]>([]);
  const [selectedFeed, setSelectedFeed] = useState<string>("");
  const [filters, setFilters] = useState<JobFilters>(emptyFilters);
  const [appliedFilters, setAppliedFilters] = useState<JobFilters>(emptyFilters);
  const [filterOptions, setFilterOptions] = useState<SyndicationFilterOptions>({});
  const [syndicationTotal, setSyndicationTotal] = useState(0);
  const [syndicationMeta, setSyndicationMeta] = useState<Record<string, unknown>>({});
  const [sampleSyndicated, setSampleSyndicated] = useState<Array<Record<string, unknown>>>([]);
  const [jobStats, setJobStats] = useState<Map<string, JobStat>>(() => new Map());
  const [page, setPage] = useState(1);
  const [lastPage, setLastPage] = useState(1);
  const [loadingXml, setLoadingXml] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const syncUrl = useCallback((feedSlug: string, nextFilters: JobFilters, nextPage: number) => {
    const url = new URL(window.location.href);
    const params = url.searchParams;
    if (feedSlug) params.set("feed", feedSlug);
    else params.delete("feed");
    (Object.keys(emptyFilters) as Array<keyof JobFilters>).forEach((key) => {
      const val = nextFilters[key].trim();
      if (val) params.set(key, val);
      else params.delete(key);
    });
    if (nextPage > 1) params.set("page", String(nextPage));
    else params.delete("page");
    const qs = params.toString();
    window.history.replaceState({}, "", qs ? `${url.pathname}?${qs}` : url.pathname);
  }, []);

  const loadXmlJobs = useCallback(
    async (feedSlug: string, nextFilters: JobFilters, nextPage: number) => {
      setLoadingXml(true);
      try {
        const { data, meta } = await adminSyndicationJobs({
          feed: feedSlug || undefined,
          page: nextPage,
          per_page: 40,
          search: nextFilters.search.trim() || undefined,
          location: nextFilters.location || undefined,
          state: nextFilters.state || undefined,
          country: nextFilters.country || undefined,
          category: nextFilters.category || undefined,
          company: nextFilters.company || undefined,
          jobtype: nextFilters.jobtype || undefined,
        });
        setSyndicationTotal(Number(meta.total ?? data.jobs?.length ?? 0));
        setLastPage(Number(meta.last_page ?? 1));
        setPage(Number(meta.current_page ?? nextPage));
        setSyndicationMeta(data.source ?? {});
        setSampleSyndicated(data.jobs ?? []);
        if (data.filter_options) setFilterOptions(data.filter_options);
      } catch {
        setSampleSyndicated([]);
        setSyndicationTotal(0);
        setLastPage(1);
      } finally {
        setLoadingXml(false);
      }
    },
    [],
  );

  useEffect(() => {
    adminListListings({ type: "job", per_page: 50 })
      .then(({ data }) => setListings(data))
      .catch(() => setMsg("Failed to load marketplace listings"));

    adminActivity({ view: "jobs", per_page: 2000 })
      .then(({ data }) => {
        const map = new Map<string, JobStat>();
        for (const row of data ?? []) {
          const key = String(row.job_key ?? "").trim();
          if (!key) continue;
          const stat: JobStat = {
            job_key: key,
            clicks: Number(row.clicks ?? 0),
            counted_clicks: Number(row.counted_clicks ?? 0),
            duplicate_clicks: Number(row.duplicate_clicks ?? 0),
            conversions: Number(row.conversions ?? 0),
            creators: Number(row.creators ?? 0),
            earned_usd: Number(row.earned_usd ?? 0),
            gross_usd: Number(row.gross_usd ?? 0),
          };
          map.set(key, stat);
        }
        setJobStats(map);
      })
      .catch(() => setJobStats(new Map()));

    const params = new URLSearchParams(window.location.search);
    const requested = params.get("feed") ?? "";
    const fromUrl: JobFilters = {
      search: params.get("search") ?? "",
      location: params.get("location") ?? "",
      state: params.get("state") ?? "",
      country: params.get("country") ?? "",
      category: params.get("category") ?? "",
      company: params.get("company") ?? "",
      jobtype: params.get("jobtype") ?? "",
    };
    const startPage = Math.max(1, Number(params.get("page") || 1) || 1);
    setFilters(fromUrl);
    setAppliedFilters(fromUrl);
    setPage(startPage);

    adminListSyndicationFeeds()
      .then((rows) => {
        setFeeds(rows);
        const valid =
          requested && rows.some((r) => r.slug === requested) ? requested : "";
        setSelectedFeed(valid);
        void loadXmlJobs(valid, fromUrl, startPage);
      })
      .catch(() => {
        void loadXmlJobs(requested, fromUrl, startPage);
      });
  }, [loadXmlJobs]);

  const searchBootstrapped = useRef(false);
  const appliedFiltersRef = useRef(appliedFilters);
  const selectedFeedRef = useRef(selectedFeed);
  appliedFiltersRef.current = appliedFilters;
  selectedFeedRef.current = selectedFeed;

  useEffect(() => {
    if (!searchBootstrapped.current) {
      searchBootstrapped.current = true;
      return;
    }
    const handle = window.setTimeout(() => {
      const next = { ...appliedFiltersRef.current, search: filters.search };
      setAppliedFilters(next);
      setPage(1);
      syncUrl(selectedFeedRef.current, next, 1);
      void loadXmlJobs(selectedFeedRef.current, next, 1);
    }, 400);
    return () => window.clearTimeout(handle);
  }, [filters.search, syncUrl, loadXmlJobs]);

  const selectFeed = (slug: string) => {
    setSelectedFeed(slug);
    setPage(1);
    syncUrl(slug, appliedFilters, 1);
    void loadXmlJobs(slug, appliedFilters, 1);
  };

  const applyFilterField = <K extends keyof JobFilters>(key: K, value: JobFilters[K]) => {
    const nextFilters = { ...filters, [key]: value };
    setFilters(nextFilters);
    if (key === "search") return;
    const nextApplied = { ...appliedFilters, [key]: value };
    setAppliedFilters(nextApplied);
    setPage(1);
    syncUrl(selectedFeed, nextApplied, 1);
    void loadXmlJobs(selectedFeed, nextApplied, 1);
  };

  const clearFilters = () => {
    setFilters(emptyFilters);
    setAppliedFilters(emptyFilters);
    setPage(1);
    syncUrl(selectedFeed, emptyFilters, 1);
    void loadXmlJobs(selectedFeed, emptyFilters, 1);
  };

  const goPage = (nextPage: number) => {
    setPage(nextPage);
    syncUrl(selectedFeed, appliedFilters, nextPage);
    void loadXmlJobs(selectedFeed, appliedFilters, nextPage);
  };

  const reloadFeeds = useCallback(async () => {
    try {
      const rows = await adminListSyndicationFeeds();
      setFeeds(rows);
    } catch {
      /* keep current feed pills */
    }
  }, []);

  const refreshFeed = async () => {
    if (refreshing) return;
    setRefreshing(true);
    try {
      // Prefer the authenticated admin endpoints — the public /vigyapanam/refresh
      // path re-downloads every feed in the web request and often times out / 500s.
      if (selectedFeed) {
        const feed =
          feeds.find((f) => f.slug === selectedFeed) ??
          (await adminListSyndicationFeeds()).find(
            (f) => f.slug === selectedFeed,
          );
        if (!feed) {
          toast.error("Selected feed not found.");
          return;
        }
        const result = await adminRefreshSyndicationFeed(feed.id);
        toast.success(
          `Refreshed ${feed.name}: ${Number(result.job_count || 0).toLocaleString()} jobs.`,
        );
      } else {
        const targets = feeds.filter((f) => f.is_active);
        const list = targets.length > 0 ? targets : feeds;
        // Sync per-feed refresh stays reliable without a queue worker. Only fall
        // back to the background job when there are many feeds.
        if (list.length > 0 && list.length <= 5) {
          let totalJobs = 0;
          for (const feed of list) {
            const result = await adminRefreshSyndicationFeed(feed.id);
            totalJobs += Number(result.job_count || 0);
          }
          toast.success(
            `Refreshed ${list.length} feed${list.length === 1 ? "" : "s"}: ${totalJobs.toLocaleString()} jobs.`,
          );
        } else {
          const result = await adminRefreshAllSyndicationFeeds();
          toast.success(
            result.queued
              ? result.message ??
                  "Refresh queued. Counts update after the worker finishes."
              : `Merged cache refreshed — ${Number(result.total_in_feed ?? 0).toLocaleString()} jobs.`,
          );
        }
      }
      await reloadFeeds();
      await loadXmlJobs(selectedFeed, appliedFilters, 1);
      setPage(1);
    } catch (err) {
      toast.error(
        err instanceof ApiClientError
          ? err.message
          : "Could not refresh the syndication cache.",
      );
    } finally {
      setRefreshing(false);
    }
  };

  const activeFeed = feeds.find((f) => f.slug === selectedFeed) ?? null;
  const activeFeedName = activeFeed?.name ?? (selectedFeed ? selectedFeed : "All feeds");

  const newestFetched = useMemo(() => {
    let best: string | null = null;
    let bestTs = -1;
    for (const feed of feeds) {
      const raw = feed.last_fetched_at || feed.last_build_date;
      if (!raw) continue;
      const ts = Date.parse(raw);
      if (Number.isFinite(ts) && ts > bestTs) {
        bestTs = ts;
        best = raw;
      }
    }
    return best;
  }, [feeds]);

  const feedBuildDate = formatFeedWhen(
    activeFeed?.last_build_date ||
      (typeof syndicationMeta.lastbuilddate === "string"
        ? syndicationMeta.lastbuilddate
        : null),
  );
  const feedFetchedAt = formatFeedWhen(
    activeFeed?.last_fetched_at || (!selectedFeed ? newestFetched : null),
  );
  const feedDateLine = [
    feedBuildDate ? `Feed of ${feedBuildDate}` : null,
    feedFetchedAt
      ? `${selectedFeed ? "fetched" : "latest fetch"} ${feedFetchedAt}`
      : null,
  ]
    .filter(Boolean)
    .join(" · ");

  const hasActiveFilters = useMemo(
    () => Object.values(appliedFilters).some((v) => v.trim() !== ""),
    [appliedFilters],
  );

  const publicJobsShareUrl = useMemo(() => {
    const q = new URLSearchParams();
    if (selectedFeed) q.set("feed", selectedFeed);
    if (appliedFilters.search.trim()) q.set("search", appliedFilters.search.trim());
    if (appliedFilters.location) q.set("location", appliedFilters.location);
    if (appliedFilters.state) q.set("state", appliedFilters.state);
    if (appliedFilters.country) q.set("country", appliedFilters.country);
    if (appliedFilters.category) q.set("category", appliedFilters.category);
    if (appliedFilters.company) q.set("company", appliedFilters.company);
    if (appliedFilters.jobtype) q.set("jobtype", appliedFilters.jobtype);
    const qs = q.toString();
    return `${SITE_URL}/jobs/${qs ? `?${qs}` : ""}`;
  }, [selectedFeed, appliedFilters]);

  const dumpShareUrl = useMemo(() => {
    const q = new URLSearchParams();
    if (selectedFeed) q.set("feed", selectedFeed);
    if (appliedFilters.search.trim()) q.set("search", appliedFilters.search.trim());
    if (appliedFilters.location) q.set("location", appliedFilters.location);
    if (appliedFilters.state) q.set("state", appliedFilters.state);
    if (appliedFilters.country) q.set("country", appliedFilters.country);
    if (appliedFilters.category) q.set("category", appliedFilters.category);
    if (appliedFilters.company) q.set("company", appliedFilters.company);
    if (appliedFilters.jobtype) q.set("jobtype", appliedFilters.jobtype);
    const qs = q.toString();
    return `${getApiBaseUrl()}/syndication/jobs${qs ? `?${qs}` : ""}`;
  }, [selectedFeed, appliedFilters]);

  const copyText = async (value: string, ok: string) => {
    try {
      await navigator.clipboard.writeText(value);
      toast.success(ok);
    } catch {
      toast.error("Could not copy link.");
    }
  };

  const shareJob = async (job: Record<string, unknown>) => {
    const ref = String(job.reference_id ?? "").trim();
    if (!ref) {
      toast.error("Missing job reference.");
      return;
    }
    const path = syndicatedJobPath(ref);
    const url = `${SITE_URL}${path}`;
    const title = String(job.title ?? "Job");
    const company = companyName(
      typeof job.company === "string" ? job.company : "",
      "",
    );
    try {
      if (typeof navigator !== "undefined" && navigator.share) {
        await navigator.share({
          title,
          text: `Hiring: ${title}${company ? ` at ${company}` : ""}`,
          url,
        });
        return;
      }
    } catch {
      /* cancelled or unavailable */
    }
    await copyText(url, "Job share link copied.");
  };

  const shareFeedView = async () => {
    try {
      if (typeof navigator !== "undefined" && navigator.share) {
        await navigator.share({
          title: `Upclift jobs · ${activeFeedName}`,
          text: hasActiveFilters
            ? `Filtered jobs from ${activeFeedName}`
            : `Jobs from ${activeFeedName}`,
          url: publicJobsShareUrl,
        });
        return;
      }
    } catch {
      /* cancelled */
    }
    await copyText(publicJobsShareUrl, "Feed share link copied.");
  };

  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Jobs</h1>
          <p className="mt-1 text-sm text-slate-400">
            Marketplace listings (database) and XML syndication from JobRapido, WhatsJobs, and other
            configured feeds. Filter by location and more, then share a feed view or any job link.
          </p>
        </div>
        <AdminExportButtons
          filename="jobs-catalog"
          columns={[
            {
              key: "title",
              label: "Title",
              value: (r) => String(r.title ?? r.job_title ?? ""),
            },
            {
              key: "company",
              label: "Company",
              value: (r) =>
                String(r.company ?? r.company_name ?? ""),
            },
            {
              key: "location",
              label: "Location",
              value: (r) => String(r.location ?? r.city ?? ""),
            },
            {
              key: "country",
              label: "Country",
              value: (r) => String(r.country ?? ""),
            },
            {
              key: "category",
              label: "Category",
              value: (r) => String(r.category ?? r.jobtype ?? ""),
            },
            {
              key: "feed",
              label: "Feed",
              value: (r) => String(r.feed_name ?? r.source ?? ""),
            },
          ]}
          rows={sampleSyndicated}
        />
      </div>
      {msg ? <p className="mt-2 text-sm text-amber-300">{msg}</p> : null}

      <section className="mt-8 rounded-xl border border-white/10 bg-white/5 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold">XML syndication</h2>
            <p className="text-sm text-slate-400">
              {loadingXml ? "Loading…" : `${syndicationTotal.toLocaleString()} jobs`}
              {selectedFeed
                ? ` · ${activeFeedName}`
                : syndicationMeta.feed_count != null
                  ? ` · ${String(syndicationMeta.feed_count)} feed(s)`
                  : " · all feeds"}
              {hasActiveFilters ? " · filtered" : ""}
            </p>
            {feedDateLine ? (
              <p className="mt-1 text-xs font-medium text-amber-200/90">
                {feedDateLine}
              </p>
            ) : (
              <p className="mt-1 text-xs text-slate-500">
                Feed date unknown — refresh XML cache to update.
              </p>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void shareFeedView()}
              className="rounded-lg border border-emerald-400/40 bg-emerald-500/10 px-3 py-2 text-sm font-semibold text-emerald-300"
            >
              Share feed view
            </button>
            <button
              type="button"
              onClick={() => void copyText(dumpShareUrl, "Feed dump link copied.")}
              className="rounded-lg border border-white/20 px-3 py-2 text-sm"
            >
              Copy dump URL
            </button>
            <Link
              href={
                selectedFeed
                  ? `/admin/syndication-feeds/?feed=${encodeURIComponent(selectedFeed)}`
                  : "/admin/syndication-feeds"
              }
              className="rounded-lg border border-white/20 px-3 py-2 text-sm"
            >
              Manage XML URLs
            </Link>
            <a
              href={dumpShareUrl}
              target="_blank"
              rel="noreferrer"
              className="rounded-lg border border-white/20 px-3 py-2 text-sm"
            >
              Full feed dump
            </a>
            <button
              type="button"
              onClick={() => void refreshFeed()}
              disabled={refreshing || loadingXml}
              className="rounded-lg border border-white/20 px-3 py-2 text-sm disabled:opacity-50"
            >
              {refreshing ? "Refreshing…" : "Refresh XML cache"}
            </button>
            <Link
              href="/jobs"
              target="_blank"
              rel="noopener noreferrer"
              className="rounded-lg bg-purple-600 px-3 py-2 text-sm font-semibold"
            >
              Public jobs page
            </Link>
          </div>
        </div>

        {activeFeed ? (
          <div className="mt-3 space-y-2 rounded-lg border border-white/10 bg-zinc-950/40 px-3 py-2 text-xs text-slate-400">
            <div className="flex flex-wrap gap-x-4 gap-y-1">
              <span>
                <span className="font-semibold uppercase tracking-wide text-slate-500">
                  Feed date{" "}
                </span>
                {feedBuildDate ?? "—"}
              </span>
              <span>
                <span className="font-semibold uppercase tracking-wide text-slate-500">
                  Last fetched{" "}
                </span>
                {feedFetchedAt ?? "—"}
              </span>
              {activeFeed.last_publisher ? (
                <span>
                  <span className="font-semibold uppercase tracking-wide text-slate-500">
                    Publisher{" "}
                  </span>
                  {activeFeed.last_publisher}
                </span>
              ) : null}
            </div>
            {activeFeed.feed_url ? (
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-semibold uppercase tracking-wide text-slate-500">
                  Source XML
                </span>
                <span className="min-w-0 flex-1 truncate">{activeFeed.feed_url}</span>
                <button
                  type="button"
                  onClick={() => void copyText(activeFeed.feed_url, "XML feed URL copied.")}
                  className="shrink-0 rounded border border-white/15 px-2 py-1 text-[11px] font-semibold text-emerald-300 hover:border-emerald-400/50"
                >
                  Copy XML URL
                </button>
              </div>
            ) : null}
          </div>
        ) : null}

        <div className="mt-4 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => selectFeed("")}
            className={`rounded-full px-3 py-1.5 text-xs font-semibold transition ${
              !selectedFeed
                ? "bg-emerald-500 text-zinc-950"
                : "border border-white/15 bg-white/5 text-slate-300 hover:border-emerald-400/50"
            }`}
          >
            All feeds
          </button>
          {feeds.map((feed) => {
            const when =
              formatFeedWhenShort(feed.last_build_date) ||
              formatFeedWhenShort(feed.last_fetched_at);
            return (
              <button
                key={feed.id}
                type="button"
                title={
                  [
                    feed.last_build_date
                      ? `Feed of ${formatFeedWhen(feed.last_build_date)}`
                      : null,
                    feed.last_fetched_at
                      ? `Fetched ${formatFeedWhen(feed.last_fetched_at)}`
                      : null,
                  ]
                    .filter(Boolean)
                    .join(" · ") || feed.name
                }
                onClick={() => selectFeed(feed.slug)}
                className={`rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                  selectedFeed === feed.slug
                    ? "bg-emerald-500 text-zinc-950"
                    : "border border-white/15 bg-white/5 text-slate-300 hover:border-emerald-400/50"
                }`}
              >
                {feed.name}
                <span className="ml-1 opacity-70">({feed.last_job_count})</span>
                {when ? (
                  <span
                    className={`ml-1.5 block text-[10px] font-medium sm:ml-1 sm:inline ${
                      selectedFeed === feed.slug
                        ? "text-zinc-800"
                        : "text-amber-200/80"
                    }`}
                  >
                    · {when}
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>

        <div className="mt-4 space-y-3 rounded-xl border border-white/10 bg-zinc-950/40 p-3">
          <div className="flex flex-wrap items-end gap-2">
            <label className="flex min-w-[220px] flex-[2] flex-col gap-1 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              Search
              <input
                type="search"
                value={filters.search}
                onChange={(e) => applyFilterField("search", e.target.value)}
                placeholder="Title, company, location…"
                className="rounded-lg border border-white/15 bg-[#1c1b27] px-2.5 py-2 text-sm font-medium normal-case text-zinc-100 placeholder:text-slate-500"
              />
            </label>
            <FilterSelect
              label="Location"
              value={filters.location}
              options={filterOptions.locations ?? []}
              onChange={(v) => applyFilterField("location", v)}
            />
            <FilterSelect
              label="State"
              value={filters.state}
              options={filterOptions.states ?? []}
              onChange={(v) => applyFilterField("state", v)}
            />
            <FilterSelect
              label="Country"
              value={filters.country}
              options={filterOptions.countries ?? []}
              onChange={(v) => applyFilterField("country", v)}
            />
          </div>
          <div className="flex flex-wrap items-end gap-2">
            <FilterSelect
              label="Category"
              value={filters.category}
              options={filterOptions.categories ?? []}
              onChange={(v) => applyFilterField("category", v)}
            />
            <FilterSelect
              label="Company"
              value={filters.company}
              options={filterOptions.companies ?? []}
              onChange={(v) => applyFilterField("company", v)}
            />
            <FilterSelect
              label="Job type"
              value={filters.jobtype}
              options={filterOptions.jobtypes ?? []}
              onChange={(v) => applyFilterField("jobtype", v)}
            />
            <button
              type="button"
              onClick={clearFilters}
              disabled={!hasActiveFilters && !filters.search}
              className="rounded-lg border border-white/20 px-3 py-2 text-sm text-slate-300 disabled:opacity-40"
            >
              Clear filters
            </button>
          </div>
        </div>

        {loadingXml ? (
          <div aria-hidden="true" className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            <Skeleton className="h-44 w-full rounded-2xl" />
            <Skeleton className="h-44 w-full rounded-2xl" />
            <Skeleton className="h-44 w-full rounded-2xl" />
          </div>
        ) : sampleSyndicated.length === 0 ? (
          <p className="mt-4 text-sm text-slate-500">
            No syndicated jobs
            {selectedFeed ? ` for ${activeFeedName}` : ""}
            {hasActiveFilters ? " with these filters" : ""} right now.
          </p>
        ) : (
          <ul className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {sampleSyndicated.map((j) => {
              const ref = String(j.reference_id ?? "");
              const loc =
                String(j.location_label || j.location || "").trim() || "—";
              const company = companyName(
                typeof j.company === "string" ? j.company : "",
                "",
              );
              const stats = lookupStat(jobStats, xmlJobStatKeys(j));
              const jobKey =
                stats.job_key ||
                (ref ? `r:${ref}` : "");
              return (
                <li
                  key={ref || String(j.title)}
                  className="flex flex-col rounded-2xl border border-white/10 bg-[#15141e] p-4"
                >
                  <p className="w-full min-w-0 font-semibold leading-snug text-zinc-50">
                    {String(j.title)}
                  </p>
                  <p className="mt-1.5 text-xs text-slate-400">
                    {company || "Company"} · {loc}
                    {j.category ? ` · ${String(j.category)}` : ""}
                    {j.jobtype ? ` · ${String(j.jobtype)}` : ""}
                  </p>

                  <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
                    <StatCell
                      label="Clicks"
                      value={stats.clicks.toLocaleString()}
                    />
                    <StatCell
                      label="Counted"
                      value={stats.counted_clicks.toLocaleString()}
                    />
                    <StatCell
                      label="Conv."
                      value={stats.conversions.toLocaleString()}
                    />
                    <StatCell
                      label="Creators"
                      value={stats.creators.toLocaleString()}
                    />
                    <StatCell
                      label="Earned"
                      value={formatMoney(stats.earned_usd, "USD", 2)}
                    />
                    <StatCell
                      label="Gross"
                      value={formatMoney(stats.gross_usd, "USD", 2)}
                    />
                  </div>

                  <div className="mt-auto flex flex-wrap gap-2 border-t border-white/10 pt-3">
                    <button
                      type="button"
                      onClick={() => void shareJob(j)}
                      className="rounded-lg border border-white/15 px-3 py-1.5 text-[12px] font-semibold text-[#aeabe8] hover:border-[#aeabe8]/50"
                    >
                      Share
                    </button>
                    <Link
                      href={syndicatedJobPath(ref)}
                      target="_blank"
                      className="rounded-lg border border-white/15 px-3 py-1.5 text-[12px] font-semibold text-slate-300 hover:border-white/30"
                    >
                      Open
                    </Link>
                    {jobKey ? (
                      <Link
                        href={adminPath(
                          `/admin/activity/?panel=jobs&job_key=${encodeURIComponent(jobKey)}`,
                        )}
                        className="rounded-lg border border-white/15 px-3 py-1.5 text-[12px] font-semibold text-slate-300 hover:border-white/30"
                      >
                        Stats
                      </Link>
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ul>
        )}

        {lastPage > 1 ? (
          <div className="mt-4 flex flex-wrap items-center gap-3 text-sm">
            <button
              type="button"
              disabled={page <= 1 || loadingXml}
              onClick={() => goPage(page - 1)}
              className="rounded border border-white/20 px-3 py-1 disabled:opacity-40"
            >
              Prev
            </button>
            <span className="text-slate-400">
              Page {page} / {lastPage}
            </span>
            <button
              type="button"
              disabled={page >= lastPage || loadingXml}
              onClick={() => goPage(page + 1)}
              className="rounded border border-white/20 px-3 py-1 disabled:opacity-40"
            >
              Next
            </button>
          </div>
        ) : null}
      </section>

      <section className="mt-10">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-lg font-bold">Job listings (DB)</h2>
          <Link href={adminPath("/admin/listings")} className="text-sm text-purple-300">
            Manage job listings →
          </Link>
        </div>
        {listings.length === 0 ? (
          <p className="mt-4 text-sm text-slate-500">No DB job listings yet.</p>
        ) : (
          <ul className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {listings.map((l) => {
              const stats = lookupStat(jobStats, [
                `l:${l.id}`,
                `tc:${String(l.title ?? "").toLowerCase()}|${String(l.company_name ?? "").toLowerCase()}`,
              ]);
              return (
                <li
                  key={l.id}
                  className="flex flex-col rounded-2xl border border-white/10 bg-[#15141e] p-4"
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="min-w-0 font-semibold leading-snug text-zinc-50">
                      {l.title}
                    </p>
                    <span className="shrink-0 rounded-full bg-white/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-slate-300">
                      {l.status ?? "active"}
                    </span>
                  </div>
                  <p className="mt-1.5 text-xs text-slate-400">
                    #{l.id} · {l.company_name || "No company"}
                    {l.country_code ? ` · ${l.country_code}` : ""}
                    {l.source ? ` · ${l.source}` : ""}
                  </p>
                  <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
                    <StatCell
                      label="Clicks"
                      value={stats.clicks.toLocaleString()}
                    />
                    <StatCell
                      label="Counted"
                      value={stats.counted_clicks.toLocaleString()}
                    />
                    <StatCell
                      label="Conv."
                      value={stats.conversions.toLocaleString()}
                    />
                    <StatCell
                      label="Creators"
                      value={stats.creators.toLocaleString()}
                    />
                    <StatCell
                      label="Earned"
                      value={formatMoney(stats.earned_usd, "USD", 2)}
                    />
                    <StatCell
                      label="Gross"
                      value={formatMoney(stats.gross_usd, "USD", 2)}
                    />
                  </div>
                  <div className="mt-auto flex flex-wrap gap-2 border-t border-white/10 pt-3">
                    <Link
                      href={adminPath(`/admin/listings/${l.id}/edit`)}
                      className="rounded-lg border border-white/15 px-3 py-1.5 text-[12px] font-semibold text-[#aeabe8] hover:border-[#aeabe8]/50"
                    >
                      Edit
                    </Link>
                    <Link
                      href={adminPath(
                        `/admin/activity/?panel=jobs&job_key=${encodeURIComponent(`l:${l.id}`)}`,
                      )}
                      className="rounded-lg border border-white/15 px-3 py-1.5 text-[12px] font-semibold text-slate-300 hover:border-white/30"
                    >
                      Stats
                    </Link>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </>
  );
}
