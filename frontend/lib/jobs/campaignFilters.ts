/** Tab-aware filters for creator Campaigns (Jobs / Courses / Tools). */

export type CampaignFilterOption = {
  id: string;
  label: string;
  needles: string[];
};

export type CampaignFilterField = {
  key: string;
  label: string;
  options: CampaignFilterOption[];
};

const ALL: CampaignFilterOption = { id: "all", label: "All", needles: [] };

function opt(id: string, label: string, needles: string[]): CampaignFilterOption {
  return { id, label, needles };
}

export const JOB_FILTERS: CampaignFilterField[] = [
  {
    key: "jobType",
    label: "Job Type",
    options: [
      ALL,
      opt("full_time", "Full Time", ["full-time", "full time", "fulltime"]),
      opt("part_time", "Part Time", ["part-time", "part time", "parttime"]),
      opt("contract", "Contract", ["contract", "freelance"]),
      opt("internship", "Internship", ["internship", "intern"]),
    ],
  },
  {
    key: "workMode",
    label: "Work Mode",
    options: [
      ALL,
      opt("onsite", "On-site", ["on-site", "onsite", "office"]),
      opt("remote", "Remote", ["remote", "work from home", "wfh"]),
      opt("hybrid", "Hybrid", ["hybrid"]),
    ],
  },
  {
    key: "jobLevel",
    label: "Job Level",
    options: [
      ALL,
      opt("fresher", "Fresher", [
        "fresher",
        "freshers",
        "entry",
        "entry-level",
        "entry level",
        "graduate",
      ]),
      opt("junior", "Junior", ["junior", "0-2", "0–2", "1 year", "2 years"]),
      opt("mid", "Mid Level", ["mid", "mid-level", "mid level", "3-5", "2-5"]),
      opt("senior", "Senior", ["senior", "5+", "5-10", "lead"]),
      opt("executive", "Executive", ["executive", "director", "head of", "vp"]),
    ],
  },
  {
    key: "employmentType",
    label: "Employment Type",
    options: [
      ALL,
      opt("full_time", "Full-time", ["full-time", "full time", "fulltime"]),
      opt("part_time", "Part-time", ["part-time", "part time", "parttime"]),
      opt("contract", "Contract", ["contract"]),
      opt("apprenticeship", "Apprenticeship", ["apprentice", "apprenticeship"]),
    ],
  },
];

export const COURSE_FILTERS: CampaignFilterField[] = [
  {
    key: "courseType",
    label: "Course Type",
    options: [
      ALL,
      opt("online", "Online", ["online", "e-learning", "virtual"]),
      opt("offline", "Offline", ["offline", "in-person", "classroom"]),
      opt("hybrid", "Hybrid", ["hybrid", "blended"]),
    ],
  },
  {
    key: "duration",
    label: "Duration",
    options: [
      ALL,
      opt("1_3", "1–3 Months", ["1-3", "1–3", "1 month", "2 month", "3 month"]),
      opt("3_6", "3–6 Months", ["3-6", "3–6", "4 month", "5 month", "6 month"]),
      opt("6_12", "6–12 Months", ["6-12", "6–12", "9 month", "12 month", "1 year"]),
      opt("12_plus", "12+ Months", ["12+", "18 month", "2 year"]),
    ],
  },
  {
    key: "certification",
    label: "Certification",
    options: [
      ALL,
      opt("yes", "Yes", ["certif", "certificate", "certified"]),
      opt("no", "No", ["no certificate", "uncertified"]),
    ],
  },
];

export const TOOL_FILTERS: CampaignFilterField[] = [
  {
    key: "toolType",
    label: "Tool Type",
    options: [
      ALL,
      opt("productivity", "Productivity", [
        "productivity",
        "workspace",
        "notion",
        "asana",
      ]),
      opt("design", "Design", ["design", "figma", "ui", "ux"]),
      opt("marketing", "Marketing", ["marketing", "seo", "ads", "crm"]),
      opt("developer", "Developer", ["developer", "api", "sdk", "devops", "code"]),
      opt("ai", "AI", ["ai", "gpt", "llm", "machine learning"]),
    ],
  },
  {
    key: "pricing",
    label: "Pricing",
    options: [
      ALL,
      opt("free", "Free", ["free", "freemium", "$0"]),
      opt("paid", "Paid", ["paid", "subscription", "premium"]),
      opt("both", "Free & Paid", ["free", "paid", "freemium", "trial"]),
    ],
  },
];

export type CampaignFilterState = Record<string, string>;

export function emptyFilterState(fields: CampaignFilterField[]): CampaignFilterState {
  const out: CampaignFilterState = {};
  for (const f of fields) out[f.key] = "all";
  return out;
}

export function filtersForTab(
  tab: string,
): CampaignFilterField[] {
  if (tab === "course") return COURSE_FILTERS;
  if (tab === "tools") return TOOL_FILTERS;
  // Jobs + Recent + paid campaign tabs use job-oriented filters
  if (
    tab === "hiring" ||
    tab === "all" ||
    tab === "ppc" ||
    tab === "ppr" ||
    tab === "ppa" ||
    tab === "ppe"
  ) {
    return JOB_FILTERS;
  }
  return JOB_FILTERS;
}

export function optionById(
  field: CampaignFilterField,
  id: string,
): CampaignFilterOption | undefined {
  return field.options.find((o) => o.id === id);
}

/** True when every active (non-all) filter matches the haystack text. */
export function matchesCampaignFilters(
  haystack: string,
  fields: CampaignFilterField[],
  state: CampaignFilterState,
): boolean {
  const text = haystack.toLowerCase();
  for (const field of fields) {
    const id = state[field.key] ?? "all";
    if (!id || id === "all") continue;
    const option = optionById(field, id);
    if (!option || option.needles.length === 0) continue;
    const hit = option.needles.some((n) => text.includes(n.toLowerCase()));
    if (!hit) return false;
  }
  return true;
}

export function feedItemHaystack(parts: Array<string | null | undefined>): string {
  return parts.filter(Boolean).join(" ");
}
