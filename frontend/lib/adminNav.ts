/** Shared admin destinations — keep shell + dashboard in sync with Admin_Room.html. */
export type AdminNavItem = {
  href: string;
  label: string;
  desc: string;
};

export type AdminNavGroup = {
  label: string;
  items: AdminNavItem[];
};

/** Always trailing-slash for static-export hosts. */
export function adminPath(path: string): string {
  const hashIndex = path.indexOf("#");
  const hash = hashIndex >= 0 ? path.slice(hashIndex) : "";
  const withoutHash = hashIndex >= 0 ? path.slice(0, hashIndex) : path;
  const [base, query] = withoutHash.split("?");
  const normalized = base.endsWith("/") ? base : `${base}/`;
  return `${query ? `${normalized}?${query}` : normalized}${hash}`;
}

/**
 * Control Room navigation (Admin_Room.html):
 * Command · Business · Partners · Tracking and data · Money · Control
 */
export const adminNavGroups: AdminNavGroup[] = [
  {
    label: "Command",
    items: [
      { href: "/admin/dashboard", label: "Overview", desc: "Ops overview & shortcuts" },
    ],
  },
  {
    label: "Business",
    items: [
      { href: "/admin/brands", label: "Brands", desc: "Employer / brand accounts" },
      { href: "/admin/campaigns", label: "Campaigns", desc: "PPC · PPR · PPA · PPE · Courses" },
      { href: "/admin/distribution", label: "Distribution", desc: "Feeds & job distribution" },
      { href: "/admin/jobs", label: "Jobs catalog", desc: "Cached XML jobs" },
      { href: "/admin/listings", label: "Listings", desc: "Active listings" },
      { href: "/admin/programs", label: "Programs", desc: "Employer programs" },
    ],
  },
  {
    label: "Partners",
    items: [
      { href: "/admin/users/?role=creator", label: "Creators", desc: "Creator profiles" },
      { href: "/admin/publishers", label: "Publishers", desc: "Publisher network" },
      { href: "/admin/portals", label: "Partner portals", desc: "Communities & portals" },
      { href: "/admin/users", label: "Users", desc: "All accounts & roles" },
    ],
  },
  {
    label: "Tracking and data",
    items: [
      { href: "/admin/website-tracking", label: "Tracking links", desc: "Embed & tracked sites" },
      { href: "/admin/activity", label: "Conversions", desc: "Clicks & signups" },
      { href: "/admin/client-api", label: "Client API links", desc: "S2S / webhook / pull" },
      { href: "/admin/import", label: "Data import", desc: "Match client reports" },
      { href: "/admin/job-masters", label: "Filter masters", desc: "Job filter options" },
      { href: "/admin/geo", label: "Geo map", desc: "Traffic map" },
    ],
  },
  {
    label: "Money",
    items: [
      { href: "/admin/payouts", label: "Earnings & payouts", desc: "Batches & pay" },
      { href: "/admin/ledger", label: "Ledger", desc: "Campaign financials" },
      { href: "/admin/withdrawals", label: "Withdrawals", desc: "Requests & status" },
      {
        href: "/admin/campaign-earnings",
        label: "Campaign earnings",
        desc: "Earn by campaign",
      },
    ],
  },
  {
    label: "Control",
    items: [
      { href: "/admin/blog", label: "Blog", desc: "Publish guides & posts" },
      { href: "/admin/reports", label: "Reports", desc: "Exports & masters" },
      { href: "/admin/fraud", label: "Fraud & complaints", desc: "Review flags" },
      { href: "/admin/disputes", label: "Disputes", desc: "Open cases" },
      { href: "/admin/sub-admins", label: "Sub-admins", desc: "Ops roles & access" },
      { href: "/admin/settings", label: "Platform settings", desc: "Rates, maps, currency" },
      { href: "/admin/audit", label: "Audit log", desc: "Who changed what" },
    ],
  },
];

export const adminNavFlat: AdminNavItem[] = adminNavGroups.flatMap((g) => g.items);

/** Sidebar — same Control Room groups (no query duplicates). */
export const adminSidebarGroups: AdminNavGroup[] = [
  {
    label: "Command",
    items: [
      { href: "/admin/dashboard", label: "Overview", desc: "Ops overview" },
    ],
  },
  {
    label: "Business",
    items: [
      { href: "/admin/brands", label: "Brands", desc: "Employer brands" },
      { href: "/admin/campaigns", label: "Campaigns", desc: "Manual campaigns" },
      { href: "/admin/distribution", label: "Distribution", desc: "XML feeds" },
      { href: "/admin/jobs", label: "Jobs catalog", desc: "Cached XML jobs" },
      { href: "/admin/listings", label: "Listings", desc: "Active listings" },
      { href: "/admin/programs", label: "Programs", desc: "Employer programs" },
    ],
  },
  {
    label: "Partners",
    items: [
      { href: "/admin/users/?role=creator", label: "Creators", desc: "Creator profiles" },
      { href: "/admin/publishers", label: "Publishers", desc: "Publisher network" },
      { href: "/admin/portals", label: "Partner portals", desc: "Communities" },
      { href: "/admin/users", label: "Users", desc: "All accounts" },
    ],
  },
  {
    label: "Tracking and data",
    items: [
      { href: "/admin/website-tracking", label: "Tracking links", desc: "Tracked sites" },
      { href: "/admin/activity", label: "Conversions", desc: "Clicks & signups" },
      { href: "/admin/client-api", label: "Client API links", desc: "Client integrations" },
      { href: "/admin/import", label: "Data import", desc: "Report matching" },
      { href: "/admin/job-masters", label: "Filter masters", desc: "Job filters" },
      { href: "/admin/geo", label: "Geo map", desc: "Traffic map" },
    ],
  },
  {
    label: "Money",
    items: [
      { href: "/admin/payouts", label: "Earnings & payouts", desc: "Batches & pay" },
      { href: "/admin/ledger", label: "Ledger", desc: "Financial ledger" },
      { href: "/admin/withdrawals", label: "Withdrawals", desc: "Requests" },
      {
        href: "/admin/campaign-earnings",
        label: "Campaign earnings",
        desc: "By campaign",
      },
    ],
  },
  {
    label: "Control",
    items: [
      { href: "/admin/blog", label: "Blog", desc: "Publish guides" },
      { href: "/admin/reports", label: "Reports", desc: "Exports" },
      { href: "/admin/fraud", label: "Fraud & complaints", desc: "Fraud queue" },
      { href: "/admin/disputes", label: "Disputes", desc: "Open cases" },
      { href: "/admin/sub-admins", label: "Sub-admins", desc: "Ops access" },
      { href: "/admin/settings", label: "Platform settings", desc: "Rates & currency" },
      { href: "/admin/audit", label: "Audit log", desc: "Change history" },
    ],
  },
];
