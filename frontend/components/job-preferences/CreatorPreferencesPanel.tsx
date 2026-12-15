"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import JobPreferencesForm, {
  type JobPreferencesValues,
} from "@/components/job-preferences/JobPreferencesForm";
import Link from "next/link";
import { Briefcase } from "lucide-react";
import {
  fetchCreatorJobPreferences,
  updateCreatorJobPreferences,
} from "@/lib/api/creator";
import { fetchPublicXmlJobs } from "@/lib/syndication/publicXmlFeed";
import type { SyndicatedJob } from "@/lib/api/syndication";
import { SectionSkeleton } from "@/components/ui/Skeleton";
import { jobMatchesPrefTerm, prefSearchQuery } from "@/lib/jobs/prefMatch";

const MAX_PREF_TERMS = 12;
/** The feed API returns at most this many jobs per page. */
const COUNT_PAGE_SIZE = 100;

const emptyTargeting = {
  keywords: [] as string[],
  industry: [] as string[],
  brands: [] as string[],
  audience_type: [] as string[],
  work_mode: [] as string[],
  currency: "USD",
};

const emptyPrefs = {
  salary_min: null as number | null,
  salary_max: null as number | null,
  experience: [] as string[],
  duration: null as string | null,
  education: [] as string[],
  skills: [] as string[],
};

function cleanTerms(list: string[] | undefined | null): string[] {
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

function uniqueXmlJobs(jobs: SyndicatedJob[]): SyndicatedJob[] {
  const seen = new Set<string>();
  const out: SyndicatedJob[] = [];
  for (const job of jobs) {
    const key = String(job.reference_id || job.url || job.title)
      .trim()
      .toLowerCase();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push(job);
  }
  return out;
}

/**
 * Job preferences form + the total number of live jobs that match them.
 * Used inside the Profile "Preferences" tab (the profile preview sits on the right).
 */
export default function CreatorPreferencesPanel() {
  const [initial, setInitial] = useState<JobPreferencesValues | null>(null);
  const [total, setTotal] = useState<{ count: number; capped: boolean; allJobs: boolean } | null>(null);
  const [countLoading, setCountLoading] = useState(true);
  const [countError, setCountError] = useState<string | null>(null);

  const latestValues = useRef<JobPreferencesValues | null>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const loadCount = useCallback(async (values?: JobPreferencesValues | null) => {
    latestValues.current = values ?? null;
    setCountLoading(true);
    setCountError(null);
    let lastError: string | null = null;
    const note = (e: unknown) => {
      lastError = e instanceof Error ? e.message : "Could not reach the jobs feed.";
    };
    try {
      const terms = cleanTerms([
        ...cleanTerms(values?.opportunity_targeting?.industry),
        ...cleanTerms(values?.opportunity_targeting?.keywords),
        // Every skill added widens the match, so the count grows as skills are picked.
        ...cleanTerms(values?.opportunity_preferences?.skills),
      ]).slice(0, MAX_PREF_TERMS);

      if (terms.length > 0) {
        // Same needle search + title/description filter as the Campaigns page.
        const results = await Promise.all(
          terms.map((term) =>
            fetchPublicXmlJobs({
              page: 1,
              per_page: COUNT_PAGE_SIZE,
              search: prefSearchQuery(term),
              auth: true,
              for_creator: false,
            })
              .then((res) => ({
                jobs: res.jobs.filter((job) => jobMatchesPrefTerm(job, term)),
                more: res.meta.has_more,
              }))
              .catch((e) => {
                note(e);
                return null;
              }),
          ),
        );
        const lists = results.filter(
          (r): r is { jobs: SyndicatedJob[]; more: boolean } => Boolean(r),
        );
        if (lists.length > 0) {
          const unique = uniqueXmlJobs(lists.flatMap((r) => r.jobs));
          setTotal({
            count: unique.length,
            // More pages exist than one request returns: the real total is at least this.
            capped: lists.some((r) => r.more),
            allJobs: false,
          });
          return;
        }
      } else {
        // No industry / keyword picked yet: everything in the live feed.
        const res = await fetchPublicXmlJobs({
          page: 1,
          per_page: 1,
          auth: true,
          for_creator: false,
        }).catch((e) => {
          note(e);
          return null;
        });
        if (res) {
          setTotal({
            count: res.meta.total_in_feed ?? res.meta.total ?? res.jobs.length,
            capped: false,
            allJobs: true,
          });
          return;
        }
      }

      setTotal(null);
      if (lastError) setCountError(lastError);
    } finally {
      setCountLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchCreatorJobPreferences()
      .then((p) => {
        const values: JobPreferencesValues = {
          niche_ids: p.niche_ids,
          countries: p.countries ?? [],
          remoteOnly: p.prefer_remote,
          job_types: p.job_types ?? [],
          opportunity_categories: p.opportunity_categories ?? [],
          opportunity_targeting: {
            ...emptyTargeting,
            ...(p.opportunity_targeting ?? {}),
            currency: p.opportunity_targeting?.currency ?? "USD",
          },
          opportunity_preferences: {
            ...emptyPrefs,
            ...(p.opportunity_preferences ?? {}),
            experience: p.opportunity_preferences?.experience ?? [],
            education: p.opportunity_preferences?.education ?? [],
            skills: p.opportunity_preferences?.skills ?? [],
          },
        };
        setInitial(values);
        void loadCount(values);
      })
      .catch(() => {
        const values: JobPreferencesValues = {
          niche_ids: [],
          countries: [],
          remoteOnly: false,
          job_types: [],
          opportunity_categories: [],
          opportunity_targeting: emptyTargeting,
          opportunity_preferences: emptyPrefs,
        };
        setInitial(values);
        void loadCount(values);
      });
  }, [loadCount]);

  // Live count: refresh every minute, and shortly after any (unsaved) change in the form.
  useEffect(() => {
    const id = setInterval(() => {
      if (document.visibilityState === "visible" && latestValues.current) {
        void loadCount(latestValues.current);
      }
    }, 60_000);
    return () => {
      clearInterval(id);
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [loadCount]);

  const onFormChange = useCallback(
    (values: JobPreferencesValues) => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
      debounceRef.current = setTimeout(() => void loadCount(values), 500);
    },
    [loadCount],
  );

  const onSave = async (values: JobPreferencesValues) => {
    await updateCreatorJobPreferences({
      niche_ids: values.niche_ids,
      countries: values.countries,
      prefer_remote: values.remoteOnly,
      job_types: values.job_types,
      opportunity_categories: values.opportunity_categories,
      opportunity_targeting: values.opportunity_targeting,
      opportunity_preferences: values.opportunity_preferences,
    });
    setInitial(values);
    await loadCount(values);
  };

  return (
    <>
      <p className="mb-6 max-w-2xl text-slate-500">
        Set location, industry, skills, and experience level for the opportunities you
        promote. Skills are shown based on the industry you pick. Campaigns use these after you save.
      </p>

      {initial ? (
        <JobPreferencesForm
          initial={initial}
          remoteLabel="Remote jobs only"
          onSave={onSave}
          onChange={onFormChange}
        />
      ) : (
        <SectionSkeleton />
      )}
      {/* Live total, pinned to the bottom of the screen while scrolling */}
      <div className="sticky bottom-3 z-20 mt-6 flex items-center gap-4 rounded-2xl border border-violet-200 bg-violet-50 p-4 shadow-[0_-8px_24px_-12px_rgba(15,23,42,0.25)] sm:p-5">
        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-white text-violet-600 shadow-sm">
          <Briefcase size={22} aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            {total?.allJobs ? "Total jobs available" : "Total jobs matching your preferences"}
          </p>
          <p className="mt-0.5 text-3xl font-bold leading-none text-[#041b55]">
            {countLoading ? "…" : total ? `${total.count.toLocaleString()}${total.capped ? "+" : ""}` : "—"}
          </p>
          {countError && !countLoading ? (
            <p className="mt-1 text-xs text-rose-600">
              Could not load the count ({countError}). Please try again in a minute.
            </p>
          ) : null}
        </div>
        <Link
          href="/creator/campaigns"
          className="shrink-0 text-sm font-semibold text-violet-700 hover:underline"
        >
          View jobs
        </Link>
      </div>

    </>
  );
}
