"use client";

import Link from "next/link";
import { ChevronRight, Home } from "lucide-react";
import { adminNavFlat, adminPath, adminSidebarGroups } from "@/lib/adminNav";

export type AdminCrumb = {
  label: string;
  href?: string;
};

function strip(path: string) {
  return path.replace(/\/+$/, "") || "/";
}

function titleCase(segment: string) {
  return segment
    .split("-")
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

const EXTRA_LABELS: Record<string, string> = {
  "syndication-feeds": "XML feeds",
  "job-masters": "Filter masters",
  "campaign-earnings": "Campaign earnings",
  "website-tracking": "Tracking links",
  "client-api": "Client API",
  "sub-admins": "Sub-admins",
  static: "Details",
  new: "Add job",
  edit: "Edit job",
};

function matchNav(
  pathname: string,
  search: string,
): { label: string; href: string; group?: string } | null {
  const here = strip(pathname);
  const hereParams = new URLSearchParams(
    search.startsWith("?") ? search.slice(1) : search,
  );
  const hereRole = (hereParams.get("role") ?? "").toLowerCase();
  const hereRoles = (hereParams.get("roles") ?? "").toLowerCase();
  const hereIsCreator =
    hereRole === "creator" ||
    hereRoles.split(",").map((r) => r.trim()).includes("creator");

  let best: { label: string; href: string; group?: string; len: number } | null =
    null;

  for (const group of adminSidebarGroups) {
    for (const item of group.items) {
      const [itemPath, itemQuery = ""] = item.href.split("?");
      const base = strip(itemPath ?? item.href);
      if (!(here === base || here.startsWith(`${base}/`))) continue;

      if (base.endsWith("/admin/users") || base === "/admin/users") {
        const itemParams = new URLSearchParams(itemQuery);
        const itemRole = (itemParams.get("role") ?? "").toLowerCase();
        const itemRoles = (itemParams.get("roles") ?? "").toLowerCase();
        const itemIsCreator =
          itemRole === "creator" ||
          itemRoles.split(",").map((r) => r.trim()).includes("creator");
        if (itemIsCreator !== hereIsCreator) continue;
      }

      const len = base.length + (itemQuery ? 20 : 0);
      if (!best || len > best.len) {
        best = {
          label: item.label,
          href: adminPath(item.href),
          group: group.label,
          len,
        };
      }
    }
  }

  if (best) return best;

  // Pages linked from UI but not in the sidebar (e.g. syndication-feeds).
  for (const item of adminNavFlat) {
    const base = strip(item.href.split("?")[0] ?? item.href);
    if (here === base || here.startsWith(`${base}/`)) {
      return { label: item.label, href: adminPath(item.href) };
    }
  }

  return null;
}

export function buildAdminBreadcrumbs(
  pathname: string | null,
  search = "",
): AdminCrumb[] {
  const path = strip(pathname ?? "");
  const home: AdminCrumb = {
    label: "Overview",
    href: adminPath("/admin/dashboard"),
  };

  if (!path || path === "/admin" || path === "/admin/dashboard") {
    return [{ label: "Overview" }];
  }

  const crumbs: AdminCrumb[] = [home];
  const matched = matchNav(path, search);
  const parts = path.split("/").filter(Boolean); // admin, …segments

  if (matched) {
    if (matched.group && matched.group !== "Command") {
      crumbs.push({ label: matched.group });
    }
    const base = strip(matched.href.split("?")[0] ?? matched.href);
    const nested = path.slice(base.length).split("/").filter(Boolean);
    if (nested.length === 0) {
      crumbs.push({ label: matched.label });
      return crumbs;
    }
    crumbs.push({ label: matched.label, href: matched.href });
    nested.forEach((segment, index) => {
      const isLast = index === nested.length - 1;
      crumbs.push({
        label: EXTRA_LABELS[segment] ?? titleCase(segment),
        href: isLast ? undefined : `${base}/${nested.slice(0, index + 1).join("/")}/`,
      });
    });
    return crumbs;
  }

  parts.slice(1).forEach((segment, index) => {
    const isLast = index === parts.length - 2;
    crumbs.push({
      label: EXTRA_LABELS[segment] ?? titleCase(segment),
      href: isLast
        ? undefined
        : `/${parts.slice(0, index + 2).join("/")}/`,
    });
  });

  return crumbs;
}

export default function AdminBreadcrumb({
  items,
}: {
  items: AdminCrumb[];
}) {
  if (items.length === 0) return null;

  return (
    <nav aria-label="Breadcrumb" className="mb-4">
      <ol className="flex flex-wrap items-center gap-1.5 text-xs font-semibold text-[#8e8ca3]">
        {items.map((item, index) => {
          const isLast = index === items.length - 1;
          return (
            <li key={`${item.label}-${index}`} className="flex items-center gap-1.5">
              {index > 0 ? (
                <ChevronRight
                  size={14}
                  className="shrink-0 text-[#3a4656]"
                  aria-hidden="true"
                />
              ) : (
                <Home
                  size={14}
                  className="shrink-0 text-[#aeabe8]"
                  aria-hidden="true"
                />
              )}
              {isLast || !item.href ? (
                <span
                  className={isLast ? "text-[#f4f3fa]" : undefined}
                  aria-current={isLast ? "page" : undefined}
                >
                  {item.label}
                </span>
              ) : (
                <Link
                  href={item.href}
                  className="transition hover:text-[#aeabe8]"
                >
                  {item.label}
                </Link>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
