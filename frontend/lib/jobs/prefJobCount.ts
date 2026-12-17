import { fetchPublicXmlJobs } from "@/lib/syndication/publicXmlFeed";
import type { SyndicatedJob } from "@/lib/api/syndication";
import { jobMatchesPrefTerm, prefSearchQuery } from "@/lib/jobs/prefMatch";

/** Upper bound on terms searched, so a long preference list stays fast. */
export const MAX_PREF_TERMS = 12;
/** The feed API returns at most this many jobs per page. */
const COUNT_PAGE_SIZE = 100;

type PrefsLike = {
  opportunity_targeting?: { industry?: string[] | null; keywords?: string[] | null } | null;
  opportunity_preferences?: { skills?: string[] | null } | null;
};

export function cleanTerms(list: (string | null | undefined)[] | undefined | null): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of list ?? []) {
    const t = String(raw ?? "").trim();
    if (!t) continue;
    const key = t.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(t);
  }
  return out;
}

/**
 * The terms that decide which jobs match a creator: industries, then keywords, then skills.
 * Preferences (count) and Campaigns → Jobs (list + tab count) must both use this.
 */
export function preferenceTerms(prefs: PrefsLike | null | undefined): string[] {
  return cleanTerms([
    ...cleanTerms(prefs?.opportunity_targeting?.industry),
    ...cleanTerms(prefs?.opportunity_targeting?.keywords),
    ...cleanTerms(prefs?.opportunity_preferences?.skills),
  ]).slice(0, MAX_PREF_TERMS);
}

function jobKey(job: SyndicatedJob): string {
  return String(job.reference_id || job.url || job.title).trim().toLowerCase();
}

/**
 * The one term a job is counted under: the first matching term in preference order.
 * Giving each job a single term is what makes the per-term counts add up to the total.
 */
export function firstMatchingTerm(job: SyndicatedJob, terms: string[]): string | null {
  for (const term of terms) {
    if (jobMatchesPrefTerm(job, term)) return term;
  }
  return null;
}

export type PrefJobCount = {
  count: number;
  /** The matched jobs themselves, so the list can render without fetching again. */
  jobs: SyndicatedJob[];
  /** Jobs per term, each job counted once (under its first matching term). Sums to `count`. */
  byTerm: Record<string, number>;
  /** More jobs exist than one page per term returns: the real total is at least `count`. */
  capped: boolean;
  /** No terms: `count` is every job in the feed. */
  allJobs: boolean;
};

export function uniqueJobs(jobs: SyndicatedJob[]): SyndicatedJob[] {
  const seen = new Set<string>();
  const out: SyndicatedJob[] = [];
  for (const job of jobs) {
    const key = jobKey(job);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push(job);
  }
  return out;
}

/** One page (100 per term) of unique jobs matching any term. Throws only when every request fails. */
export async function fetchPreferenceJobsPage(
  terms: string[],
  page: number,
): Promise<{ jobs: SyndicatedJob[]; more: boolean }> {
  const active = cleanTerms(terms).slice(0, MAX_PREF_TERMS);
  let lastError: unknown = null;
  const results = await Promise.all(
    active.map((term) =>
      fetchPublicXmlJobs({
        page,
        per_page: COUNT_PAGE_SIZE,
        search: prefSearchQuery(term),
        auth: true,
        for_creator: false,
      })
        .then((res) => ({
          jobs: res.jobs.filter((job) => jobMatchesPrefTerm(job, term)),
          more: Boolean(res.meta.has_more),
        }))
        .catch((e) => {
          lastError = e;
          return null;
        }),
    ),
  );

  const lists = results.filter((r): r is { jobs: SyndicatedJob[]; more: boolean } => Boolean(r));
  if (lists.length === 0) {
    throw lastError instanceof Error ? lastError : new Error("Could not reach the jobs feed.");
  }
  return { jobs: uniqueJobs(lists.flatMap((r) => r.jobs)), more: lists.some((r) => r.more) };
}

export function countByTerm(jobs: SyndicatedJob[], terms: string[]): Record<string, number> {
  const byTerm: Record<string, number> = Object.fromEntries(terms.map((t) => [t, 0]));
  for (const job of jobs) {
    const term = firstMatchingTerm(job, terms);
    if (term) byTerm[term] += 1;
  }
  return byTerm;
}

const CACHE_PREFIX = "upclift:pref-jobs:";
const CACHE_TTL_MS = 5 * 60 * 1000;

function readCache(key: string): PrefJobCount | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem(CACHE_PREFIX + key);
    if (!raw) return null;
    const hit = JSON.parse(raw) as { at: number; value: PrefJobCount };
    if (Date.now() - hit.at > CACHE_TTL_MS) {
      window.sessionStorage.removeItem(CACHE_PREFIX + key);
      return null;
    }
    return hit.value;
  } catch {
    return null;
  }
}

function writeCache(key: string, value: PrefJobCount) {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(CACHE_PREFIX + key, JSON.stringify({ at: Date.now(), value }));
  } catch {
    // Storage full or blocked: the next visit just fetches again.
  }
}

/** Unique live jobs matching any of the terms, cached for a few minutes per term set. */
export async function countPreferenceJobs(terms: string[]): Promise<PrefJobCount> {
  const active = cleanTerms(terms).slice(0, MAX_PREF_TERMS);

  if (active.length === 0) {
    const res = await fetchPublicXmlJobs({ page: 1, per_page: 1, auth: true, for_creator: false });
    return {
      count: res.meta.total_in_feed ?? res.meta.total ?? res.jobs.length,
      jobs: [],
      byTerm: {},
      capped: false,
      allJobs: true,
    };
  }

  const cacheKey = active.map((t) => t.toLowerCase()).join("|");
  const cached = readCache(cacheKey);
  if (cached) return cached;

  const { jobs, more } = await fetchPreferenceJobsPage(active, 1);
  const value: PrefJobCount = {
    count: jobs.length,
    jobs,
    byTerm: countByTerm(jobs, active),
    capped: more,
    allJobs: false,
  };
  writeCache(cacheKey, value);
  return value;
}
