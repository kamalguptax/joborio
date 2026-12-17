"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { programMedia } from "@/components/campaigns/CampaignMedia";
import PostStudioClient from "@/components/post-studio/PostStudioClient";
import { fetchMe } from "@/lib/api/auth";
import {
  fetchCreatorCampaigns,
  fetchCreatorJobPreferences,
  fetchTrackLink,
  type CreatorCampaignRow,
} from "@/lib/api/creator";
import type { SyndicatedJob } from "@/lib/api/syndication";
import { rememberPublicCode } from "@/lib/auth/session";
import { formatMoney } from "@/lib/money";
import { mapOpportunityCategory } from "@/lib/home/opportunityCards";
import {
  extractSkillsFromText,
  type PostStudioPick,
} from "@/lib/postStudio/templates";
import {
  countPreferenceJobs,
  fetchPreferenceJobsPage,
  preferenceTerms,
} from "@/lib/jobs/prefJobCount";
import { fetchPublicXmlJobs } from "@/lib/syndication/publicXmlFeed";
import { shareJobUrl } from "@/lib/tracking/subid";

const PAGE_SIZE = 50;
/** Prefetch a few pages so Post Studio opens with a full board. */
const INITIAL_PAGES = 3;

function campaignListingId(program: CreatorCampaignRow["program"]): number {
  const nested = Number(program.listing?.id ?? 0);
  if (nested > 0) return nested;
  return Number((program as { listing_id?: number }).listing_id ?? 0);
}

function rateWord(model: string): string {
  if (model === "ppc") return "click";
  if (model === "ppr") return "signup";
  if (model === "ppe") return "engagement";
  return "application";
}

function mergeJobs(
  existing: SyndicatedJob[],
  incoming: SyndicatedJob[],
): SyndicatedJob[] {
  const seen = new Set(
    existing.map((j) => String(j.reference_id ?? "").toLowerCase()),
  );
  const out = [...existing];
  for (const job of incoming) {
    const key = String(job.reference_id ?? "").toLowerCase();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push(job);
  }
  return out;
}

export default function CreatorPostStudioPage() {
  const [campaigns, setCampaigns] = useState<CreatorCampaignRow[]>([]);
  const [xmlJobs, setXmlJobs] = useState<SyndicatedJob[]>([]);
  const [publicCode, setPublicCode] = useState<string | null>(null);
  const [trackUrls, setTrackUrls] = useState<Record<number, string>>({});
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [totalJobs, setTotalJobs] = useState<number | null>(null);
  const [totalInFeed, setTotalInFeed] = useState<number | null>(null);
  const [preferredCount, setPreferredCount] = useState<number | null>(null);
  const [searchTerms, setSearchTerms] = useState<string[]>([]);

  const loadFeedPage = useCallback(
    async (
      nextPage: number,
      append: boolean,
    ): Promise<{ count: number; hasMore: boolean }> => {
      const res = await fetchPublicXmlJobs({
        page: nextPage,
        per_page: PAGE_SIZE,
        auth: true,
        for_creator: false,
      });

      setXmlJobs((prev) =>
        append ? mergeJobs(prev, res.jobs) : mergeJobs([], res.jobs),
      );
      setPage(nextPage);
      const more = Boolean(res.meta.has_more);
      setHasMore(more);
      const feedTotal =
        res.meta.total_in_feed != null
          ? Number(res.meta.total_in_feed)
          : res.meta.total != null
            ? Number(res.meta.total)
            : null;
      setTotalInFeed(feedTotal);
      // Jobs tab / load-more use the full feed size.
      setTotalJobs(
        feedTotal ??
          (res.meta.total != null ? Number(res.meta.total) : res.jobs.length),
      );
      return { count: res.jobs.length, hasMore: more };
    },
    [],
  );

  useEffect(() => {
    setLoading(true);
    setError(null);
    Promise.all([
      fetchCreatorCampaigns().catch(() => [] as CreatorCampaignRow[]),
      fetchCreatorJobPreferences().catch(() => null),
      fetchMe()
        .then((user) => rememberPublicCode(user))
        .catch(() => null),
    ])
      .then(async ([camp, prefs, code]) => {
        setCampaigns(camp);
        setPublicCode(code);

        const terms = preferenceTerms(prefs);
        setSearchTerms(terms);

        let loaded = 0;
        if (terms.length > 0) {
          // Same count and job set as Profile → Preferences and Campaigns → Jobs.
          const counted = await countPreferenceJobs(terms);
          setXmlJobs(counted.jobs);
          setPage(1);
          setHasMore(counted.capped);
          setTotalJobs(counted.count);
          setTotalInFeed(null);
          setPreferredCount(counted.count);
          loaded = counted.jobs.length;
        } else {
          setPreferredCount(null);
          for (let p = 1; p <= INITIAL_PAGES; p += 1) {
            const batch = await loadFeedPage(p, p > 1).catch(() => ({
              count: 0,
              hasMore: false,
            }));
            loaded += batch.count;
            if (!batch.hasMore || batch.count === 0) break;
          }
        }

        if (!camp.length && loaded === 0) {
          setError(
            "No campaigns or jobs yet. Check the live feed, or save preferences and refresh.",
          );
        }
      })
      .catch(() => setError("Could not load Post Studio data."))
      .finally(() => setLoading(false));
  }, [loadFeedPage]);

  const onLoadMore = useCallback(() => {
    if (loadingMore || !hasMore) return;
    setLoadingMore(true);
    const next =
      searchTerms.length > 0
        ? fetchPreferenceJobsPage(searchTerms, page + 1).then(({ jobs, more }) => {
            setXmlJobs((prev) => mergeJobs(prev, jobs));
            setPage(page + 1);
            setHasMore(more);
          })
        : loadFeedPage(page + 1, true).then(() => undefined);
    next.catch(() => undefined).finally(() => setLoadingMore(false));
  }, [hasMore, loadFeedPage, loadingMore, page, searchTerms]);

  useEffect(() => {
    let cancelled = false;
    const pairs = campaigns
      .map((row) => ({
        programId: row.program.id,
        listingId: campaignListingId(row.program),
      }))
      .filter((p) => p.listingId > 0);
    if (pairs.length === 0) {
      setTrackUrls({});
      return;
    }
    Promise.all(
      pairs.map(async ({ programId, listingId }) => {
        try {
          const res = await fetchTrackLink(listingId);
          return [programId, res.tracked_url] as const;
        } catch {
          return null;
        }
      }),
    ).then((results) => {
      if (cancelled) return;
      const next: Record<number, string> = {};
      for (const item of results) {
        if (item) next[item[0]] = item[1];
      }
      setTrackUrls(next);
    });
    return () => {
      cancelled = true;
    };
  }, [campaigns]);

  const items = useMemo(() => {
    const out: PostStudioPick[] = [];

    for (const row of campaigns) {
      const p = row.program;
      const model = String(p.pricing_model ?? "ppc").toLowerCase();
      const promo = String(p.promotion_type ?? "job").toLowerCase();
      const badge =
        promo === "course"
          ? "Course"
          : promo === "tool"
            ? "Tools"
            : model.toUpperCase();
      const url =
        trackUrls[p.id] ||
        (typeof p.post_url === "string" && p.post_url ? p.post_url : "");
      if (!url) continue;
      const media = programMedia(
        p as unknown as Record<string, unknown>,
      );
      out.push({
        id: `camp-${p.id}`,
        title: p.title,
        subtitle: `${badge} campaign`,
        badge,
        rateText: `${formatMoney(Number(p.rate_usd ?? 0))} / ${rateWord(model)}`,
        shareUrl: url,
        category: promo,
        brandName: media.brandName || undefined,
        brandLogoUrl: media.logoUrl,
        creativeUrl: media.creativeUrl,
        company: media.brandName || undefined,
        summary:
          promo === "course"
            ? `Explore this ${badge.toLowerCase()} opportunity and grow your skills with a tracked Upclift link.`
            : "Open role / campaign worth sharing with your audience.",
      });
    }

    for (const job of xmlJobs) {
      const cat = mapOpportunityCategory(job.category, job.jobtype, job.title);
      const badge = "Job";
      const rate = Number(job.ppc_rate_usd ?? 0.01);
      const location = job.location_label || job.location || "";
      const code = publicCode || "CREATOR";
      out.push({
        id: `xml-${job.reference_id}`,
        title: job.title,
        subtitle: [
          searchTerms.length > 0 ? "Matches preferences" : null,
          job.company,
          location,
        ]
          .filter(Boolean)
          .join(" · "),
        badge,
        rateText: `${formatMoney(rate)} / click`,
        shareUrl: shareJobUrl(code, job.reference_id, job),
        company: job.company || undefined,
        location: location || undefined,
        experience: job.experience || undefined,
        qualification: job.education || undefined,
        salary: job.salary || undefined,
        jobType: job.jobtype || undefined,
        category: job.category || cat || undefined,
        skills: extractSkillsFromText(job.description_text),
        summary: job.company
          ? `${job.company} is looking for skilled professionals${location ? ` in ${location}` : ""} to join the team.`
          : undefined,
      });
    }

    return out;
  }, [campaigns, xmlJobs, publicCode, trackUrls, searchTerms]);

  return (
    <PostStudioClient
      items={items}
      loading={loading}
      error={error}
      audienceLabel="creators"
      totalJobs={totalJobs}
      totalInFeed={totalInFeed}
      preferredCount={preferredCount}
      hasMore={hasMore}
      loadingMore={loadingMore}
      onLoadMore={onLoadMore}
      emptyHint="No jobs in the live feed right now. Try again shortly, or open Campaigns."
    />
  );
}
