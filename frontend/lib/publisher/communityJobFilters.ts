import { jobMatchesPromoteTypes } from "@/lib/jobs/promoteTypes";

export const COMMUNITY_JOB_TYPES = [
  { id: "full_time", label: "Full-time" },
  { id: "part_time", label: "Part-time" },
  { id: "internship", label: "Internship" },
  { id: "fresher", label: "Fresher" },
  { id: "contract", label: "Contract" },
  { id: "remote", label: "Remote" },
] as const;

export type CommunityJobTypeId = (typeof COMMUNITY_JOB_TYPES)[number]["id"];

export const COMMUNITY_JOB_COUNTRIES = [
  { id: "", label: "Any country" },
  { id: "IN", label: "India" },
  { id: "AE", label: "UAE" },
  { id: "US", label: "USA" },
  { id: "remote", label: "Remote only" },
] as const;

const REMOTE_NEEDLES = [
  "remote",
  "work from home",
  "work-from-home",
  "wfh",
];

const COUNTRY_NEEDLES: Record<string, string[]> = {
  IN: ["india", "in", "bengaluru", "bangalore", "mumbai", "delhi", "hyderabad", "pune", "chennai"],
  AE: ["uae", "dubai", "abu dhabi", "united arab"],
  US: ["usa", "united states", "new york", "california", "texas", "remote us"],
};

export function toggleJobType(
  selected: string[],
  id: string,
): string[] {
  return selected.includes(id)
    ? selected.filter((x) => x !== id)
    : [...selected, id];
}

export function matchesCommunityJobTypes(
  haystack: string,
  types: string[],
): boolean {
  if (types.length === 0) return true;
  const text = haystack.toLowerCase();
  const employment = types.filter((t) => t !== "remote");
  const wantRemote = types.includes("remote");

  const employmentOk =
    employment.length === 0 || jobMatchesPromoteTypes(text, employment);
  const remoteOk =
    !wantRemote || REMOTE_NEEDLES.some((n) => text.includes(n));

  // If only remote selected, employmentOk is true (empty employment).
  // If remote + types: both must pass.
  return employmentOk && remoteOk;
}

export function matchesCommunityCountry(
  parts: {
    country?: string | null;
    location?: string | null;
    location_label?: string | null;
    haystack?: string;
  },
  countryFilter: string,
): boolean {
  if (!countryFilter) return true;
  const hay = [
    parts.country,
    parts.location,
    parts.location_label,
    parts.haystack,
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();

  if (countryFilter === "remote") {
    return REMOTE_NEEDLES.some((n) => hay.includes(n));
  }

  const code = countryFilter.toUpperCase();
  if (hay.includes(code.toLowerCase())) return true;
  const needles = COUNTRY_NEEDLES[code] ?? [];
  return needles.some((n) => hay.includes(n));
}

/** Soft niche match used by community job pickers. */
export function matchesNicheNeedles(
  haystack: string,
  needles: string[],
): boolean {
  if (needles.length === 0) return true;
  const hay = haystack.toLowerCase();
  return needles.some((needle) => {
    if (hay.includes(needle) || needle.includes(hay)) return true;
    return needle
      .split(/[\s/,&-]+/)
      .filter((t) => t.length >= 3)
      .some((token) => hay.includes(token));
  });
}
