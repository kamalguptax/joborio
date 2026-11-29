"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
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
import { fetchPublicXmlJobs } from "@/lib/syndication/publicXmlFeed";
import { shareJobUrl } from "@/lib/tracking/subid";

const PAGE_SIZE = 24;
/** Cap parallel preference searches so Load more stays snappy. */
const MAX_PREF_TERMS = 4;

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

function preferenceTerms(prefs: {
  opportunity_targeting?: { industry?: string[]; keywords?: string[] };
} | null): string[] {
  const industry = prefs?.opportunity_targeting?.industry ?? [];
  const keywords = prefs?.opportunity_targeting?.keywords ?? [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of [...industry, ...keywords]) {
    const t = String(raw ?? "").trim();
    if (!t) continue;
    const key = t.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(t);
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
  const [searchTerms, setSearchTerms] = useState<string[]>([]);

  const loadPreferencePage = useCallback(
    async (nextPage: number, terms: string[], append: boolean) => {
      const active = terms.slice(0, MAX_PREF_TERMS);
      if (active.length === 0) {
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
        setHasMore(Boolean(res.meta.has_more));
        setTotalJobs(
          res.meta.total != null ? Number(res.meta.total) : res.jobs.length,
        );
        setTotalInFeed(
          res.meta.total_in_feed != null
            ? Number(res.meta.total_in_feed)
            : null,
        );
        return res.jobs.length;
      }

      // Same matching idea as Preferences counts: text search per industry/keyword.
      const results = await Promise.all(
        active.map((term) =>
          fetchPublicXmlJobs({
            page: nextPage,
            per_page: Math.max(8, Math.floor(PAGE_SIZE / active.length)),
            search: term,
            auth: true,
            for_creator: false,
          }),
        ),
      );

      let merged: SyndicatedJob[] = [];
      let maxTotal = 0;
      let inFeed: number | null = null;
      let anyMore = false;
      for (const res of results) {
        merged = mergeJobs(merged, res.jobs);
        maxTotal = Math.max(maxTotal, Number(res.meta.total ?? 0));
        if (res.meta.total_in_feed != null) {
          inFeed = Number(res.meta.total_in_feed);
        }
        if (res.meta.has_more) anyMore = true;
      }

      setXmlJobs((prev) =>
        append ? mergeJobs(prev, merged) : mergeJobs([], merged),
      );
      setPage(nextPage);
      setHasMore(anyMore);
      setTotalJobs(maxTotal > 0 ? maxTotal : merged.length);
      setTotalInFeed(inFeed);
      return merged.length;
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

        // Prefer industry/keyword search (matches Preferences counts). for_creator
        // alone was returning ~1 job when niches were narrow / targeting unused.
        const loaded = await loadPreferencePage(1, terms, false).catch(
          () => 0,
        );

        if (!camp.length && loaded === 0) {
          setError(
            "No campaigns or jobs yet. Save industry & keywords in Preferences, then refresh.",
          );
        }
      })
      .catch(() => setError("Could not load Post Studio data."))
      .finally(() => setLoading(false));
  }, [loadPreferencePage]);

  const onLoadMore = useCallback(() => {
    if (loadingMore || !hasMore) return;
    setLoadingMore(true);
    loadPreferencePage(page + 1, searchTerms, true)
      .catch(() => undefined)
      .finally(() => setLoadingMore(false));
  }, [hasMore, loadPreferencePage, loadingMore, page, searchTerms]);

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
      out.push({
        id: `camp-${p.id}`,
        title: p.title,
        subtitle: `${badge} campaign`,
        badge,
        rateText: `${formatMoney(Number(p.rate_usd ?? 0))} / ${rateWord(model)}`,
        shareUrl: url,
        category: promo,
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
        subtitle: [job.company, location].filter(Boolean).join(" · "),
        badge,
        rateText: `${formatMoney(rate)} / click`,
        shareUrl: shareJobUrl(code, job.reference_id),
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
  }, [campaigns, xmlJobs, publicCode, trackUrls]);

  return (
    <PostStudioClient
      items={items}
      loading={loading}
      error={error}
      audienceLabel="creators"
      totalJobs={totalJobs}
      totalInFeed={totalInFeed}
      hasMore={hasMore}
      loadingMore={loadingMore}
      onLoadMore={onLoadMore}
      emptyHint="No jobs matched your filters. Save industry & keywords in Preferences, then refresh Post Studio."
    />
  );
}
