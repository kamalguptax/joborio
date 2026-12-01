/**
 * The legal documents are shown on three pages. To regroup them, change the slugs here;
 * nothing else needs editing.
 */
export type LegalGroup = { path: string; title: string; slugs: string[] };

export const LEGAL_GROUPS: LegalGroup[] = [
  { path: "/terms", title: "Terms", slugs: ["terms", "brand-terms", "creator-terms", "publisher-terms"] },
  { path: "/privacy", title: "Privacy and Cookie Policies", slugs: ["privacy", "cookies"] },
  {
    path: "/policies",
    title: "Policies",
    slugs: ["campaign-standards", "payout-policy", "refund-policy", "disputes"],
  },
];

export function getLegalGroup(path: string): LegalGroup {
  const g = LEGAL_GROUPS.find((x) => x.path === path);
  if (!g) throw new Error(`Unknown legal page: ${path}`);
  return g;
}

/** Link to one document inside its page, e.g. /policies#refund-policy */
export function docHref(slug: string): string {
  const g = LEGAL_GROUPS.find((x) => x.slugs.includes(slug));
  return g ? `${g.path}#${slug}` : "/legal";
}
