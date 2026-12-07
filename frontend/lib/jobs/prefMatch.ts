/**
 * Words that mean a preference term. Must stay aligned with API search +
 * client filter so chip counts and the job list never disagree.
 */
export function prefNeedles(term: string): string[] {
  const key = term.trim().toLowerCase().replace(/[_/]+/g, " ");
  const map: Record<string, string[]> = {
    engineering: ["engineer", "engineering"],
    marketing: ["marketing", "marketer"],
    sales: ["sales", "seller", "business development"],
    technology: ["technology", "software", "developer", "engineer", "tech", "it "],
    finance: ["finance", "financial", "accountant", "accounting"],
    accounting: ["account", "accounting", "accountant"],
    healthcare: ["health", "nurse", "medical", "clinical", "healthcare"],
    education: ["education", "teacher", "tutor", "academic", "school", "college"],
    "e-commerce": [
      "e-commerce",
      "ecommerce",
      "e commerce",
      "retail",
      "marketplace",
      "shopify",
      "amazon",
    ],
    ecommerce: [
      "e-commerce",
      "ecommerce",
      "e commerce",
      "retail",
      "marketplace",
    ],
    "content writing": ["content", "copywrit", "writer", "writing", "blog"],
    "data & analytics": ["data", "analytics", "analyst", "bi ", "sql"],
    "data analyst": ["data analyst", "analytics", "analyst"],
    devops: ["devops", "sre", "kubernetes", "docker", "ci/cd"],
    "customer support": ["support", "customer success", "helpdesk", "bpo"],
    "business development": ["business development", "bdm", "bde", "sales"],
    design: ["design", "designer", "ui", "ux"],
    hr: ["hr", "recruiter", "talent", "human resources"],
    qa: ["qa", "quality", "tester", "test engineer", "assurance"],
    quality: ["qa", "quality", "tester", "test engineer", "assurance"],
  };
  if (map[key]) return map[key];
  // Also try without spaces/hyphens (E-commerce → ecommerce).
  const compact = key.replace(/[\s-]+/g, "");
  if (map[compact]) return map[compact];
  const parts = key.split(/\s+/).filter((p) => p.length >= 3);
  return parts.length > 0 ? [key, ...parts] : [key];
}

/** API search string biased toward preference needles. */
export function prefSearchQuery(term: string): string {
  const needles = prefNeedles(term);
  return needles[0] || term.trim();
}

/** Same fields the syndication API uses for `search`. */
export function jobPrefHaystack(job: {
  title?: string | null;
  company?: string | null;
  category?: string | null;
  jobtype?: string | null;
  location?: string | null;
  location_label?: string | null;
  description_text?: string | null;
}): string {
  return [
    job.title,
    job.company,
    job.category,
    job.jobtype,
    job.location,
    job.location_label,
    job.description_text,
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
}

export function jobMatchesPrefTerm(
  job: {
    title?: string | null;
    company?: string | null;
    category?: string | null;
    jobtype?: string | null;
    location?: string | null;
    location_label?: string | null;
    description_text?: string | null;
  },
  term: string,
): boolean {
  const hay = jobPrefHaystack(job);
  return prefNeedles(term).some((n) => hay.includes(n.toLowerCase()));
}
