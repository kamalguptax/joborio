/** Shared admin destinations — keep shell + dashboard in sync with Admin_Room.html. */
export type AdminNavChild = {
  href: string;
  label: string;
};

export type AdminNavItem = {
  href: string;
  label: string;
  desc: string;
  /** Sidebar sub-menu (expands under the item). */
  children?: AdminNavChild[];
  /** Other routes that belong to this item (redirect targets / detail pages). */
  aliases?: string[];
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
      {
        href: "/admin/listings",
        label: "Job listings",
        desc: "Add & manage jobs",
        children: [
          { href: "/admin/listings", label: "All jobs" },
          { href: "/admin/listings/new", label: "Add job" },
        ],
      },
      { href: "/admin/programs", label: "Programs", desc: "Employer programs" },
    ],
  },
  {
    label: "Partners",
    items: [
      { href: "/admin/users/?role=creator", label: "Creators", desc: "Creator profiles" },
      { href: "/admin/publishers", label: "Publishers", desc: "Publisher network" },
    ],
  },
  {
    label: "Tracking and data",
    items: [
      { href: "/admin/website-tracking", label: "Tracking links", desc: "Embed & tracked sites" },
      {
        href: "/admin/activity/?panel=jobs",
        label: "Conversions",
        desc: "Jobs / campaign conversions",
        aliases: ["/admin/activity"],
      },
      { href: "/admin/client-api", label: "Client API links", desc: "S2S / webhook / pull" },
      { href: "/admin/job-masters", label: "Filter masters", desc: "Job filter options" },
      { href: "/admin/geo", label: "Geo map", desc: "Traffic map" },
    ],
  },
  {
    label: "Money",
    items: [
      { href: "/admin/payouts", label: "Earnings & payouts", desc: "Batches & pay" },
      { href: "/admin/ledger", label: "Ledger", desc: "Creator earning rows & fees" },
      { href: "/admin/withdrawals", label: "Withdrawals", desc: "Requests & status" },
      {
        href: "/admin/campaign-earnings",
        label: "Campaign earnings",
        desc: "Rollup by campaign",
      },
    ],
  },
  {
    label: "Control",
    items: [
      { href: "/admin/blog", label: "Blog", desc: "Publish guides & posts" },
      { href: "/admin/reports", label: "Reports", desc: "Brand job & campaign reports" },
      { href: "/admin/risk", label: "Risky accounts", desc: "Who to warn or disable" },
      { href: "/admin/fraud", label: "Fraud & complaints", desc: "Review flags" },
      { href: "/admin/disputes", label: "Disputes", desc: "Open cases" },
      { href: "/admin/users/?roles=admin,sub_admin", label: "Users", desc: "Admins & sub-admins" },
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
      {
        href: "/admin/campaigns",
        label: "Campaigns",
        desc: "Manual campaigns",
        children: [
          { href: "/admin/campaigns", label: "All campaigns" },
          { href: "/admin/campaigns/?view=launch", label: "Launch campaign" },
          { href: "/admin/campaigns/?view=launch&mode=trial", label: "Trial post (no IP)" },
        ],
      },
      {
        href: "/admin/distribution",
        label: "Distribution",
        desc: "XML feeds",
        aliases: ["/admin/syndication-feeds"],
        children: [
          { href: "/admin/syndication-feeds", label: "XML feeds" },
        ],
      },
      { href: "/admin/jobs", label: "Jobs catalog", desc: "Cached XML jobs" },
      {
        href: "/admin/listings",
        label: "Job listings",
        desc: "Add & manage jobs",
        children: [
          { href: "/admin/listings", label: "All jobs" },
          { href: "/admin/listings/new", label: "Add job" },
        ],
      },
      { href: "/admin/programs", label: "Programs", desc: "Employer programs" },
    ],
  },
  {
    label: "Partners",
    items: [
      {
        href: "/admin/users/?role=creator",
        label: "Creators",
        desc: "Creator profiles",
      },
      { href: "/admin/publishers", label: "Publishers", desc: "Publisher network", aliases: ["/admin/portals"] },
    ],
  },
  {
    label: "Tracking and data",
    items: [
      { href: "/admin/website-tracking", label: "Tracking links", desc: "Tracked sites" },
      {
        href: "/admin/activity/?panel=jobs",
        label: "Conversions",
        desc: "Jobs / campaign conversions",
        aliases: ["/admin/activity"],
        children: [
          { href: "/admin/activity/?panel=jobs", label: "By job / campaign" },
          { href: "/admin/activity/?panel=conversions", label: "Conversions (by job)" },
        ],
      },
      { href: "/admin/client-api", label: "Client API links", desc: "Client integrations" },
      { href: "/admin/job-masters", label: "Filter masters", desc: "Job filters" },
      { href: "/admin/geo", label: "Geo map", desc: "Traffic map" },
    ],
  },
  {
    label: "Money",
    items: [
      { href: "/admin/payouts", label: "Earnings & payouts", desc: "Batches & pay" },
      { href: "/admin/ledger", label: "Ledger", desc: "Creator earning rows" },
      { href: "/admin/withdrawals", label: "Withdrawals", desc: "Requests" },
      {
        href: "/admin/campaign-earnings",
        label: "Campaign earnings",
        desc: "Rollup by campaign",
      },
    ],
  },
  {
    label: "Control",
    items: [
      { href: "/admin/blog", label: "Blog", desc: "Publish guides" },
      { href: "/admin/reports", label: "Reports", desc: "Brand job & campaign reports" },
      { href: "/admin/risk", label: "Risky accounts", desc: "Who to warn or disable" },
      { href: "/admin/fraud", label: "Fraud & complaints", desc: "Fraud queue" },
      { href: "/admin/disputes", label: "Disputes", desc: "Open cases" },
      { href: "/admin/users/?roles=admin,sub_admin", label: "Users", desc: "Admins & sub-admins", aliases: ["/admin/sub-admins"] },
      { href: "/admin/settings", label: "Platform settings", desc: "Rates & currency" },
      { href: "/admin/audit", label: "Audit log", desc: "Change history" },
    ],
  },
];

function stripSlash(p: string) {
  return p.replace(/\/+$/, "") || "/";
}

function parseHref(href: string) {
  const [path, query = ""] = href.split("#")[0].split("?");
  return { path: stripSlash(path), params: new URLSearchParams(query) };
}

const ROLE_KEYS = new Set(["role", "roles"]);

function isCreatorView(params: URLSearchParams): boolean {
  const role = (params.get("role") ?? "").toLowerCase();
  const roles = (params.get("roles") ?? "").toLowerCase();
  return (
    role === "creator" ||
    roles.split(",").map((r) => r.trim()).includes("creator") ||
    ["pending", "approved", "rejected"].includes(
      (params.get("approval") ?? "").toLowerCase(),
    )
  );
}

export type ActiveNav = {
  /** Top-level sidebar item that owns the current page. */
  itemHref: string | null;
  /** Sub-menu entry that is active (null when only the parent matches). */
  childHref: string | null;
  label: string | null;
};

/**
 * Works out which sidebar entry (and sub-entry) matches the page that is
 * open right now: pathname + query string, most specific match wins.
 */
export function resolveActiveNav(
  groups: AdminNavGroup[],
  pathname: string | null,
  search: string,
): ActiveNav {
  const here = stripSlash(pathname ?? "");
  const hereParams = new URLSearchParams(search.replace(/^\?/, ""));
  const hereCreator = isCreatorView(hereParams);

  let best: (ActiveNav & { score: number }) | null = null;

  const consider = (
    owner: AdminNavItem,
    entry: { href: string; label: string },
    isChild: boolean,
    siblingKeys: Set<string>,
    extraPaths: string[] = [],
  ) => {
    const paths = [entry.href, ...extraPaths];
    for (const raw of paths) {
      const { path, params } = parseHref(raw);
      if (!(here === path || here.startsWith(`${path}/`))) continue;

      if (path === "/admin/users" && isCreatorView(params) !== hereCreator) {
        continue;
      }

      let matched = 0;
      let ok = true;
      params.forEach((value, key) => {
        if (path === "/admin/users" && ROLE_KEYS.has(key)) return;
        if ((hereParams.get(key) ?? "") !== value) ok = false;
        else matched += 1;
      });
      if (!ok) continue;

      if (isChild) {
        // "All …" entries (no params) must not win while a sibling's filter is on.
        for (const key of siblingKeys) {
          if (params.has(key)) continue;
          if (path === "/admin/users" && ROLE_KEYS.has(key)) continue;
          if ((hereParams.get(key) ?? "") !== "") ok = false;
        }
        if (!ok) continue;
      }

      const score = path.length * 10 + matched * 5 + (isChild ? 1 : 0);
      if (!best || score >= best.score) {
        best = {
          score,
          itemHref: owner.href,
          childHref: isChild ? entry.href : null,
          label: owner.label,
        };
      }
    }
  };

  for (const group of groups) {
    for (const item of group.items) {
      const siblingKeys = new Set<string>();
      item.children?.forEach((child) => {
        parseHref(child.href).params.forEach((_, key) => siblingKeys.add(key));
      });
      consider(item, item, false, siblingKeys, item.aliases ?? []);
      item.children?.forEach((child) =>
        consider(item, child, true, siblingKeys),
      );
    }
  }

  const found = best as (ActiveNav & { score: number }) | null;
  return found
    ? { itemHref: found.itemHref, childHref: found.childHref, label: found.label }
    : { itemHref: null, childHref: null, label: null };
}
