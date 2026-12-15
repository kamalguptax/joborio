"use client";

import {
  BrandLogo,
  CampaignCreative,
  programMedia,
} from "@/components/campaigns/CampaignMedia";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Copy, Check, Pin, EyeOff } from "lucide-react";
import { toast } from "@/components/ui/Toast";
import {
  fetchCreatorCampaigns,
  fetchCreatorJobPreferences,
  fetchCreatorListings,
  fetchTrackLink,
  optInCampaign,
  patchCreatorListing,
  recordJobActivity,
  type CreatorCampaignRow,
  type CreatorListingRow,
} from "@/lib/api/creator";
import { fetchMe } from "@/lib/api/auth";
import type { SyndicatedJob } from "@/lib/api/syndication";
import { fetchPublicXmlJobs } from "@/lib/syndication/publicXmlFeed";
import {
  jobMatchesPrefTerm,
  jobPrefHaystack,
  prefSearchQuery,
} from "@/lib/jobs/prefMatch";
import { shareJobUrl } from "@/lib/tracking/subid";
import { rememberPublicCode } from "@/lib/auth/session";
import {
  mapOpportunityCategory,
  postedAgo,
} from "@/lib/home/opportunityCards";
import { companyName } from "@/lib/jobs/companyName";
import { formatMoney } from "@/lib/money";
import ShareLinkButton from "@/components/share/ShareLinkButton";
import JobDetailModal, {
  type DetailSection,
  type JobDetail,
} from "@/components/campaigns/JobDetailModal";
import PageHeader from "@/components/layout/PageHeader";
import {
  emptyFilterState,
  feedItemHaystack,
  filtersForTab,
  matchesCampaignFilters,
  type CampaignFilterState,
} from "@/lib/jobs/campaignFilters";

type TabId =
  | "all"
  | "ppc"
  | "ppr"
  | "course"
  | "hiring"
  | "tools"
  | "ppa"
  | "ppe";

const TABS: Array<{ id: TabId; label: string }> = [
  { id: "all", label: "Recent" },
  { id: "ppc", label: "PPC" },
  { id: "ppr", label: "PPR" },
  { id: "course", label: "Courses" },
  { id: "hiring", label: "Jobs" },
  { id: "tools", label: "Tools" },
  { id: "ppa", label: "PPA" },
  { id: "ppe", label: "PPE" },
];

const DEFAULT_PPC_RATE = 0.01;
const XML_PAGE_SIZE = 24;
const MAX_PREF_TERMS = 4;
/** How many API pages to scan while hunting title matches for one UI batch. */
const MAX_TITLE_SCAN_PAGES = 10;

function sectionTitle(tab: TabId): string {
  if (tab === "course") return "Courses for you";
  if (tab === "tools") return "Tools for you";
  if (tab === "hiring") return "Jobs for you";
  if (tab === "ppc" || tab === "ppr" || tab === "ppa" || tab === "ppe") {
    return "Campaigns for you";
  }
  return "Picked for you";
}

function campaignSortTs(row: CreatorCampaignRow): number {
  const p = row.program as Record<string, unknown>;
  const raw =
    p.starts_at ?? p.updated_at ?? p.created_at ?? p.published_at ?? null;
  const ts = raw ? Date.parse(String(raw)) : NaN;
  return Number.isFinite(ts) ? ts : 0;
}

function xmlSortTs(job: SyndicatedJob): number {
  const ts = job.publishdate ? Date.parse(job.publishdate) : NaN;
  return Number.isFinite(ts) ? ts : 0;
}

function campaignMatchesTab(row: CreatorCampaignRow, tab: TabId): boolean {
  if (tab === "all") return true;
  const pricing = String(row.program.pricing_model ?? "").toLowerCase();
  const promo = String(row.program.promotion_type ?? "").toLowerCase();
  if (tab === "ppc" || tab === "ppr" || tab === "ppa" || tab === "ppe") {
    return pricing === tab || (tab === "ppe" && promo === "post_promote");
  }
  if (tab === "course") return promo === "course";
  if (tab === "tools") return promo === "tool";
  // Jobs tab is XML feed only — paid PPC/PPR/PPA campaigns stay on their own tabs.
  if (tab === "hiring") return false;
  return true;
}

function listingMatchesTab(listing: CreatorListingRow["listing"], tab: TabId): boolean {
  if (tab === "all") return true;
  const type = String(listing.type ?? "").toLowerCase();
  const cat = mapOpportunityCategory(listing.type, listing.category, listing.title);
  if (tab === "course") return type === "course" || cat === "course";
  if (tab === "tools") return type === "tool" || type === "tools" || cat === "tools";
  if (tab === "hiring") return cat === "hiring" && type !== "course" && type !== "tool";
  // PPC/PPR/PPA/PPE are campaign pricing — listings with rates still show under all/hiring
  if (tab === "ppc") return Number(listing.ppc_rate_usd ?? 0) > 0;
  if (tab === "ppr") return Number(listing.ppr_rate_usd ?? 0) > 0;
  if (tab === "ppa") return Number(listing.ppa_rate_usd ?? 0) > 0;
  return false;
}

function xmlMatchesTab(job: SyndicatedJob, tab: TabId): boolean {
  // WhatJobs/XML rows are jobs. Do not scan description_text — words like
  // "app" / "software" were miscategorizing hiring roles as Tools.
  const cat = mapOpportunityCategory(job.category, job.jobtype, job.title);
  if (tab === "all") return true;
  if (tab === "hiring") return cat !== "course";
  if (tab === "course" || tab === "tools") return cat === tab;
  // PPC/PPR/PPA/PPE tabs are for paid campaigns, not raw XML jobs
  return false;
}

function rateLabel(model: string) {
  if (model === "ppc") return "click";
  if (model === "ppr") return "sign up";
  if (model === "ppe") return "engagement";
  return "application";
}

/** "2026-12-31 00:00:00" → "31 Dec 2026"; anything unparseable is shown as written. */
function formatFeedDate(value?: string | null): string {
  const raw = (value ?? "").trim();
  if (!raw) return "";
  const parsed = Date.parse(raw.includes("T") ? raw : raw.replace(" ", "T"));
  if (Number.isNaN(parsed)) return raw;
  return new Date(parsed).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function campaignRateUsd(program: CreatorCampaignRow["program"], model: string): number {
  const fromProgram = Number(program.rate_usd ?? 0);
  if (fromProgram > 0) return fromProgram;
  const listing = program.listing as
    | {
        ppc_rate_usd?: string | number | null;
        ppr_rate_usd?: string | number | null;
        ppa_rate_usd?: string | number | null;
      }
    | undefined;
  if (!listing) return fromProgram;
  if (model === "ppr") return Number(listing.ppr_rate_usd ?? 0);
  if (model === "ppa") return Number(listing.ppa_rate_usd ?? 0);
  return Number(listing.ppc_rate_usd ?? listing.ppr_rate_usd ?? listing.ppa_rate_usd ?? 0);
}

type LooseRecord = Record<string, unknown>;

function asRecord(value: unknown): LooseRecord {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as LooseRecord)
    : {};
}

function str(value: unknown): string {
  if (value === null || value === undefined) return "";
  if (Array.isArray(value)) return value.map(str).filter(Boolean).join(", ");
  if (typeof value === "object") return "";
  return String(value).trim();
}

/** "a\nb; c" → ["a", "b", "c"] — for bullet lists typed into a textarea. */
function toLines(value: unknown): string[] {
  if (Array.isArray(value)) return value.map(str).filter(Boolean);
  return str(value)
    .split(/\r?\n|;/)
    .map((v) => v.replace(/^[\s•\-–*]+/, "").trim())
    .filter(Boolean);
}

function prettyLabel(key: string): string {
  const spaced = key.replace(/[_-]+/g, " ").trim();
  return spaced.charAt(0).toUpperCase() + spaced.slice(1);
}

function pairsFrom(obj: LooseRecord, skip: string[] = []): Array<{ label: string; value: string }> {
  return Object.entries(obj)
    .filter(([k]) => !skip.includes(k))
    .map(([k, v]) => ({ label: prettyLabel(k), value: str(v) }))
    .filter((p) => p.value);
}

function formatSalaryRange(min: unknown, max: unknown): string {
  const lo = Number(min ?? 0);
  const hi = Number(max ?? 0);
  if (lo > 0 && hi > 0) return `${lo.toLocaleString()} – ${hi.toLocaleString()}`;
  if (hi > 0) return `Up to ${hi.toLocaleString()}`;
  if (lo > 0) return `From ${lo.toLocaleString()}`;
  return "";
}

/** Everything a creator should see about a campaign, built from what the API already sends. */
function buildCampaignDetail(
  p: CreatorCampaignRow["program"],
  model: string,
): Pick<JobDetail, "company" | "location" | "facts" | "description" | "sections"> {
  const listing = asRecord(p.listing);
  const employer = asRecord(p.employer);
  const wizard = asRecord(p.wizard_payload);
  const guide = asRecord(wizard.guidelines);
  const audience = asRecord(wizard.audience_filters);
  const quality = asRecord(wizard.quality);
  const tracking = asRecord(wizard.tracking);
  const categoryFields = asRecord(wizard.category_fields);

  const company =
    str(employer.trading_name) || str(employer.company_name) || str(listing.company_name);
  const location =
    str(listing.location_label) ||
    (listing.is_remote ? "Remote" : "") ||
    str(p.target_countries);

  // Description: program text first, then anything extra — without repeating itself.
  const parts: string[] = [];
  const addPart = (v: unknown) => {
    const t = str(v);
    if (!t) return;
    if (parts.some((x) => x.includes(t) || t.includes(x))) {
      // keep the longer one
      const i = parts.findIndex((x) => x.includes(t) || t.includes(x));
      if (t.length > parts[i].length) parts[i] = t;
      return;
    }
    parts.push(t);
  };
  // The saved `description` can be cut short, so prefer the untouched wizard answers.
  const wizardForm = asRecord(wizard.form);
  const fromForm = [
    "Approved campaign description",
    "Job description",
    "Course description",
    "Description",
  ].map((k) => str(wizardForm[k]));
  if (fromForm.some(Boolean)) {
    fromForm.forEach(addPart);
  } else {
    addPart(p.description);
  }
  addPart(guide.description);
  addPart(listing.description);
  const brief = str(p.engage_brief);

  const startsAt = formatFeedDate(str(p.starts_at));
  const endsAt = formatFeedDate(str(p.ends_at) || str(guide.expiry) || str(listing.expires_at));

  const facts: JobDetail["facts"] = [
    { label: "Starts", value: startsAt },
    { label: "Category", value: str(p.brand_category) || str(listing.category) },
    { label: "Experience", value: str(listing.experience_level) },
    { label: "Salary", value: formatSalaryRange(listing.salary_min, listing.salary_max) },
    { label: "Ends", value: endsAt },
    { label: "Creator tier", value: str(p.min_trust_tier) },
  ];

  const sections: DetailSection[] = [];

  const selling = toLines(guide.selling_points);
  if (selling.length) {
    sections.push({ title: "Key selling points", kind: "highlights", items: selling });
  }

  const actions = toLines(p.engagement_actions).map(prettyLabel);
  const promoteItems = [
    ...toLines(guide.promotional_language).map((t) => `Use this wording: ${t}`),
    ...actions.map((a) => `${a} the post`),
  ];
  const postUrl = str(p.post_url);
  const landing = str(guide.landing_page_url);
  if (brief || promoteItems.length || postUrl || landing) {
    sections.push({
      title: "How to promote",
      kind: "promote",
      text: brief,
      items: promoteItems,
      link: postUrl
        ? { label: "Open the post", url: postUrl }
        : landing
          ? { label: "View landing page", url: landing }
          : undefined,
    });
  }

  const audienceTypes = toLines(wizard.audience_types);
  const audiencePairs = pairsFrom(audience, [
    "excluded_locations",
    "excluded_audience",
    "mandatory_eligibility",
  ]);
  if (audienceTypes.length || audiencePairs.length) {
    sections.push({
      title: "Who this is for",
      kind: "audience",
      items: audienceTypes,
      pairs: audiencePairs,
    });
  }

  const mustHave = [
    ...toLines(audience.mandatory_eligibility),
    ...toLines(p.qualification_rules),
  ];
  const leadFields = toLines(p.required_fields ?? quality.mandatory_lead_fields);
  const rulePairs = [
    { label: "Conversion window", value: str(quality.conversion_window) },
    { label: "Attribution window", value: str(tracking.attribution_window) },
    { label: "Duplicates", value: str(quality.duplicate_policy) },
    { label: "Existing applicants", value: str(quality.existing_applicant_policy) },
    { label: "Lead details needed", value: leadFields.join(", ") },
  ].filter((x) => x.value);
  if (mustHave.length || rulePairs.length) {
    sections.push({
      title: model === "ppc" ? "Click rules" : "What counts as a valid result",
      kind: "rules",
      items: mustHave,
      pairs: rulePairs,
    });
  }

  const avoid = [
    ...toLines(guide.prohibited_claims).map((t) => `Don't claim: ${t}`),
    ...toLines(audience.excluded_audience).map((t) => `Don't target: ${t}`),
    ...toLines(audience.excluded_locations).map((t) => `Not for: ${t}`),
  ];
  if (avoid.length) {
    sections.push({ title: "Please avoid", kind: "avoid", tone: "warn", items: avoid });
  }

  // Skip fields whose text is already shown in the description above.
  const categoryPairs = pairsFrom(categoryFields).filter(
    (pair) => !parts.some((x) => x.includes(pair.value)),
  );
  if (categoryPairs.length) {
    sections.push({ title: "More details", kind: "notes", pairs: categoryPairs });
  }

  const notes = [...toLines(guide.disclaimers), ...toLines(guide.legal_notes)];
  if (notes.length) {
    sections.push({ title: "Disclaimers", kind: "notes", tone: "info", items: notes });
  }

  return {
    company,
    location,
    facts,
    description: parts.join("\n\n"),
    sections,
  };
}

function campaignListingId(program: CreatorCampaignRow["program"]): number {
  const nested = Number(program.listing?.id ?? 0);
  if (nested > 0) return nested;
  return Number((program as { listing_id?: number }).listing_id ?? 0);
}

function cleanPrefList(values: string[] | undefined): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of values ?? []) {
    const t = String(raw ?? "").trim();
    if (!t) continue;
    const key = t.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(t);
  }
  return out;
}

function jobMatchesAnyPref(
  job: Parameters<typeof jobMatchesPrefTerm>[0],
  terms: string[],
): boolean {
  if (terms.length === 0) return true;
  return terms.some((term) => jobMatchesPrefTerm(job, term));
}

function mergeXmlJobs(
  existing: SyndicatedJob[],
  incoming: SyndicatedJob[],
): SyndicatedJob[] {
  return uniqueSyndicatedJobs([...existing, ...incoming]);
}

export default function CreatorCampaignsPage() {
  const [rows, setRows] = useState<CreatorListingRow[]>([]);
  const [campaigns, setCampaigns] = useState<CreatorCampaignRow[]>([]);
  const [xmlJobs, setXmlJobs] = useState<SyndicatedJob[]>([]);
  const [publicCode, setPublicCode] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<number | null>(null);
  const [copiedXml, setCopiedXml] = useState<string | null>(null);
  const [copiedCampaign, setCopiedCampaign] = useState<number | null>(null);
  const [detail, setDetail] = useState<
    { kind: "xml"; job: SyndicatedJob } | { kind: "campaign"; row: CreatorCampaignRow } | null
  >(null);
  const closeDetail = useCallback(() => setDetail(null), []);
  const [trackUrls, setTrackUrls] = useState<Record<number, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [xmlError, setXmlError] = useState<string | null>(null);
  const [xmlFeedNote, setXmlFeedNote] = useState<string | null>(null);
  const [tab, setTab] = useState<TabId>("all");
  const activeFilterFields = useMemo(() => filtersForTab(tab), [tab]);
  const [filterState, setFilterState] = useState<CampaignFilterState>(() =>
    emptyFilterState(filtersForTab("all")),
  );
  const [search, setSearch] = useState("");

  useEffect(() => {
    setFilterState(emptyFilterState(filtersForTab(tab)));
  }, [tab]);
  const [xmlPage, setXmlPage] = useState(1);
  const [xmlHasMore, setXmlHasMore] = useState(false);
  const [xmlLoadingMore, setXmlLoadingMore] = useState(false);
  const [xmlLoading, setXmlLoading] = useState(false);
  const [xmlTotal, setXmlTotal] = useState<number | null>(null);
  const [xmlInFeed, setXmlInFeed] = useState<number | null>(null);
  const [prefIndustry, setPrefIndustry] = useState<string[]>([]);
  const [prefKeywords, setPrefKeywords] = useState<string[]>([]);
  /** "" = all saved preferences (same combined set as Preferences). */
  const [prefFilter, setPrefFilter] = useState<string>("");
  const [prefCounts, setPrefCounts] = useState<Record<string, number>>({});
  /** Hide numeric chips until every preference count has resolved. */
  const [prefCountsReady, setPrefCountsReady] = useState(false);
  /** Hide tab totals until campaigns + listings + first XML page are in. */
  const [tabCountsReady, setTabCountsReady] = useState(false);

  const allPrefTerms = useMemo(
    () => cleanPrefList([...prefIndustry, ...prefKeywords]),
    [prefIndustry, prefKeywords],
  );

  const prefCountCacheKey = (terms: string[]) =>
    `upclift_pref_counts_v2:${terms.map((t) => t.toLowerCase()).sort().join("|")}`;

  const activeXmlTerms = useMemo(() => {
    if (prefFilter) return [prefFilter];
    return allPrefTerms;
  }, [allPrefTerms, prefFilter]);

  const load = () => {
    fetchCreatorListings()
      .then(setRows)
      .catch(() => setError("Could not load your listings. Complete onboarding."));
    fetchCreatorCampaigns()
      .then(setCampaigns)
      .catch(() => setCampaigns([]));
  };

  const loadXmlPage = useCallback(
    async (nextPage: number, terms: string[], append: boolean) => {
      const active = terms.slice(0, MAX_PREF_TERMS);
      if (active.length === 0) {
        const res = await fetchPublicXmlJobs({
          page: nextPage,
          per_page: XML_PAGE_SIZE,
          auth: true,
          for_creator: false,
        });
        const unique = uniqueSyndicatedJobs(res.jobs);
        setXmlJobs((prev) => (append ? mergeXmlJobs(prev, unique) : unique));
        setXmlPage(nextPage);
        setXmlHasMore(Boolean(res.meta.has_more));
        setXmlTotal(
          res.meta.total != null ? Number(res.meta.total) : unique.length,
        );
        setXmlInFeed(
          res.meta.total_in_feed != null
            ? Number(res.meta.total_in_feed)
            : null,
        );
        return unique.length;
      }

      // Title filter drops most API hits — keep scanning pages until we fill
      // a batch (or run out). Tab count = loaded matches, not raw API total.
      const perTerm =
        active.length === 1
          ? 50
          : Math.max(12, Math.floor(50 / active.length));
      let lastFetched = nextPage - 1;
      let hasMore = true;
      let inFeed: number | null = null;
      let batch: SyndicatedJob[] = [];
      let scanned = 0;

      while (
        batch.length < XML_PAGE_SIZE &&
        hasMore &&
        scanned < MAX_TITLE_SCAN_PAGES
      ) {
        scanned += 1;
        lastFetched += 1;
        const results = await Promise.all(
          active.map((term) =>
            fetchPublicXmlJobs({
              page: lastFetched,
              per_page: perTerm,
              search: prefSearchQuery(term),
              auth: true,
              for_creator: false,
            }).then((res) => ({ term, res })),
          ),
        );

        let pageHasMore = false;
        for (const { term, res } of results) {
          if (res.meta.total_in_feed != null) {
            inFeed = Number(res.meta.total_in_feed);
          }
          if (res.meta.has_more) pageHasMore = true;
          const matched = res.jobs.filter((job) =>
            jobMatchesPrefTerm(job, term),
          );
          batch = mergeXmlJobs(batch, matched);
        }
        hasMore = pageHasMore;
        if (!pageHasMore) break;
      }

      setXmlJobs((prev) => {
        const next = append ? mergeXmlJobs(prev, batch) : batch;
        setXmlTotal(next.length);
        return next;
      });
      setXmlPage(lastFetched);
      setXmlHasMore(hasMore);
      setXmlInFeed(inFeed);
      return batch.length;
    },
    [],
  );

  const refreshPrefCounts = useCallback(async (terms: string[]) => {
    if (terms.length === 0) {
      setPrefCounts({});
      setPrefCountsReady(true);
      return {};
    }

    // Instant paint from last visit (same preference set), then refresh.
    try {
      const cached = sessionStorage.getItem(prefCountCacheKey(terms));
      if (cached) {
        const parsed = JSON.parse(cached) as Record<string, number>;
        if (parsed && typeof parsed === "object") {
          setPrefCounts(parsed);
          setPrefCountsReady(true);
        }
      }
    } catch {
      /* ignore cache */
    }

    const rows = await Promise.all(
      terms.map(async (term) => {
        try {
          // Pull a real page and count with the same matcher as the list,
          // so chip totals never disagree with "Jobs for you".
          const res = await fetchPublicXmlJobs({
            page: 1,
            per_page: 50,
            search: prefSearchQuery(term),
            auth: true,
            for_creator: false,
          });
          const matched = res.jobs.filter((job) =>
            jobMatchesPrefTerm(job, term),
          ).length;
          const apiTotal =
            res.meta.total != null ? Number(res.meta.total) : matched;
          // Prefer API total when the first page is full of matches;
          // otherwise use the matched sample so empty chips stay honest.
          const total =
            matched === 0
              ? 0
              : res.jobs.length > 0 && matched < res.jobs.length
                ? matched
                : Math.max(matched, apiTotal);
          return [term, total] as const;
        } catch {
          return [term, 0] as const;
        }
      }),
    );
    const next: Record<string, number> = {};
    for (const [term, total] of rows) next[term] = total;
    setPrefCounts(next);
    setPrefCountsReady(true);
    try {
      sessionStorage.setItem(prefCountCacheKey(terms), JSON.stringify(next));
    } catch {
      /* ignore quota */
    }
    return next;
  }, []);

  useEffect(() => {
    let cancelled = false;
    setTabCountsReady(false);
    setPrefCountsReady(false);

    const listingsP = fetchCreatorListings()
      .then((data) => {
        if (!cancelled) setRows(data);
        return data;
      })
      .catch(() => {
        if (!cancelled) {
          setError("Could not load your listings. Complete onboarding.");
        }
        return [] as CreatorListingRow[];
      });

    const campaignsP = fetchCreatorCampaigns()
      .then((data) => {
        if (!cancelled) setCampaigns(data);
        return data;
      })
      .catch(() => {
        if (!cancelled) setCampaigns([]);
        return [] as CreatorCampaignRow[];
      });

    fetchMe()
      .then((user) => {
        if (!cancelled) setPublicCode(rememberPublicCode(user));
      })
      .catch(() => {
        if (!cancelled) setPublicCode(null);
      });

    (async () => {
      const prefs = await fetchCreatorJobPreferences().catch(() => null);
      if (cancelled) return;

      const industry = cleanPrefList(prefs?.opportunity_targeting?.industry);
      const keywords = cleanPrefList(prefs?.opportunity_targeting?.keywords);
      const terms = cleanPrefList([...industry, ...keywords]);

      // Resolve counts before revealing chips so numbers appear together.
      const countsP = refreshPrefCounts(terms);
      setXmlLoading(true);
      const xmlP = loadXmlPage(1, terms, false)
        .then((count) => {
          if (cancelled) return count;
          setXmlFeedNote(
            terms.length > 0
              ? null
              : "Save industry & keywords in Preferences to personalize Jobs.",
          );
          setXmlError(
            count > 0
              ? null
              : "No XML feed jobs matched. Save industry & keywords in Preferences, then refresh.",
          );
          return count;
        })
        .catch(() => {
          if (cancelled) return 0;
          setXmlJobs([]);
          setXmlFeedNote(null);
          setXmlError(
            "Live jobs could not be loaded. Refresh the page and try again.",
          );
          return 0;
        });

      // Show chip labels right away; counts stay "…" until countsP finishes.
      setPrefIndustry(industry);
      setPrefKeywords(keywords);
      setPrefFilter("");

      await Promise.all([countsP, listingsP, campaignsP, xmlP]);
      if (cancelled) return;

      setXmlLoading(false);
      setTabCountsReady(true);
    })();

    return () => {
      cancelled = true;
    };
  }, [loadXmlPage, refreshPrefCounts]);

  const selectPrefFilter = useCallback(
    (term: string) => {
      setPrefFilter(term);
      setTab("hiring");
      const terms = term ? [term] : allPrefTerms;
      setXmlLoading(true);
      loadXmlPage(1, terms, false)
        .then((count) => {
          setXmlError(
            count > 0
              ? null
              : term
                ? `No jobs found for “${term}".`
                : "No XML feed jobs matched your preferences.",
          );
        })
        .catch(() =>
          setXmlError("Live jobs could not be loaded. Refresh and try again."),
        )
        .finally(() => setXmlLoading(false));
    },
    [allPrefTerms, loadXmlPage],
  );

  const onLoadMoreXml = useCallback(() => {
    if (xmlLoadingMore || !xmlHasMore) return;
    setXmlLoadingMore(true);
    loadXmlPage(xmlPage + 1, activeXmlTerms, true)
      .catch(() => undefined)
      .finally(() => setXmlLoadingMore(false));
  }, [activeXmlTerms, loadXmlPage, xmlHasMore, xmlLoadingMore, xmlPage]);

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

  const q = search.trim().toLowerCase();

  const filteredCampaigns = useMemo(() => {
    const list = campaigns.filter((row) => {
      if (!campaignMatchesTab(row, tab)) return false;
      const hay = feedItemHaystack([
        row.program.title,
        row.program.promotion_type,
        row.program.pricing_model,
        String(row.program.description ?? ""),
      ]);
      if (!matchesCampaignFilters(hay, activeFilterFields, filterState)) {
        return false;
      }
      if (!q) return true;
      return hay.toLowerCase().includes(q);
    });
    return [...list].sort((a, b) => campaignSortTs(b) - campaignSortTs(a));
  }, [campaigns, tab, q, activeFilterFields, filterState]);

  const filteredXml = useMemo(() => {
    const prefTerms = prefFilter ? [prefFilter] : allPrefTerms;
    const list = xmlJobs.filter((job) => {
      if (!xmlMatchesTab(job, tab)) return false;
      // Same matcher as chip counts + XML load (title/company/category/body).
      if (prefTerms.length > 0 && !jobMatchesAnyPref(job, prefTerms)) {
        return false;
      }
      const hay = jobPrefHaystack(job);
      if (!matchesCampaignFilters(hay, activeFilterFields, filterState)) {
        return false;
      }
      if (q && !hay.includes(q)) return false;
      return true;
    });
    return [...list].sort((a, b) => xmlSortTs(b) - xmlSortTs(a));
  }, [xmlJobs, tab, q, prefFilter, allPrefTerms, activeFilterFields, filterState]);

  // Jobs tab = XML jobs only. PPC/PPR/PPA/PPE campaigns use their own tabs.
  const showCampaigns =
    tab === "all" ||
    tab === "ppc" ||
    tab === "ppr" ||
    tab === "ppa" ||
    tab === "ppe" ||
    tab === "course" ||
    tab === "tools";
  const showXml =
    tab === "all" || tab === "hiring" || tab === "course" || tab === "tools";
  const showListings =
    tab === "all" ||
    tab === "course" ||
    tab === "tools" ||
    tab === "ppc" ||
    tab === "ppr" ||
    tab === "ppa";

  type FeedItem =
    | { kind: "campaign"; row: CreatorCampaignRow; sortAt: number }
    | { kind: "xml"; job: SyndicatedJob; sortAt: number };

  const mergedFeed = useMemo(() => {
    const items: FeedItem[] = [];
    if (showCampaigns) {
      for (const row of filteredCampaigns) {
        items.push({ kind: "campaign", row, sortAt: campaignSortTs(row) });
      }
    }
    if (showXml) {
      for (const job of filteredXml) {
        items.push({ kind: "xml", job, sortAt: xmlSortTs(job) });
      }
    }
    items.sort((a, b) => b.sortAt - a.sortAt);
    return items;
  }, [filteredCampaigns, filteredXml, showCampaigns, showXml]);

  const filteredRows = useMemo(() => {
    return rows.filter(({ listing }) => {
      if (!listingMatchesTab(listing, tab)) return false;
      const hay = feedItemHaystack([
        listing.title,
        listing.company_name,
        listing.type,
        listing.category,
        listing.location_label,
        listing.is_remote ? "remote" : "",
        listing.description,
      ]);
      if (!matchesCampaignFilters(hay, activeFilterFields, filterState)) {
        return false;
      }
      if (q && !hay.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [rows, tab, q, activeFilterFields, filterState]);

  const ensureJoined = (programId: number, alreadyJoined: boolean) => {
    if (alreadyJoined) return;
    void optInCampaign(programId)
      .then(() => load())
      .catch(() => undefined);
  };

  const trackedRefs = useRef(new Set<string>());

  const trackXml = (job: SyndicatedJob) => {
    if (trackedRefs.current.has(job.reference_id)) return;
    trackedRefs.current.add(job.reference_id);
    void recordJobActivity({
      reference_id: job.reference_id,
      action: "view",
      title: job.title,
      company: job.company,
      category: mapOpportunityCategory(job.category, job.jobtype, job.title),
      source: "creator_campaigns",
    }).catch(() => undefined);
  };

  const copy = async (url: string, id: number) => {
    await navigator.clipboard.writeText(url);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const toggle = async (
    listingId: number,
    field: "is_pinned" | "is_hidden",
    value: boolean,
  ) => {
    try {
      await patchCreatorListing(listingId, { [field]: value });
      toast.success(
        field === "is_pinned"
          ? value
            ? "Listing pinned to your page."
            : "Listing unpinned."
          : value
            ? "Listing hidden from your page."
            : "Listing is visible again.",
      );
      load();
    } catch {
      toast.error("Could not update the listing. Please try again.");
    }
  };

  const detailView: JobDetail | null = (() => {
    if (!detail) return null;
    if (detail.kind === "xml") {
      const job = detail.job;
      const cat = mapOpportunityCategory(
        job.category,
        job.jobtype,
        job.title,
        job.description_text,
      );
      return {
        title: job.title,
        badges: [
          cat === "course" ? "Course" : cat === "tools" ? "Tools" : "Job",
          job.jobtype,
        ].filter(Boolean),
        company: companyName(job.company, "Company"),
        location: job.location_label || job.location || "Remote",
        posted: postedAgo(job.publishdate).replace(/^Posted\s+/i, ""),
        rate: formatMoney(Number(job.ppc_rate_usd ?? DEFAULT_PPC_RATE)),
        rateUnit: "per click",
        facts: [
          { label: "Job type", value: job.jobtype },
          { label: "Category", value: job.category },
          { label: "Salary", value: job.salary },
          { label: "Experience", value: job.experience },
          { label: "Education", value: job.education },
          { label: "Expires", value: formatFeedDate(job.expirydate) },
        ],
        description: job.description_text,
        descriptionHtml: job.description_html,
        shareUrl: publicCode ? shareJobUrl(publicCode, job.reference_id, job) : "",
        onShare: () => trackXml(job),
      };
    }
    const { row } = detail;
    const p = row.program;
    const model = String(p.pricing_model ?? "ppc").toLowerCase();
    const extra = buildCampaignDetail(p, model);
    return {
      title: p.title,
      badges: [model.toUpperCase(), String(p.promotion_type ?? "job").replace(/_/g, " ")],
      rate: formatMoney(campaignRateUsd(p, model)),
      rateUnit: `per ${rateLabel(model)}`,
      ...extra,
      shareUrl: trackUrls[p.id] ?? "",
      onShare: () => ensureJoined(p.id, row.joined),
    };
  })();

  return (
    <>
      {detailView ? <JobDetailModal detail={detailView} onClose={closeDetail} /> : null}
      <PageHeader title="Campaigns" />
      <div className="mb-8">
        <p className="mt-2 max-w-2xl text-slate-500">
          Browse PPC, PPR, courses, jobs, and tools that match you. Share tracked
          links so clicks count on your account.
        </p>
        {publicCode ? (
          <p className="mt-3 inline-flex rounded-full bg-purple-50 px-3 py-1 text-sm font-semibold text-purple-800">
            Your id: {publicCode}
          </p>
        ) : null}
        {xmlFeedNote ? (
          <p className="mt-3 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
            {xmlFeedNote}
          </p>
        ) : null}
      </div>

      <div className="mb-6 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex flex-wrap gap-2">
          {TABS.map((item) => {
            const active = tab === item.id;
            // Jobs: count loaded title matches (API “total” was misleading).
            const hiringCount = xmlJobs.filter((j) =>
              xmlMatchesTab(j, "hiring"),
            ).length;
            const count =
              item.id === "hiring"
                ? hiringCount
                : item.id === "all"
                  ? campaigns.length + xmlJobs.length + rows.length
                  : filteredCountPreview(campaigns, xmlJobs, rows, item.id);
            const countLabel = !tabCountsReady
              ? "…"
              : item.id === "hiring" && xmlHasMore && hiringCount > 0
                ? `${hiringCount.toLocaleString()}+`
                : count.toLocaleString();
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`rounded-full px-4 py-2 text-xs font-bold transition ${
                  active
                    ? "bg-blue-600 text-white"
                    : "border border-slate-200 bg-slate-50 text-slate-600 hover:border-purple-200"
                }`}
              >
                {item.label}
                <span className={`ml-1 ${active ? "text-white/80" : "text-slate-400"}`}>
                  {countLabel}
                </span>
              </button>
            );
          })}
        </div>

        {allPrefTerms.length > 0 ? (
          <div className="mt-4 space-y-3 border-t border-slate-100 pt-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">
                Filter by Preferences
              </p>
              <Link
                href="/creator/profile?tab=preferences"
                className="text-xs font-semibold text-purple-600 hover:underline"
              >
                Edit preferences →
              </Link>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => selectPrefFilter("")}
                disabled={xmlLoading}
                className={`rounded-full px-3 py-1.5 text-xs font-bold transition disabled:opacity-60 ${
                  prefFilter === ""
                    ? "bg-[#2a4570] text-white"
                    : "border border-slate-200 bg-slate-50 text-slate-600 hover:border-purple-200"
                }`}
              >
                All preferences
              </button>
              {prefIndustry.map((term) => {
                const active = prefFilter === term;
                const count = prefCounts[term];
                return (
                  <button
                    key={`ind-${term}`}
                    type="button"
                    onClick={() => selectPrefFilter(term)}
                    disabled={xmlLoading || !prefCountsReady}
                    className={`rounded-full px-3 py-1.5 text-xs font-bold transition disabled:opacity-60 ${
                      active
                        ? "bg-emerald-600 text-white"
                        : "border border-emerald-200 bg-emerald-50 text-emerald-900 hover:border-emerald-300"
                    }`}
                    title="Industry from Preferences"
                  >
                    {term}
                    <span className={`ml-1 ${active ? "text-white/80" : "opacity-70"}`}>
                      ({prefCountsReady && count != null ? count.toLocaleString() : "…"})
                    </span>
                  </button>
                );
              })}
              {prefKeywords.map((term) => {
                const active = prefFilter === term;
                const count = prefCounts[term];
                return (
                  <button
                    key={`kw-${term}`}
                    type="button"
                    onClick={() => selectPrefFilter(term)}
                    disabled={xmlLoading || !prefCountsReady}
                    className={`rounded-full px-3 py-1.5 text-xs font-bold transition disabled:opacity-60 ${
                      active
                        ? "bg-violet-600 text-white"
                        : "border border-violet-200 bg-violet-50 text-violet-900 hover:border-violet-300"
                    }`}
                    title="Keyword from Preferences"
                  >
                    {term}
                    <span className={`ml-1 ${active ? "text-white/80" : "opacity-70"}`}>
                      ({prefCountsReady && count != null ? count.toLocaleString() : "…"})
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        ) : (
          <p className="mt-3 rounded-xl border border-dashed border-slate-200 px-3 py-2 text-sm text-slate-500">
            No industry/keywords saved yet.{" "}
            <Link
              href="/creator/profile?tab=preferences"
              className="font-semibold text-purple-600 underline"
            >
              Set them in Preferences
            </Link>
          </p>
        )}

        <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {activeFilterFields.map((field) => (
            <label
              key={field.key}
              className="block text-xs font-semibold text-[#2a4570]"
            >
              {field.label}
              <select
                value={filterState[field.key] ?? "all"}
                onChange={(e) =>
                  setFilterState((prev) => ({
                    ...prev,
                    [field.key]: e.target.value,
                  }))
                }
                className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm font-semibold text-[#2a4570] outline-none focus:border-blue-400 focus:ring-4 focus:ring-blue-500/10"
              >
                {field.options.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.id === "all" ? `All ${field.label.toLowerCase()}` : opt.label}
                  </option>
                ))}
              </select>
            </label>
          ))}
          <label className="block text-xs font-semibold text-[#2a4570] sm:col-span-2 lg:col-span-1 xl:col-span-2">
            Search
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Title, company, campaign…"
              className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm font-medium text-[#2a4570] outline-none placeholder:text-slate-400 focus:border-blue-400 focus:ring-4 focus:ring-blue-500/10"
            />
          </label>
        </div>
      </div>

      {showCampaigns || showXml ? (
        <div className="mb-10">
          <div className="mb-4">
            <h2 className="text-lg font-bold">{sectionTitle(tab)}</h2>
          </div>

          {mergedFeed.length > 0 ? (
            <>
            <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {mergedFeed.map((item) => {
                if (item.kind === "campaign") {
                  const row = item.row;
                  const p = row.program;
                  const model = String(p.pricing_model ?? "ppc").toLowerCase();
                  const promo = String(p.promotion_type ?? "job");
                  const url = trackUrls[p.id] ?? "";
                  const media = programMedia(p);
                  return (
                    <li key={`camp-${p.id}`} className="h-full">
                      <article className="flex h-full flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                        <CampaignCreative
                          src={media.creativeUrl}
                          alt={`${p.title} creative`}
                          className="mb-4 aspect-[16/9]"
                        />
                        {media.brandName || media.logoUrl ? (
                          <div className="mb-3 flex items-center gap-2.5">
                            <BrandLogo
                              src={media.logoUrl}
                              name={media.brandName || "Brand"}
                              size={36}
                              tone="light"
                            />
                            <span className="truncate text-sm font-semibold text-slate-600">
                              {media.brandName}
                            </span>
                          </div>
                        ) : null}
                        <div className="flex flex-wrap gap-2">
                          <span className="rounded-full bg-purple-50 px-2 py-0.5 text-[10px] font-bold uppercase text-purple-700">
                            {model}
                          </span>
                          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold uppercase text-slate-600">
                            {promo}
                          </span>
                        </div>
                        <h3 className="mt-3 line-clamp-2 font-bold text-[#2a4570]">
                          {p.title}
                        </h3>
                        <p className="mt-2 text-sm font-semibold text-purple-600">
                          {formatMoney(
                            (() => {
                              const fromProgram = Number(p.rate_usd ?? 0);
                              if (fromProgram > 0) return fromProgram;
                              const listing = p.listing as
                                | {
                                    ppc_rate_usd?: string | number | null;
                                    ppr_rate_usd?: string | number | null;
                                    ppa_rate_usd?: string | number | null;
                                  }
                                | undefined;
                              if (!listing) return fromProgram;
                              if (model === "ppr")
                                return Number(listing.ppr_rate_usd ?? 0);
                              if (model === "ppa")
                                return Number(listing.ppa_rate_usd ?? 0);
                              return Number(
                                listing.ppc_rate_usd ??
                                  listing.ppr_rate_usd ??
                                  listing.ppa_rate_usd ??
                                  0,
                              );
                            })(),
                          )}{" "}
                          / {rateLabel(model)}
                          <span className="ml-1 text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                            offer rate
                          </span>
                        </p>
                        <div className="mt-auto flex flex-wrap gap-2 pt-4">
                          <button
                            type="button"
                            onClick={() => setDetail({ kind: "campaign", row })}
                            className="inline-flex h-8 items-center justify-center rounded-full border border-slate-200 bg-white px-3 text-xs font-bold leading-none text-[#2a4570] transition hover:border-violet-200 hover:text-violet-700"
                          >
                            View more
                          </button>
                          {url ? (
                            <ShareLinkButton
                              url={url}
                              title={p.title}
                              urlOnly
                              onShare={() => ensureJoined(p.id, row.joined)}
                              className="inline-flex h-8 items-center justify-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 text-xs font-bold leading-none text-[#2a4570]"
                            />
                          ) : null}
                          <button
                            type="button"
                            disabled={!url}
                            onClick={() => {
                              ensureJoined(p.id, row.joined);
                              void navigator.clipboard.writeText(url);
                              setCopiedCampaign(p.id);
                              setTimeout(() => setCopiedCampaign(null), 2000);
                            }}
                            className="inline-flex items-center gap-1 rounded-full bg-[#2a4570] px-3 py-1.5 text-xs font-bold text-white disabled:opacity-50"
                          >
                            {copiedCampaign === p.id ? (
                              <>
                                <Check size={14} /> Copied
                              </>
                            ) : (
                              <>
                                <Copy size={14} /> Copy link
                              </>
                            )}
                          </button>
                        </div>
                      </article>
                    </li>
                  );
                }

                const job = item.job;
                const shareUrl = publicCode
                  ? shareJobUrl(publicCode, job.reference_id, job)
                  : "";
                const cat = mapOpportunityCategory(
                  job.category,
                  job.jobtype,
                  job.title,
                  job.description_text,
                );
                const xmlRate = Number(job.ppc_rate_usd ?? DEFAULT_PPC_RATE);
                return (
                  <li key={job.reference_id} className="h-full">
                    <article className="flex h-full flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                      <div className="flex flex-wrap gap-2">
                        <span className="rounded-full bg-violet-50 px-2 py-0.5 text-[10px] font-bold uppercase text-violet-700">
                          {cat === "course"
                            ? "Course"
                            : cat === "tools"
                              ? "Tools"
                              : "Job"}
                        </span>
                        {job.jobtype ? (
                          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-600">
                            {job.jobtype}
                          </span>
                        ) : null}
                      </div>
                      <h3 className="mt-3 line-clamp-2 font-bold text-[#2a4570]">
                        {job.title}
                      </h3>
                      <p className="mt-2 text-sm font-semibold text-purple-600">
                        {formatMoney(xmlRate)} / click
                      </p>
                      <p className="mt-1 text-xs font-semibold text-emerald-600">
                        {postedAgo(job.publishdate)}
                      </p>
                      <p className="mt-1 text-sm text-slate-500">
                        {companyName(job.company, "Company")} ·{" "}
                        {job.location_label || job.location || "Remote"}
                      </p>
                      <div className="mt-auto flex flex-wrap gap-2 pt-4">
                        <button
                          type="button"
                          onClick={() => {
                            trackXml(job);
                            setDetail({ kind: "xml", job });
                          }}
                          className="inline-flex h-8 items-center justify-center rounded-full border border-slate-200 bg-white px-3 text-xs font-bold leading-none text-[#2a4570] transition hover:border-violet-200 hover:text-violet-700"
                        >
                          View more
                        </button>
                        {shareUrl ? (
                          <ShareLinkButton
                            url={shareUrl}
                            title={job.title}
                            urlOnly
                            onShare={() => trackXml(job)}
                            className="inline-flex h-8 items-center justify-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 text-xs font-bold leading-none text-[#2a4570]"
                          />
                        ) : null}
                        <button
                          type="button"
                          disabled={!shareUrl}
                          onClick={() => {
                            trackXml(job);
                            void navigator.clipboard.writeText(shareUrl);
                            setCopiedXml(job.reference_id);
                            setTimeout(() => setCopiedXml(null), 2000);
                          }}
                          className="inline-flex items-center gap-1 rounded-full bg-[#2a4570] px-3 py-1.5 text-xs font-bold text-white disabled:opacity-50"
                        >
                          {copiedXml === job.reference_id ? (
                            <>
                              <Check size={14} /> Copied
                            </>
                          ) : (
                            <>
                              <Copy size={14} /> Copy link
                            </>
                          )}
                        </button>
                      </div>
                    </article>
                  </li>
                );
              })}
            </ul>
            {xmlHasMore && showXml ? (
              <div className="mt-5 flex justify-center">
                <button
                  type="button"
                  onClick={onLoadMoreXml}
                  disabled={xmlLoadingMore}
                  className="rounded-full border border-purple-200 bg-purple-50 px-6 py-2.5 text-sm font-semibold text-purple-800 disabled:opacity-60"
                >
                  {xmlLoadingMore ? "Loading more…" : "Load more jobs"}
                </button>
              </div>
            ) : null}
            </>
          ) : xmlError &&
            showXml &&
            filteredCampaigns.length === 0 &&
            (tab === "all" || tab === "hiring") ? (
            <p className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
              {xmlError}{" "}
              <Link
                href="/creator/profile?tab=preferences"
                className="font-semibold underline"
              >
                Update preferences
              </Link>
            </p>
          ) : (
            <p className="rounded-xl border border-dashed border-slate-200 px-4 py-6 text-center text-sm text-slate-500">
              No campaigns match these filters.{" "}
              <Link
                href="/creator/profile?tab=preferences"
                className="font-semibold text-purple-600 underline"
              >
                Update preferences
              </Link>
            </p>
          )}
        </div>
      ) : null}

      {showListings ? (
        <>
          <div className="mb-4 flex flex-wrap items-end justify-between gap-2">
            <h2 className="text-lg font-bold">Your page listings</h2>
            <p className="text-xs font-semibold text-slate-400">
              {filteredRows.length} shown
            </p>
          </div>

          {error ? (
            <p className="mb-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
              {error}
            </p>
          ) : null}

          {filteredRows.length > 0 ? (
            <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {filteredRows.map(({ listing, tracked_url, is_pinned, is_hidden }) => (
                <li key={listing.id} className="h-full">
                  <article
                    className={`flex h-full flex-col rounded-2xl border bg-white p-5 shadow-sm ${
                      is_hidden ? "border-slate-100 opacity-60" : "border-slate-200"
                    }`}
                  >
                    <div className="flex flex-wrap gap-2">
                      {is_pinned ? (
                        <span className="rounded-full bg-purple-100 px-2 py-0.5 text-[10px] font-bold text-purple-700">
                          PINNED
                        </span>
                      ) : null}
                      {is_hidden ? (
                        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-500">
                          HIDDEN
                        </span>
                      ) : null}
                      <span className="rounded-full bg-blue-50 px-2 py-0.5 text-[10px] font-bold uppercase text-blue-700">
                        {listing.type || "job"}
                      </span>
                      {Number(listing.ppc_rate_usd ?? 0) > 0 ? (
                        <span className="rounded-full bg-purple-50 px-2 py-0.5 text-[10px] font-bold text-purple-700">
                          PPC
                        </span>
                      ) : null}
                      {Number(listing.ppr_rate_usd ?? 0) > 0 ? (
                        <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                          PPR
                        </span>
                      ) : null}
                    </div>
                    <h2 className="mt-3 line-clamp-2 font-bold text-[#2a4570]">
                      {listing.title}
                    </h2>
                    <p className="mt-2 text-sm text-slate-500">
                      {listing.company_name} ·{" "}
                      {listing.location_label ??
                        (listing.is_remote ? "Remote" : listing.country_code)}
                    </p>
                    <p className="mt-2 text-sm font-semibold text-purple-600">
                      ${Number(listing.ppc_rate_usd ?? listing.ppr_rate_usd ?? listing.ppa_rate_usd ?? DEFAULT_PPC_RATE).toFixed(2)}{" "}
                      /{" "}
                      {Number(listing.ppr_rate_usd ?? 0) > 0
                        ? "signup"
                        : Number(listing.ppa_rate_usd ?? 0) > 0
                          ? "application"
                          : "click"}
                    </p>
                    <div className="mt-auto flex flex-wrap gap-2 pt-4">
                      <button
                        type="button"
                        onClick={() => toggle(listing.id, "is_pinned", !is_pinned)}
                        className="inline-flex items-center gap-1 rounded-full border border-slate-200 px-3 py-1.5 text-xs font-semibold"
                      >
                        <Pin size={14} />
                        {is_pinned ? "Unpin" : "Pin"}
                      </button>
                      <button
                        type="button"
                        onClick={() => toggle(listing.id, "is_hidden", !is_hidden)}
                        className="inline-flex items-center gap-1 rounded-full border border-slate-200 px-3 py-1.5 text-xs font-semibold"
                      >
                        <EyeOff size={14} />
                        {is_hidden ? "Show" : "Hide"}
                      </button>
                      <ShareLinkButton url={tracked_url} title={listing.title} urlOnly />
                      <button
                        type="button"
                        onClick={() => copy(tracked_url, listing.id)}
                        className="inline-flex items-center gap-1 rounded-full bg-[#2a4570] px-3 py-1.5 text-xs font-bold text-white"
                      >
                        {copiedId === listing.id ? (
                          <>
                            <Check size={14} /> Copied
                          </>
                        ) : (
                          <>
                            <Copy size={14} /> Copy link
                          </>
                        )}
                      </button>
                    </div>
                  </article>
                </li>
              ))}
            </ul>
          ) : !error ? (
            <p className="text-sm text-slate-500">No listings match these filters.</p>
          ) : null}
        </>
      ) : null}
    </>
  );
}

function filteredCountPreview(
  campaigns: CreatorCampaignRow[],
  xmlJobs: SyndicatedJob[],
  rows: CreatorListingRow[],
  tab: TabId,
): number {
  const c = campaigns.filter((row) => campaignMatchesTab(row, tab)).length;
  const x = xmlJobs.filter((job) => xmlMatchesTab(job, tab)).length;
  const r = rows.filter(({ listing }) => listingMatchesTab(listing, tab)).length;
  return c + x + r;
}

function uniqueSyndicatedJobs(jobs: SyndicatedJob[]): SyndicatedJob[] {
  const seenRef = new Set<string>();
  const seenFinger = new Set<string>();
  const out: SyndicatedJob[] = [];
  for (const job of jobs) {
    const ref = String(job.reference_id ?? "").toLowerCase().trim();
    const raw = ref.includes(":") ? ref.slice(ref.lastIndexOf(":") + 1) : ref;
    if (ref && (seenRef.has(ref) || (raw && seenRef.has(raw)))) continue;
    const finger = `${job.title ?? ""}|${job.company ?? ""}|${job.location_label || job.location || ""}`
      .toLowerCase()
      .trim();
    if (finger !== "||" && seenFinger.has(finger)) continue;
    if (ref) {
      seenRef.add(ref);
      if (raw) seenRef.add(raw);
    }
    if (finger !== "||") seenFinger.add(finger);
    out.push(job);
  }
  return out;
}
