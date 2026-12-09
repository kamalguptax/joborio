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

/** Keep aligned with campaigns / preferences matching. */
function prefNeedles(term: string): string[] {
  const key = term.trim().toLowerCase().replace(/[_/]+/g, " ");
  const map: Record<string, string[]> = {
    engineering: ["engineer", "engineering"],
    marketing: ["marketing", "marketer"],
    sales: ["sales", "seller", "business development"],
    technology: [
      "technology",
      "software",
      "developer",
      "engineer",
      "tech",
      "it ",
    ],
    finance: ["finance", "financial", "accountant", "accounting"],
    accounting: ["account", "accounting", "accountant"],
    healthcare: ["health", "nurse", "medical", "clinical", "healthcare"],
    education: ["education", "teacher", "tutor", "academic", "school", "college"],
    "e-commerce": [
      "e-commerce",
      "ecommerce",
      "e commerce",
      "retail",
      "marketplace",
      "shopify",
      "amazon",
    ],
    ecommerce: [
      "e-commerce",
      "ecommerce",
      "e commerce",
      "retail",
      "marketplace",
    ],
    "content writing": ["content", "copywrit", "writer", "writing", "blog"],
    "data & analytics": ["data", "analytics", "analyst", "bi ", "sql"],
    "data analyst": ["data analyst", "analytics", "analyst"],
    devops: ["devops", "sre", "kubernetes", "docker", "ci/cd"],
    "customer support": ["support", "customer success", "helpdesk", "bpo"],
    "business development": ["business development", "bdm", "bde", "sales"],
    design: ["design", "designer", "ui", "ux"],
    hr: ["hr", "recruiter", "talent", "human resources"],
    qa: ["qa", "quality", "tester", "test engineer", "assurance"],
    quality: ["qa", "quality", "tester", "test engineer", "assurance"],
  };
  if (map[key]) return map[key];
  const compact = key.replace(/[\s-]+/g, "");
  if (map[compact]) return map[compact];
  const parts = key.split(/\s+/).filter((p) => p.length >= 3);
  return parts.length > 0 ? [key, ...parts] : [key];
}

function jobHaystack(job: SyndicatedJob): string {
  return [
    job.title,
    job.company,
    job.category,
    job.jobtype,
    job.location,
    job.location_label,
    job.description_text,
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
}

function jobMatchesAnyPref(job: SyndicatedJob, terms: string[]): boolean {
  if (terms.length === 0) return true;
  const hay = jobHaystack(job);
  return terms.some((term) =>
    prefNeedles(term).some((n) => hay.includes(n.toLowerCase())),
  );
}

function sortPreferredFirst(
  jobs: SyndicatedJob[],
  terms: string[],
): SyndicatedJob[] {
  if (terms.length === 0) return jobs;
  return [...jobs].sort((a, b) => {
    const aHit = jobMatchesAnyPref(a, terms) ? 1 : 0;
    const bHit = jobMatchesAnyPref(b, terms) ? 1 : 0;
    return bHit - aHit;
  });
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
      terms: string[],
      append: boolean,
    ): Promise<{ count: number; hasMore: boolean }> => {
      // Full live feed — preferences only reorder matches to the top.
      // Preference-only search was capping Post Studio (~40) while hundreds sat in feed.
      const res = await fetchPublicXmlJobs({
        page: nextPage,
        per_page: PAGE_SIZE,
        auth: true,
        for_creator: false,
      });

      const sorted = sortPreferredFirst(res.jobs, terms);
      setXmlJobs((prev) => {
        const merged = append
          ? mergeJobs(prev, sorted)
          : mergeJobs([], sorted);
        return sortPreferredFirst(merged, terms);
      });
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
        if (terms.length === 0) setPreferredCount(null);

        let loaded = 0;
        for (let p = 1; p <= INITIAL_PAGES; p += 1) {
          const batch = await loadFeedPage(p, terms, p > 1).catch(() => ({
            count: 0,
            hasMore: false,
          }));
          loaded += batch.count;
          if (!batch.hasMore || batch.count === 0) break;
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

  useEffect(() => {
    if (searchTerms.length === 0) {
      setPreferredCount(null);
      return;
    }
    setPreferredCount(
      xmlJobs.filter((job) => jobMatchesAnyPref(job, searchTerms)).length,
    );
  }, [xmlJobs, searchTerms]);

  const onLoadMore = useCallback(() => {
    if (loadingMore || !hasMore) return;
    setLoadingMore(true);
    loadFeedPage(page + 1, searchTerms, true)
      .catch(() => undefined)
      .finally(() => setLoadingMore(false));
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
      const preferred =
        searchTerms.length > 0 && jobMatchesAnyPref(job, searchTerms);
      out.push({
        id: `xml-${job.reference_id}`,
        title: job.title,
        subtitle: [
          preferred ? "Matches preferences" : null,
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
