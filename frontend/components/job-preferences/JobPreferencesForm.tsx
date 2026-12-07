"use client";

import { useEffect, useState } from "react";
import { MapPin, Building2, Star } from "lucide-react";
import MultiSelect from "@/components/ui/MultiSelect";
import { toast } from "@/components/ui/Toast";
import { fetchJobMasterFilters } from "@/lib/api/jobMasters";
import {
  EXPERIENCE_LEVELS,
} from "@/lib/jobs/opportunityTypes";

const COUNTRY_OPTIONS = [
  { code: "IN", label: "India" },
  { code: "US", label: "USA" },
  { code: "GB", label: "UK" },
  { code: "CA", label: "Canada" },
  { code: "AU", label: "Australia" },
  { code: "DE", label: "Germany" },
  { code: "AE", label: "UAE" },
];

const POPULAR_COUNTRIES = ["IN", "US", "GB", "CA"] as const;

const INDUSTRY_FALLBACK = [
  "IT",
  "Education",
  "Manufacturing",
  "Healthcare",
  "Technology",
  "Finance",
  "Marketing",
  "Sales",
  "Engineering",
  "E-commerce",
  "Retail",
  "Media",
  "Consulting",
  "Hospitality",
  "Logistics",
];

export type OpportunityTargeting = {
  keywords: string[];
  industry: string[];
  brands: string[];
  audience_type: string[];
  work_mode: string[];
  currency: string;
};

export type OpportunityPreferences = {
  salary_min?: number | null;
  salary_max?: number | null;
  experience: string[];
  duration?: string | null;
  education: string[];
  skills: string[];
};

export type JobPreferencesValues = {
  niche_ids: number[];
  countries: string[];
  remoteOnly: boolean;
  job_types: string[];
  opportunity_categories?: string[];
  opportunity_targeting?: OpportunityTargeting;
  opportunity_preferences?: OpportunityPreferences;
};

const defaultTargeting = (): OpportunityTargeting => ({
  keywords: [],
  industry: [],
  brands: [],
  audience_type: [],
  work_mode: [],
  currency: "USD",
});

const defaultPrefs = (): OpportunityPreferences => ({
  salary_min: null,
  salary_max: null,
  experience: [],
  duration: null,
  education: [],
  skills: [],
});

type Props = {
  initial: JobPreferencesValues;
  remoteLabel: string;
  onSave: (values: JobPreferencesValues) => Promise<void>;
  onJobTypesChange?: (types: string[]) => void;
};

const field =
  "w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm font-medium text-[#2a4570] outline-none focus:border-blue-400 focus:ring-4 focus:ring-blue-500/10";

export default function JobPreferencesForm({
  initial,
  onSave,
  onJobTypesChange,
}: Props) {
  const [countries, setCountries] = useState<string[]>(initial.countries);
  const [regionDraft, setRegionDraft] = useState("");
  const [industries, setIndustries] = useState<string[]>(
    initial.opportunity_targeting?.industry ?? [],
  );
  const [industryOptions, setIndustryOptions] = useState<string[]>(INDUSTRY_FALLBACK);
  const [experience, setExperience] = useState<string[]>(
    initial.opportunity_preferences?.experience?.length
      ? initial.opportunity_preferences.experience
      : initial.opportunity_targeting?.audience_type ?? [],
  );
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setCountries(initial.countries);
    setIndustries(initial.opportunity_targeting?.industry ?? []);
    setExperience(
      initial.opportunity_preferences?.experience?.length
        ? initial.opportunity_preferences.experience
        : initial.opportunity_targeting?.audience_type ?? [],
    );
    onJobTypesChange?.(initial.job_types);
  }, [initial, onJobTypesChange]);

  useEffect(() => {
    let cancelled = false;
    fetchJobMasterFilters()
      .then((res) => {
        if (cancelled) return;
        const fromApi = (res.category ?? [])
          .map((row) => String(row.name ?? "").trim())
          .filter(Boolean);
        if (fromApi.length) {
          setIndustryOptions(
            Array.from(new Set([...INDUSTRY_FALLBACK, ...fromApi])).sort((a, b) =>
              a.localeCompare(b),
            ),
          );
        }
      })
      .catch(() => {
        /* keep fallback */
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const addCountry = (code: string) => {
    const next = code.toUpperCase();
    if (!next) return;
    setCountries((prev) => (prev.includes(next) ? prev : [...prev, next]));
  };

  const toggleExperience = (id: string) => {
    setExperience((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const targeting = {
        ...(initial.opportunity_targeting ?? defaultTargeting()),
        industry: industries,
        audience_type: experience,
      };
      const prefs = {
        ...(initial.opportunity_preferences ?? defaultPrefs()),
        experience,
      };
      await onSave({
        niche_ids: initial.niche_ids,
        countries,
        remoteOnly: initial.remoteOnly,
        job_types: initial.job_types,
        opportunity_categories: initial.opportunity_categories,
        opportunity_targeting: targeting,
        opportunity_preferences: prefs,
      });
      toast.success("Preferences saved.");
    } catch (err) {
      toast.error(
        err instanceof Error && err.message
          ? err.message
          : "Could not save preferences. Please try again.",
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-4">
      {/* Location */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex items-start gap-3">
          <span className="mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-blue-50 text-blue-600">
            <MapPin size={18} strokeWidth={2} />
          </span>
          <div className="min-w-0 flex-1">
            <h3 className="text-[15px] font-bold text-[#041b55]">Location</h3>
            <p className="mt-0.5 text-sm text-slate-500">
              Where is this opportunity available?
            </p>

            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <div className="block text-xs font-semibold text-slate-500">
                Select Country
                <MultiSelect
                  options={COUNTRY_OPTIONS.map((c) => ({
                    value: c.code,
                    label: c.label,
                  }))}
                  value={countries}
                  onChange={(next) =>
                    setCountries(next.map((c) => c.toUpperCase()))
                  }
                  placeholder="Select country"
                  searchPlaceholder="Search country…"
                />
              </div>

              <label className="block text-xs font-semibold text-slate-500">
                Select State / City (Optional)
                <input
                  className={`${field} mt-1.5`}
                  placeholder="State or city"
                  value={regionDraft}
                  onChange={(e) => setRegionDraft(e.target.value)}
                />
              </label>
            </div>

            <p className="mt-3 text-xs text-slate-500">
              Popular:{" "}
              {POPULAR_COUNTRIES.map((code, i) => {
                const label =
                  COUNTRY_OPTIONS.find((c) => c.code === code)?.label ?? code;
                const on = countries.includes(code);
                return (
                  <span key={code}>
                    {i > 0 ? ", " : null}
                    <button
                      type="button"
                      onClick={() =>
                        on
                          ? setCountries((prev) =>
                              prev.filter((c) => c !== code),
                            )
                          : addCountry(code)
                      }
                      className={`font-semibold ${
                        on
                          ? "text-blue-700 underline"
                          : "text-blue-600 hover:underline"
                      }`}
                    >
                      {label}
                    </button>
                  </span>
                );
              })}
            </p>
          </div>
        </div>
      </section>

      {/* Industry */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex items-start gap-3">
          <span className="mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-blue-50 text-blue-600">
            <Building2 size={18} strokeWidth={2} />
          </span>
          <div className="min-w-0 flex-1">
            <h3 className="text-[15px] font-bold text-[#041b55]">Industry</h3>
            <p className="mt-0.5 text-sm text-slate-500">
              Which industry do you focus on?
            </p>

            <div className="mt-4 block text-xs font-semibold text-slate-500">
              Select Industry
              <MultiSelect
                options={industryOptions.map((o) => ({ value: o, label: o }))}
                value={industries}
                onChange={(next) => setIndustries(next.slice(0, 20))}
                placeholder="Select industry"
                searchPlaceholder="Search industry…"
              />
            </div>
          </div>
        </div>
      </section>

      {/* Experience Level */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex items-start gap-3">
          <span className="mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-blue-50 text-blue-600">
            <Star size={18} strokeWidth={2} />
          </span>
          <div className="min-w-0 flex-1">
            <h3 className="text-[15px] font-bold text-[#041b55]">
              Experience Level
            </h3>
            <p className="mt-0.5 text-sm text-slate-500">
              Your audience&apos;s experience
            </p>

            <div className="mt-4 flex flex-wrap gap-2">
              {EXPERIENCE_LEVELS.map((lvl) => {
                const on = experience.includes(lvl.id);
                return (
                  <button
                    key={lvl.id}
                    type="button"
                    onClick={() => toggleExperience(lvl.id)}
                    className={`rounded-full px-3.5 py-2 text-xs font-semibold transition ${
                      on
                        ? "bg-blue-600 text-white"
                        : "border border-slate-200 bg-white text-slate-600 hover:border-blue-300 hover:text-blue-700"
                    }`}
                  >
                    {lvl.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      <button
        type="submit"
        disabled={saving}
        className="rounded-full bg-blue-600 px-6 py-2.5 text-sm font-bold text-white hover:bg-blue-700 disabled:opacity-60"
      >
        {saving ? "Saving…" : "Save preferences"}
      </button>
    </form>
  );
}
