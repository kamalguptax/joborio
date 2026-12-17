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
import { SectionSkeleton } from "@/components/ui/Skeleton";
import {
  countPreferenceJobs,
  preferenceTerms,
  type PrefJobCount,
} from "@/lib/jobs/prefJobCount";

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

/**
 * Job preferences form + the total number of live jobs that match them.
 * Used inside the Profile "Preferences" tab (the profile preview sits on the right).
 */
export default function CreatorPreferencesPanel() {
  const [initial, setInitial] = useState<JobPreferencesValues | null>(null);
  const [total, setTotal] = useState<PrefJobCount | null>(null);
  const [countLoading, setCountLoading] = useState(true);
  const [countError, setCountError] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);

  const latestValues = useRef<JobPreferencesValues | null>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const loadCount = useCallback(async (values?: JobPreferencesValues | null) => {
    latestValues.current = values ?? null;
    setCountLoading(true);
    setCountError(null);
    try {
      // Same terms + counter as Campaigns → Jobs, so both screens show one number.
      setTotal(await countPreferenceJobs(preferenceTerms(values)));
    } catch (e) {
      setTotal(null);
      setCountError(e instanceof Error ? e.message : "Could not reach the jobs feed.");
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
      setDirty(true);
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
    setDirty(false);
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
          {dirty && !countLoading ? (
            <p className="mt-1 text-xs text-slate-500">
              Preview for your unsaved changes. Save to update the Jobs page.
            </p>
          ) : null}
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
