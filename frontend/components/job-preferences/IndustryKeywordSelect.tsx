"use client";

import { useEffect, useMemo, useState } from "react";
import { fetchJobMasterFilters } from "@/lib/api/jobMasters";
import { fetchSyndicatedJobs } from "@/lib/api/syndication";
import MultiSelect, { type MultiSelectOption } from "@/components/ui/MultiSelect";

/** Suggested keywords per industry. Keys are lowercase industry labels. */
const KEYWORDS_BY_INDUSTRY: Record<string, string[]> = {
  engineering: [
    "Software Engineer",
    "Mechanical Engineer",
    "Civil Engineer",
    "Electrical Engineer",
    "Full Stack",
    "Backend",
    "Frontend",
    "DevOps",
    "QA",
    "Embedded Systems",
    "CAD",
    "AutoCAD",
    "Project Engineer",
  ],
  technology: [
    "React",
    "Node.js",
    "Python",
    "Java",
    "Full Stack",
    "Cloud",
    "AWS",
    "DevOps",
    "Data Analyst",
    "Cybersecurity",
    "UI/UX",
    "QA",
    "Product Manager",
  ],
  marketing: [
    "Digital Marketing",
    "SEO",
    "SEM",
    "Content Marketing",
    "Social Media Marketing",
    "Brand Marketing",
    "Performance Marketing",
    "Email Marketing",
    "Google Ads",
    "Meta Ads",
    "Marketing Manager",
    "Growth Marketing",
  ],
  sales: [
    "Inside Sales",
    "Field Sales",
    "B2B Sales",
    "Account Executive",
    "Business Development",
    "Sales Manager",
    "Lead Generation",
    "CRM",
    "Enterprise Sales",
    "Channel Sales",
  ],
  finance: [
    "Financial Analyst",
    "Accounting",
    "Bookkeeping",
    "FP&A",
    "Audit",
    "Taxation",
    "Investment Banking",
    "Treasury",
    "Accounts Payable",
    "Accounts Receivable",
  ],
  accounting: [
    "Accounting",
    "Bookkeeping",
    "GST",
    "Taxation",
    "Audit",
    "CA",
    "Tally",
    "Accounts Payable",
    "Accounts Receivable",
  ],
  healthcare: [
    "Nursing",
    "Clinical Research",
    "Pharmacy",
    "Medical Coding",
    "Healthcare Admin",
    "Physician",
    "Lab Technician",
    "Patient Care",
  ],
  "e-commerce": [
    "Marketplace",
    "Amazon Seller",
    "Shopify",
    "Category Manager",
    "Merchandising",
    "Supply Chain",
    "Customer Support",
    "Growth",
  ],
  retail: [
    "Store Manager",
    "Merchandising",
    "Visual Merchandising",
    "Retail Sales",
    "Inventory",
    "Customer Service",
  ],
  manufacturing: [
    "Production",
    "Quality Control",
    "Lean Manufacturing",
    "Supply Chain",
    "Plant Manager",
    "CNC",
    "Industrial Engineer",
  ],
  media: [
    "Content Writing",
    "Video Editing",
    "Journalism",
    "Graphic Design",
    "Social Media",
    "Copywriting",
    "Producer",
  ],
  telecom: [
    "Network Engineer",
    "RF Engineer",
    "Telecom Sales",
    "NOC",
    "Fiber Optics",
    "5G",
  ],
  consulting: [
    "Management Consulting",
    "Strategy",
    "Business Analyst",
    "Change Management",
    "Advisory",
  ],
  logistics: [
    "Supply Chain",
    "Warehouse",
    "Fleet Management",
    "Procurement",
    "Inventory",
    "Last Mile",
  ],
  "real estate": [
    "Property Sales",
    "Broker",
    "Facility Management",
    "Leasing",
    "Property Manager",
  ],
  travel: [
    "Travel Consultant",
    "Tour Operations",
    "Hospitality",
    "Reservations",
    "Tour Guide",
  ],
  hospitality: [
    "Hotel Management",
    "Front Desk",
    "F&B",
    "Chef",
    "Housekeeping",
    "Guest Relations",
  ],
  fintech: [
    "Payments",
    "Risk",
    "Compliance",
    "Product Manager",
    "Data Analyst",
    "KYC",
    "Lending",
  ],
  edtech: [
    "Curriculum",
    "Instructional Design",
    "Teaching",
    "Content Writing",
    "Student Success",
    "LMS",
  ],
  bfsi: [
    "Banking",
    "Insurance",
    "Underwriting",
    "Relationship Manager",
    "Credit Analyst",
    "Compliance",
  ],
  saas: [
    "Product Manager",
    "Customer Success",
    "Account Executive",
    "SDR",
    "Solutions Engineer",
    "Onboarding",
  ],
  hr: [
    "Talent Acquisition",
    "Recruiter",
    "HRBP",
    "Payroll",
    "People Operations",
    "L&D",
  ],
  design: [
    "UI/UX",
    "Graphic Design",
    "Product Design",
    "Figma",
    "Brand Design",
    "Motion Design",
  ],
};

const GENERAL_KEYWORDS = [
  "React",
  "Node.js",
  "Python",
  "Java",
  "Product Manager",
  "UI/UX",
  "Digital Marketing",
  "Sales",
  "Customer Support",
  "Data Analyst",
  "DevOps",
  "QA",
  "Content Writing",
  "HR",
  "Finance",
  "Accounting",
  "Business Development",
  "Graphic Design",
  "Project Manager",
  "Full Stack",
];

const INDUSTRY_FALLBACK = [
  "Engineering",
  "Marketing",
  "Sales",
  "Technology",
  "Finance",
  "Accounting",
  "Fintech",
  "EdTech",
  "Healthcare",
  "E-commerce",
  "Retail",
  "Manufacturing",
  "Media",
  "Telecom",
  "Consulting",
  "Logistics",
  "Real Estate",
  "Travel",
  "Hospitality",
  "BFSI",
  "SaaS",
  "HR",
  "Design",
];

function mergeOptions(
  base: string[],
  selected: string[],
  { sort = true }: { sort?: boolean } = {},
): MultiSelectOption[] {
  const seen = new Set<string>();
  const out: MultiSelectOption[] = [];
  for (const raw of [...base, ...selected]) {
    const label = String(raw ?? "").trim();
    if (!label) continue;
    const key = label.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ value: label, label });
  }
  if (sort) out.sort((a, b) => a.label.localeCompare(b.label));
  return out;
}

/**
 * Keywords for selected industries. Last-added industry comes first so its
 * keywords show at the top of the dropdown (selection order = append order).
 */
function keywordsForIndustries(selected: string[]): string[] {
  if (selected.length === 0) return GENERAL_KEYWORDS;
  const seen = new Set<string>();
  const out: string[] = [];
  // Newest industry first (last item in the array).
  for (let i = selected.length - 1; i >= 0; i -= 1) {
    const key = selected[i].trim().toLowerCase();
    const list = KEYWORDS_BY_INDUSTRY[key];
    if (!list) continue;
    for (const kw of list) {
      const k = kw.toLowerCase();
      if (seen.has(k)) continue;
      seen.add(k);
      out.push(kw);
    }
  }
  // Custom / unknown industries: keep general suggestions so the dropdown is not empty.
  if (out.length === 0) return GENERAL_KEYWORDS;
  return out;
}

function formatCount(n: number | undefined, loading: boolean): string {
  if (loading) return "Checking jobs…";
  if (n == null) return "Job count unavailable";
  if (n === 1) return "1 job available";
  return `${n.toLocaleString()} jobs available`;
}

async function countJobs(query: {
  category?: string;
  search?: string;
}): Promise<number> {
  const res = await fetchSyndicatedJobs({
    ...query,
    page: 1,
    per_page: 1,
  });
  return Number(res.meta?.total ?? 0);
}

type Props = {
  industry: string[];
  keywords: string[];
  onIndustryChange: (next: string[]) => void;
  onKeywordsChange: (next: string[]) => void;
};

export default function IndustryKeywordSelect({
  industry,
  keywords,
  onIndustryChange,
  onKeywordsChange,
}: Props) {
  const [industryBase, setIndustryBase] = useState<string[]>(INDUSTRY_FALLBACK);
  const [industryCounts, setIndustryCounts] = useState<Record<string, number>>(
    {},
  );
  const [keywordCounts, setKeywordCounts] = useState<Record<string, number>>(
    {},
  );
  const [loadingIndustry, setLoadingIndustry] = useState(false);
  const [loadingKeywords, setLoadingKeywords] = useState(false);

  useEffect(() => {
    fetchJobMasterFilters()
      .then((masters) => {
        const cats = (masters.category ?? [])
          .map((row) => row.name.trim())
          .filter(Boolean);
        // Keep curated industries (Engineering, Marketing, …) so keyword maps apply.
        setIndustryBase(
          cats.length > 0
            ? [...INDUSTRY_FALLBACK, ...cats]
            : INDUSTRY_FALLBACK,
        );
      })
      .catch(() => setIndustryBase(INDUSTRY_FALLBACK));
  }, []);

  useEffect(() => {
    let cancelled = false;
    if (industry.length === 0) {
      setIndustryCounts({});
      setLoadingIndustry(false);
      return;
    }
    setLoadingIndustry(true);
    // WhatJobs categories are codes (e.g. INT), not Upclift industry names.
    // Count with text search — same idea as creator niche matching — not exact category=.
    Promise.all(
      industry.map(async (name) => {
        try {
          const total = await countJobs({ search: name });
          return [name, total] as const;
        } catch {
          return [name, -1] as const;
        }
      }),
    ).then((rows) => {
      if (cancelled) return;
      const next: Record<string, number> = {};
      for (const [name, total] of rows) {
        if (total >= 0) next[name] = total;
      }
      setIndustryCounts(next);
      setLoadingIndustry(false);
    });
    return () => {
      cancelled = true;
    };
  }, [industry]);

  useEffect(() => {
    let cancelled = false;
    if (keywords.length === 0) {
      setKeywordCounts({});
      setLoadingKeywords(false);
      return;
    }
    setLoadingKeywords(true);
    Promise.all(
      keywords.map(async (name) => {
        try {
          const total = await countJobs({ search: name });
          return [name, total] as const;
        } catch {
          return [name, -1] as const;
        }
      }),
    ).then((rows) => {
      if (cancelled) return;
      const next: Record<string, number> = {};
      for (const [name, total] of rows) {
        if (total >= 0) next[name] = total;
      }
      setKeywordCounts(next);
      setLoadingKeywords(false);
    });
    return () => {
      cancelled = true;
    };
  }, [keywords]);

  const industryOptions = useMemo(
    () => mergeOptions(industryBase, industry),
    [industryBase, industry],
  );
  const keywordSuggestions = useMemo(
    () => keywordsForIndustries(industry),
    [industry],
  );
  const keywordOptions = useMemo(
    // Keep last-industry keywords first — do not A–Z sort.
    () => mergeOptions(keywordSuggestions, keywords, { sort: false }),
    [keywordSuggestions, keywords],
  );

  return (
    <div className="space-y-5">
      <div>
        <label className="block text-sm font-semibold text-[#041b55]">
          Industry
        </label>
        <p className="mt-0.5 text-xs text-slate-500">
          Pick from the list or type your own industry and press Enter. Counts
          are feed-wide matches for that label alone. Campaigns combines your
          saved industries &amp; keywords after you click Save.
        </p>
        <MultiSelect
          options={industryOptions}
          value={industry}
          onChange={onIndustryChange}
          placeholder="Select or type industries…"
          searchPlaceholder="Search or add an industry…"
          allowCreate
          createLabel={(q) => `Add “${q}”`}
          emptyLabel="No matches — press Enter to add your industry"
          className="mt-2"
        />
        {industry.length > 0 ? (
          <ul className="mt-2 space-y-1 text-sm text-slate-600">
            {industry.map((name) => (
              <li key={name}>
                <span className="font-semibold text-[#041b55]">{name}</span>
                {" — "}
                {formatCount(industryCounts[name], loadingIndustry)}
              </li>
            ))}
          </ul>
        ) : null}
      </div>

      <div>
        <label className="block text-sm font-semibold text-[#041b55]">
          Keywords
        </label>
        <p className="mt-0.5 text-xs text-slate-500">
          {industry.length > 0
            ? `Keywords for ${industry[industry.length - 1]} show first (last industry you added). Other selected industries follow.`
            : "Pick an industry first for relevant keyword suggestions."}{" "}
          You can still type your own. Each shows how many jobs match.
        </p>
        <MultiSelect
          options={keywordOptions}
          value={keywords}
          onChange={onKeywordsChange}
          placeholder={
            industry.length > 0
              ? "Select or type keywords…"
              : "Pick an industry, then choose keywords…"
          }
          searchPlaceholder="Search or add a keyword…"
          allowCreate
          createLabel={(q) => `Add “${q}”`}
          emptyLabel="No matches — press Enter to add your keyword"
          className="mt-2"
        />
        {keywords.length > 0 ? (
          <ul className="mt-2 space-y-1 text-sm text-slate-600">
            {keywords.map((name) => (
              <li key={name}>
                <span className="font-semibold text-[#041b55]">{name}</span>
                {" — "}
                {formatCount(keywordCounts[name], loadingKeywords)}
              </li>
            ))}
          </ul>
        ) : null}
      </div>
    </div>
  );
}
