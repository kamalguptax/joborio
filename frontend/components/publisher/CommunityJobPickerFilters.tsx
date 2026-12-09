"use client";

import {
  COMMUNITY_JOB_COUNTRIES,
  COMMUNITY_JOB_TYPES,
  toggleJobType,
} from "@/lib/publisher/communityJobFilters";

const field =
  "mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm font-medium text-[#2a4570] outline-none focus:border-violet-400 focus:ring-4 focus:ring-violet-500/10";

type SourceKind = "all" | "job" | "campaign";

type Props = {
  sourceKind: SourceKind;
  onSourceKind: (v: SourceKind) => void;
  programSearch: string;
  onProgramSearch: (v: string) => void;
  onSearchCommit: () => void;
  jobTypes: string[];
  onJobTypes: (v: string[]) => void;
  countryFilter: string;
  onCountryFilter: (v: string) => void;
  restrictToNiches: boolean;
  onRestrictToNiches: (v: boolean) => void;
  nichesSelected: boolean;
};

export default function CommunityJobPickerFilters({
  sourceKind,
  onSourceKind,
  programSearch,
  onProgramSearch,
  onSearchCommit,
  jobTypes,
  onJobTypes,
  countryFilter,
  onCountryFilter,
  restrictToNiches,
  onRestrictToNiches,
  nichesSelected,
}: Props) {
  const showJobExtras = sourceKind !== "campaign";

  return (
    <div className="mt-3 space-y-3">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <label className="block text-xs font-semibold uppercase tracking-wide text-slate-400">
          Source type
          <select
            className={field}
            value={sourceKind}
            onChange={(e) => onSourceKind(e.target.value as SourceKind)}
          >
            <option value="all">All (jobs + campaigns)</option>
            <option value="job">Jobs only</option>
            <option value="campaign">Campaigns only</option>
          </select>
        </label>

        {showJobExtras ? (
          <label className="block text-xs font-semibold uppercase tracking-wide text-slate-400">
            Country / location
            <select
              className={field}
              value={countryFilter}
              onChange={(e) => onCountryFilter(e.target.value)}
            >
              {COMMUNITY_JOB_COUNTRIES.map((c) => (
                <option key={c.id || "any"} value={c.id}>
                  {c.label}
                </option>
              ))}
            </select>
          </label>
        ) : null}

        <label
          className={`block text-xs font-semibold uppercase tracking-wide text-slate-400 ${
            showJobExtras ? "" : "sm:col-span-2 lg:col-span-2"
          }`}
        >
          Search
          <input
            className={field}
            value={programSearch}
            onChange={(e) => onProgramSearch(e.target.value)}
            onBlur={onSearchCommit}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                onSearchCommit();
              }
            }}
            placeholder={
              sourceKind === "job"
                ? "Title, employer, category…"
                : sourceKind === "campaign"
                  ? "Campaign title, employer…"
                  : "Title, employer, type…"
            }
          />
        </label>
      </div>

      {showJobExtras ? (
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">
            Job type
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            {COMMUNITY_JOB_TYPES.map((t) => {
              const on = jobTypes.includes(t.id);
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => onJobTypes(toggleJobType(jobTypes, t.id))}
                  className={`rounded-full px-3 py-1.5 text-xs font-bold transition ${
                    on
                      ? "bg-violet-600 text-white"
                      : "border border-slate-200 bg-white text-slate-700 hover:border-violet-200"
                  }`}
                >
                  {t.label}
                </button>
              );
            })}
            {jobTypes.length > 0 ? (
              <button
                type="button"
                onClick={() => onJobTypes([])}
                className="rounded-full px-3 py-1.5 text-xs font-semibold text-slate-500 hover:underline"
              >
                Clear types
              </button>
            ) : null}
          </div>
        </div>
      ) : null}

      {nichesSelected ? (
        <label className="flex cursor-pointer items-start gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-700">
          <input
            type="checkbox"
            className="mt-0.5 h-4 w-4 accent-violet-600"
            checked={restrictToNiches}
            onChange={(e) => onRestrictToNiches(e.target.checked)}
          />
          <span>
            <span className="font-semibold text-[#2a4570]">
              Only show jobs matching selected niches
            </span>
            <span className="mt-0.5 block text-xs text-slate-500">
              Turn off to browse the full live feed, then pick what you want.
            </span>
          </span>
        </label>
      ) : null}
    </div>
  );
}
