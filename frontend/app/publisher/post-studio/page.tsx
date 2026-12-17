"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import PostStudioClient from "@/components/post-studio/PostStudioClient";
import { fetchMe } from "@/lib/api/auth";
import { fetchNiches } from "@/lib/api/creator";
import {
  fetchPublisherAssignments,
  fetchPublisherCommunities,
  fetchPublisherMarketplace,
  fetchPublisherSettings,
  type MarketplaceCampaign,
  type PublisherAssignment,
} from "@/lib/api/publisher";
import type { SyndicatedJob } from "@/lib/api/syndication";
import { rememberPublicCode } from "@/lib/auth/session";
import { APP_URL } from "@/lib/config";
import { mapOpportunityCategory } from "@/lib/home/opportunityCards";
import { jobMatchesPrefTerm } from "@/lib/jobs/prefMatch";
import { formatMoney } from "@/lib/money";
import {
  extractSkillsFromText,
  type PostStudioPick,
} from "@/lib/postStudio/templates";
import { fetchPublicXmlJobs } from "@/lib/syndication/publicXmlFeed";
import { shareDestinationUrl, shareJobUrl } from "@/lib/tracking/subid";

const PAGE_SIZE = 50;
const INITIAL_PAGES = 3;

function siteBase(): string {
  if (typeof window !== "undefined" && window.location?.origin) {
    return window.location.origin.replace(/\/$/, "");
  }
  return (APP_URL || "https://upclift.com").replace(/\/$/, "");
}

function rateWord(model: string): string {
  const m = model.toLowerCase();
  if (m === "ppc") return "click";
  if (m === "ppr") return "signup";
  if (m === "ppe") return "engagement";
  return "application";
}

function isJobCampaign(row: {
  pricing_model?: string | null;
  promotion_type?: string | null;
  source_kind?: string | null;
}): boolean {
  const kind = String(row.source_kind ?? "").toLowerCase();
  const promo = String(row.promotion_type ?? "").toLowerCase();
  return kind === "job" || promo === "job";
}

function campaignBadge(row: {
  pricing_model?: string | null;
  promotion_type?: string | null;
  source_kind?: string | null;
}): string {
  const promo = String(row.promotion_type ?? "").toLowerCase();
  if (promo === "course") return "Course";
  if (promo === "tool") return "Tools";
  // Job programs must land in the Jobs tab (not PPC/PPR).
  if (isJobCampaign(row)) return "Job";
  const model = String(row.pricing_model ?? "ppc").toUpperCase();
  return model || "Campaign";
}

/** Publisher / network tracked share — never /creator/ paths. */
function publisherShareUrl(
  publicCode: string,
  campaignId: number,
  destination?: string | null,
): string {
  const code = publicCode.trim();
  const dest = (destination || "").trim();
  if (code && dest.startsWith("https://")) {
    return shareDestinationUrl(code, dest, {
      title: undefined,
      referenceId: `campaign:${campaignId}`,
    });
  }
  const params = new URLSearchParams({
    code: code || "PUBLISHER",
    subid: code || "PUBLISHER",
    ref: `campaign:${campaignId}`,
  });
  return `${siteBase()}/go/?${params.toString()}`;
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

function jobMatchesAnyPref(job: SyndicatedJob, terms: string[]): boolean {
  if (terms.length === 0) return false;
  return terms.some((term) => jobMatchesPrefTerm(job, term));
}

function sortPreferredFirst(
  jobs: SyndicatedJob[],
  terms: string[],
): SyndicatedJob[] {
  if (terms.length === 0) return jobs;
  const matched: SyndicatedJob[] = [];
  const rest: SyndicatedJob[] = [];
  for (const job of jobs) {
    if (jobMatchesAnyPref(job, terms)) matched.push(job);
    else rest.push(job);
  }
  return [...matched, ...rest];
}

export default function PublisherPostStudioPage() {
  const [campaigns, setCampaigns] = useState<MarketplaceCampaign[]>([]);
  const [assignments, setAssignments] = useState<PublisherAssignment[]>([]);
  const [xmlJobs, setXmlJobs] = useState<SyndicatedJob[]>([]);
  const [publicCode, setPublicCode] = useState<string>("");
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
      // Hard for_publisher filter was wiping Jobs to 0 when niches were narrow.
      const res = await fetchPublicXmlJobs({
        page: nextPage,
        per_page: PAGE_SIZE,
        auth: true,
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
    Promise.all([
      // Show all live marketplace rows here; Marketplace page still preference-filters.
      fetchPublisherMarketplace({ match_preferences: false }).catch(
        () => [] as MarketplaceCampaign[],
      ),
      fetchPublisherAssignments().catch(() => [] as PublisherAssignment[]),
      fetchPublisherCommunities().catch(() => []),
      fetchPublisherSettings().catch(() => null),
      fetchNiches().catch(() => []),
      fetchMe()
        .then((u) => rememberPublicCode(u) || "")
        .catch(() => ""),
    ])
      .then(async ([c, a, _communities, settings, niches, code]) => {
        setCampaigns(c);
        setAssignments(a);
        setPublicCode(code);

        const nicheIds = new Set(
          (settings?.publisher?.niche_ids ?? []).map((id) => Number(id)),
        );
        const nicheNames = niches
          .filter((n) => nicheIds.has(Number(n.id)))
          .map((n) => String(n.name ?? "").trim())
          .filter(Boolean);
        const terms = nicheNames;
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

        if (!c.length && !a.length && loaded === 0) {
          setError(
            "No campaigns or XML jobs yet. Assign campaigns in Marketplace, or check the live jobs feed.",
          );
        } else {
          setError(null);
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
    void loadFeedPage(page + 1, searchTerms, true)
      .catch(() => null)
      .finally(() => setLoadingMore(false));
  }, [hasMore, loadFeedPage, loadingMore, page, searchTerms]);

  const items = useMemo(() => {
    const out: PostStudioPick[] = [];
    const seen = new Set<number>();

    for (const row of campaigns) {
      seen.add(row.id);
      const model = String(row.pricing_model ?? "ppc").toLowerCase();
      const badge = campaignBadge(row);
      out.push({
        id: `mkt-${row.id}`,
        title: row.title,
        subtitle: row.employer
          ? `${row.employer} · marketplace`
          : "Marketplace campaign",
        badge,
        rateText: `${formatMoney(Number(row.rate_usd ?? 0))} / ${rateWord(model)}`,
        shareUrl: publisherShareUrl(publicCode, row.id, row.destination_url),
        company: row.employer || undefined,
        brandName: row.employer || undefined,
        brandLogoUrl: row.brand_logo_url,
        creativeUrl: row.creative_url,
        location: row.country_code || undefined,
        category: row.category || row.promotion_type || undefined,
        summary: row.employer
          ? `${row.employer} is hiring skilled professionals to join its team.`
          : undefined,
      });
    }

    for (const a of assignments) {
      const programId = Number(a.program?.id ?? 0);
      if (!programId || seen.has(programId)) continue;
      seen.add(programId);
      const model = String(
        a.pricing_model ?? a.program?.pricing_model ?? "ppc",
      ).toLowerCase();
      const title = a.program?.title ?? `Campaign #${programId}`;
      const rate = Number(a.accepted_rate_usd ?? 0);
      const promo = String(
        (a.program as { promotion_type?: string } | null | undefined)
          ?.promotion_type ?? "",
      ).toLowerCase();
      out.push({
        id: `asn-${a.id}`,
        title,
        subtitle: a.community?.name
          ? `Assigned · ${a.community.name}`
          : "Assigned campaign",
        badge: promo === "job" ? "Job" : model.toUpperCase(),
        rateText: rate
          ? `${formatMoney(rate)} / ${rateWord(model)}`
          : undefined,
        shareUrl: publisherShareUrl(
          publicCode,
          programId,
          a.destination_url,
        ),
        brandName: a.brand_name || a.program?.brand_name || undefined,
        brandLogoUrl: a.brand_logo_url ?? a.program?.brand_logo_url,
        creativeUrl: a.creative_url ?? a.program?.creative_url,
        company: a.brand_name || a.program?.brand_name || undefined,
      });
    }

    const code = publicCode || "PUBLISHER";
    for (const job of xmlJobs) {
      const cat = mapOpportunityCategory(
        job.category,
        job.jobtype,
        job.title,
        job.description_text,
      );
      const badge =
        cat === "course" ? "Course" : cat === "tools" ? "Tools" : "Job";
      const rate = Number(job.ppc_rate_usd ?? 0.01);
      const location = job.location_label || job.location || "";
      const preferred =
        searchTerms.length > 0 && jobMatchesAnyPref(job, searchTerms);
      out.push({
        id: `xml-${job.reference_id}`,
        title: job.title,
        subtitle: [
          preferred ? "Matches preferences" : null,
          job.company,
          location,
          "XML job",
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
        category: job.category || undefined,
        skills: extractSkillsFromText(job.description_text),
        summary: job.company
          ? `${job.company} is looking for skilled professionals${location ? ` in ${location}` : ""} to join the team.`
          : undefined,
      });
    }

    return out;
  }, [campaigns, assignments, xmlJobs, publicCode, searchTerms]);

  return (
    <PostStudioClient
      items={items}
      loading={loading}
      error={error}
      audienceLabel="publishers"
      emptyHint="Assign campaigns in Marketplace, or wait for the live jobs feed. Links use your publisher tracking id (not /creator/)."
      totalJobs={totalJobs}
      totalInFeed={totalInFeed}
      preferredCount={preferredCount}
      hasMore={hasMore}
      loadingMore={loadingMore}
      onLoadMore={onLoadMore}
    />
  );
}
