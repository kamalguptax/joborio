"use client";

import { useCallback, useEffect, useState } from "react";
import JobPreferencesForm, {
  type JobPreferencesValues,
} from "@/components/job-preferences/JobPreferencesForm";
import PreferredJobsList, {
  type PreferredJobPreview,
} from "@/components/job-preferences/PreferredJobsList";
import {
  fetchCreatorJobPreferences,
  fetchCreatorPreferredJobs,
  updateCreatorJobPreferences,
} from "@/lib/api/creator";
import { fetchMe } from "@/lib/api/auth";
import { rememberPublicCode } from "@/lib/auth/session";
import { fetchPublicXmlJobs } from "@/lib/syndication/publicXmlFeed";
import type { SyndicatedJob } from "@/lib/api/syndication";
import { listingJobPath } from "@/lib/staticExport";
import { mapOpportunityCategory } from "@/lib/home/opportunityCards";
import { formatMoney } from "@/lib/money";
import { SectionSkeleton } from "@/components/ui/Skeleton";
import PageHeader from "@/components/layout/PageHeader";

const PREVIEW_LIMIT = 3;
const MAX_PREF_TERMS = 6;
const DEFAULT_PPC_RATE = 0.01;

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

function xmlToPreview(jobs: SyndicatedJob[]): PreferredJobPreview[] {
  return jobs.slice(0, PREVIEW_LIMIT).map((job) => {
    const cat = mapOpportunityCategory(
      job.category,
      job.jobtype,
      job.title,
      job.description_text,
    );
    const rate = Number(job.ppc_rate_usd ?? DEFAULT_PPC_RATE);
    return {
      id: job.reference_id || job.url || job.title,
      referenceId: job.reference_id || null,
      title: job.title,
      company: job.company || "Company",
      location:
        job.location_label ||
        [job.location, job.country].filter(Boolean).join(", ") ||
        "—",
      href: job.reference_id
        ? null
        : job.url || null,
      jobtype: job.jobtype || null,
      badge:
        cat === "course" ? "Course" : cat === "tools" ? "Tools" : "Job",
      rateLabel: `${formatMoney(rate)} / click`,
    };
  });
}

export default function CreatorJobPreferencesPage() {
  const [initial, setInitial] = useState<JobPreferencesValues | null>(null);
  const [jobs, setJobs] = useState<PreferredJobPreview[]>([]);
  const [jobsLoading, setJobsLoading] = useState(true);
  const [publicCode, setPublicCode] = useState<string | null>(null);

  const loadJobs = useCallback(async (values?: JobPreferencesValues | null) => {
    setJobsLoading(true);
    try {
      const industry = cleanTerms(values?.opportunity_targeting?.industry);
      const keywords = cleanTerms(values?.opportunity_targeting?.keywords);
      // Newest industry first so preview leans on what they just picked.
      const terms = cleanTerms([
        ...[...industry].reverse(),
        ...keywords,
      ]).slice(0, MAX_PREF_TERMS);

      if (terms.length > 0) {
        const perTerm =
          terms.length === 1
            ? PREVIEW_LIMIT
            : Math.max(2, Math.ceil(PREVIEW_LIMIT / terms.length) + 1);
        const results = await Promise.all(
          terms.map((term) =>
            fetchPublicXmlJobs({
              page: 1,
              per_page: perTerm,
              search: term,
              auth: true,
              for_creator: false,
            }).catch(() => null),
          ),
        );
        let merged: SyndicatedJob[] = [];
        for (const res of results) {
          if (res?.jobs?.length) merged = [...merged, ...res.jobs];
        }
        const unique = uniqueXmlJobs(merged);
        if (unique.length > 0) {
          setJobs(xmlToPreview(unique));
          return;
        }
      }

      // Fallback: platform preferred listings (niches / countries).
      const listings = await fetchCreatorPreferredJobs().catch(() => []);
      if (listings.length > 0) {
        setJobs(
          listings.slice(0, PREVIEW_LIMIT).map((job) => ({
            id: String(job.id),
            title: job.title,
            company: job.company_name ?? "Company",
            location:
              job.location_label ??
              (job.is_remote ? "Remote" : job.country_code ?? "—"),
            href: listingJobPath(job.id),
          })),
        );
        return;
      }

      // Last resort: a few unfiltered feed jobs so the section is never empty after prefs exist.
      if ((values?.opportunity_categories?.length ?? 0) > 0 || terms.length > 0) {
        const res = await fetchPublicXmlJobs({
          page: 1,
          per_page: PREVIEW_LIMIT,
          auth: true,
          for_creator: false,
        }).catch(() => null);
        if (res?.jobs?.length) {
          setJobs(xmlToPreview(res.jobs));
          return;
        }
      }

      setJobs([]);
    } finally {
      setJobsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchMe()
      .then((user) => setPublicCode(rememberPublicCode(user)))
      .catch(() => setPublicCode(null));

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
        void loadJobs(values);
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
        void loadJobs(values);
      });
  }, [loadJobs]);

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
    await loadJobs(values);
  };

  return (
    <>
      <div className="mb-8">
        <PageHeader title="Preferences" backHref="/creator/profile" backLabel="Profile" />
        <p className="mt-2 max-w-2xl text-slate-500">
          Industry, keywords, categories, and filters for the opportunities you
          promote. Campaigns and Post Studio use these same selections after you
          save.
        </p>
      </div>

      {initial ? (
        <JobPreferencesForm
          initial={initial}
          remoteLabel="Remote jobs only"
          onSave={onSave}
        />
      ) : (
        <SectionSkeleton />
      )}

      <div className="mt-10">
        <h2 className="text-lg font-bold">Preferred jobs for you</h2>
        <p className="mt-1 text-sm text-slate-500">
          A few jobs matching your saved industry &amp; keywords. Open Campaigns
          for the full list.
        </p>
        <div className="mt-4">
          <PreferredJobsList
            jobs={jobs}
            loading={jobsLoading}
            publicCode={publicCode}
            emptyHint="Save industry & keywords above to see matching jobs."
            viewMoreHref="/creator/campaigns"
          />
        </div>
      </div>
    </>
  );
}
