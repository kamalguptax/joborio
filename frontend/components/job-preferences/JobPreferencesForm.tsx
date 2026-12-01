"use client";

import { useEffect, useMemo, useState } from "react";
import { MapPin, Building2, Star, Globe2 } from "lucide-react";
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
  "w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm font-medium text-[#172b63] outline-none focus:border-blue-400 focus:ring-4 focus:ring-blue-500/10";

export default function JobPreferencesForm({
  initial,
  onSave,
  onJobTypesChange,
}: Props) {
  const [countries, setCountries] = useState<string[]>(initial.countries);
  const [countryDraft, setCountryDraft] = useState("");
  const [regionDraft, setRegionDraft] = useState("");
  const [industries, setIndustries] = useState<string[]>(
    initial.opportunity_targeting?.industry ?? [],
  );
  const [industryDraft, setIndustryDraft] = useState("");
  const [industryOptions, setIndustryOptions] = useState<string[]>(INDUSTRY_FALLBACK);
  const [showIndustryPicker, setShowIndustryPicker] = useState(false);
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

  const availableIndustries = useMemo(
    () =>
      industryOptions.filter(
        (opt) =>
          !industries.some((i) => i.toLowerCase() === opt.toLowerCase()),
      ),
    [industryOptions, industries],
  );

  const addCountry = (code: string) => {
    const next = code.toUpperCase();
    if (!next) return;
    setCountries((prev) => (prev.includes(next) ? prev : [...prev, next]));
    setCountryDraft("");
  };

  const addIndustry = (raw: string) => {
    const label = raw.trim();
    if (!label) return;
    setIndustries((prev) =>
      prev.some((i) => i.toLowerCase() === label.toLowerCase())
        ? prev
        : [...prev, label].slice(0, 20),
    );
    setIndustryDraft("");
    setShowIndustryPicker(false);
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
    } catch {
      toast.error("Could not save preferences. Please try again.");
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
            <h3 className="text-[15px] font-bold text-[#0A2150]">Location</h3>
            <p className="mt-0.5 text-sm text-slate-500">
              Where is this opportunity available?
            </p>

            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <label className="block text-xs font-semibold text-slate-500">
                Select Country
                <div className="relative mt-1.5">
                  <Globe2
                    size={16}
                    className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                  />
                  <select
                    className={`${field} pl-9`}
                    value={countryDraft}
                    onChange={(e) => {
                      const code = e.target.value;
                      setCountryDraft(code);
                      if (code) addCountry(code);
                    }}
                  >
                    <option value="">Select country</option>
                    {COUNTRY_OPTIONS.map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </div>
              </label>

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

            {countries.length > 0 ? (
              <div className="mt-3 flex flex-wrap gap-2">
                {countries.map((code) => {
                  const label =
                    COUNTRY_OPTIONS.find((c) => c.code === code)?.label ?? code;
                  return (
                    <button
                      key={code}
                      type="button"
                      onClick={() =>
                        setCountries((prev) => prev.filter((c) => c !== code))
                      }
                      className="rounded-full bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white"
                    >
                      {label} ×
                    </button>
                  );
                })}
              </div>
            ) : null}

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
            <h3 className="text-[15px] font-bold text-[#0A2150]">Industry</h3>
            <p className="mt-0.5 text-sm text-slate-500">
              Which industry do you focus on?
            </p>

            <label className="mt-4 block text-xs font-semibold text-slate-500">
              Select Industry
              <select
                className={`${field} mt-1.5`}
                value={industryDraft}
                onChange={(e) => {
                  const v = e.target.value;
                  setIndustryDraft(v);
                  if (v) addIndustry(v);
                }}
              >
                <option value="">Select industry</option>
                {availableIndustries.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </label>

            <div className="mt-3 flex flex-wrap gap-2">
              {industries.map((item) => (
                <button
                  key={item}
                  type="button"
                  onClick={() =>
                    setIndustries((prev) => prev.filter((x) => x !== item))
                  }
                  className="rounded-full bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white"
                >
                  {item} ×
                </button>
              ))}
              <button
                type="button"
                onClick={() => setShowIndustryPicker((v) => !v)}
                className="rounded-full border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-100"
              >
                + Add More
              </button>
            </div>

            {showIndustryPicker ? (
              <div className="mt-3 max-h-40 overflow-y-auto rounded-xl border border-slate-200 bg-slate-50 p-2">
                {availableIndustries.length === 0 ? (
                  <p className="px-2 py-1 text-xs text-slate-500">
                    All listed industries are selected.
                  </p>
                ) : (
                  availableIndustries.map((opt) => (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => addIndustry(opt)}
                      className="block w-full rounded-lg px-2.5 py-1.5 text-left text-sm text-[#0A2150] hover:bg-white"
                    >
                      {opt}
                    </button>
                  ))
                )}
              </div>
            ) : null}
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
            <h3 className="text-[15px] font-bold text-[#0A2150]">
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
