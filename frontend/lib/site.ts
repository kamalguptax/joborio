/**
 * Site-wide constants shared by sitemap.xml, robots.txt and llms.txt.
 * Set NEXT_PUBLIC_APP_URL in production if the domain ever changes.
 */
export const SITE_URL = (
  process.env.NEXT_PUBLIC_APP_URL || "https://joborio.com"
).replace(/\/$/, "");

export const SITE_NAME = "Upclift";
export const CONTACT_EMAIL = "contact@upclift.com";

/** The static export (Hostinger) uses trailingSlash: true, so URLs must match it. */
const TRAILING_SLASH = process.env.NEXT_OUTPUT_EXPORT === "1";

export function absoluteUrl(path: string): string {
  if (path === "/" || path === "") return `${SITE_URL}/`;
  const clean = path.startsWith("/") ? path : `/${path}`;
  return `${SITE_URL}${clean}${TRAILING_SLASH ? "/" : ""}`;
}

export type PublicPage = {
  path: string;
  priority: number;
  changeFrequency: "daily" | "weekly" | "monthly" | "yearly";
};

/** Public, indexable pages. Add new marketing pages here and they appear in sitemap.xml. */
export const PUBLIC_PAGES: PublicPage[] = [
  { path: "/", priority: 1, changeFrequency: "weekly" },
  { path: "/jobs", priority: 0.9, changeFrequency: "daily" },
  { path: "/creators", priority: 0.9, changeFrequency: "monthly" },
  { path: "/brands", priority: 0.9, changeFrequency: "monthly" },
  { path: "/publisher", priority: 0.8, changeFrequency: "monthly" },
  { path: "/opportunities", priority: 0.8, changeFrequency: "weekly" },
  { path: "/campaigns", priority: 0.8, changeFrequency: "weekly" },
  { path: "/marketplace", priority: 0.7, changeFrequency: "weekly" },
  { path: "/promote", priority: 0.7, changeFrequency: "monthly" },
  { path: "/how-it-works", priority: 0.7, changeFrequency: "monthly" },
  { path: "/refer-and-earn", priority: 0.6, changeFrequency: "monthly" },
  { path: "/leaderboard", priority: 0.5, changeFrequency: "daily" },
  { path: "/about", priority: 0.6, changeFrequency: "yearly" },
  { path: "/resources", priority: 0.5, changeFrequency: "monthly" },
  { path: "/contact", priority: 0.5, changeFrequency: "yearly" },
  { path: "/feedback", priority: 0.3, changeFrequency: "yearly" },
  { path: "/privacy", priority: 0.2, changeFrequency: "yearly" },
  { path: "/terms", priority: 0.2, changeFrequency: "yearly" },
  { path: "/payout-policy", priority: 0.2, changeFrequency: "yearly" },
];

/**
 * Signed-in areas, auth screens and tracking redirects: nothing here should be crawled.
 * Note: /publisher itself is a public landing page, so only its private sub-pages are listed.
 */
export const PRIVATE_PATHS: string[] = [
  "/admin/",
  "/creator/",
  "/brand/",
  "/network/",
  "/auth/",
  "/r/",
  "/go",
  "/join/",
  "/verify/",
  "/ppr/",
  "/onboarding",
  "/login",
  "/signup",
  "/forgot-password",
  "/reset-password",
  "/publisher/dashboard",
  "/publisher/earnings",
  "/publisher/wallet",
  "/publisher/payments",
  "/publisher/reports",
  "/publisher/communities",
  "/publisher/integrations",
  "/publisher/network",
  "/publisher/marketplace",
  "/publisher/post-studio",
  "/publisher/profile",
  "/publisher/settings",
  "/publisher/onboarding",
  "/publisher/login",
  "/publisher/register",
];
