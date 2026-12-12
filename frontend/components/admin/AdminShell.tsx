"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  LayoutDashboard,
  Rss,
  SlidersHorizontal,
  Briefcase,
  Users,
  Activity,
  Globe,
  MapPin,
  List,
  Megaphone,
  ShieldAlert,
  Scale,
  Wallet,
  Banknote,
  Network,
  TrendingUp,
  Settings,
  ExternalLink,
  LogOut,
  Menu,
  X,
  Building2,
  Share2,
  Link2,
  FileBarChart,
  UserCog,
  ScrollText,
  Search,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { logoutApi } from "@/lib/api/auth";
import { clearAuthToken } from "@/lib/auth/session";
import { Toaster } from "@/components/ui/Toast";
import AdminNotificationBell from "@/components/admin/AdminNotificationBell";
import AdminBreadcrumb, {
  buildAdminBreadcrumbs,
} from "@/components/admin/AdminBreadcrumb";
import {
  adminNavFlat,
  adminPath,
  adminSidebarGroups,
} from "@/lib/adminNav";

const iconByHref: Record<string, typeof LayoutDashboard> = {
  "/admin/dashboard": LayoutDashboard,
  "/admin/brands": Building2,
  "/admin/campaigns": Megaphone,
  "/admin/distribution": Share2,
  "/admin/syndication-feeds": Rss,
  "/admin/jobs": Briefcase,
  "/admin/listings": List,
  "/admin/programs": Megaphone,
  "/admin/users": Users,
  "/admin/publishers": Users,
  "/admin/portals": Network,
  "/admin/communities": Network,
  "/admin/website-tracking": Link2,
  "/admin/activity": Activity,
  "/admin/client-api": Globe,
  "/admin/job-masters": SlidersHorizontal,
  "/admin/geo": MapPin,
  "/admin/payouts": Wallet,
  "/admin/ledger": TrendingUp,
  "/admin/campaign-earnings": TrendingUp,
  "/admin/withdrawals": Banknote,
  "/admin/reports": FileBarChart,
  "/admin/fraud": ShieldAlert,
  "/admin/disputes": Scale,
  "/admin/sub-admins": UserCog,
  "/admin/settings": Settings,
  "/admin/audit": ScrollText,
};

const navGroups = adminSidebarGroups.map((group) => ({
  label: group.label,
  items: group.items.map((item) => ({
    ...item,
    href: adminPath(item.href),
    icon: iconByHref[item.href.split("?")[0]] ?? LayoutDashboard,
  })),
}));

function stripPath(p: string) {
  return p.replace(/\/+$/, "") || "/";
}

function navItemIsActive(
  itemHref: string,
  pathname: string | null,
  search: string,
): boolean {
  const here = stripPath(pathname ?? "");
  const [itemPath, itemQuery = ""] = itemHref.split("?");
  const target = stripPath(itemPath ?? itemHref);
  if (!(here === target || here.startsWith(`${target}/`))) return false;

  // Creators vs Users share /admin/users — match on role query.
  if (target.endsWith("/admin/users") || target === "/admin/users") {
    const itemParams = new URLSearchParams(itemQuery);
    const hereParams = new URLSearchParams(
      search.startsWith("?") ? search.slice(1) : search,
    );
    const itemRole = (itemParams.get("role") ?? "").toLowerCase();
    const itemRoles = (itemParams.get("roles") ?? "").toLowerCase();
    const hereRole = (hereParams.get("role") ?? "").toLowerCase();
    const hereRoles = (hereParams.get("roles") ?? "").toLowerCase();
    const hereIsCreator =
      hereRole === "creator" ||
      hereRoles.split(",").map((r) => r.trim()).includes("creator") ||
      ["pending", "approved", "rejected"].includes(
        (hereParams.get("approval") ?? "").toLowerCase(),
      );
    const itemIsCreator =
      itemRole === "creator" ||
      itemRoles.split(",").map((r) => r.trim()).includes("creator");

    return itemIsCreator ? hereIsCreator : !hereIsCreator;
  }

  return true;
}

export default function AdminShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const [search, setSearch] = useState("");

  useEffect(() => {
    if (typeof window === "undefined") return;
    setSearch(window.location.search.replace(/^\?/, ""));
  }, [pathname]);

  const searchHits = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (q.length < 1) return [];
    return adminNavFlat
      .filter(
        (item) =>
          item.label.toLowerCase().includes(q) ||
          item.desc.toLowerCase().includes(q) ||
          item.href.toLowerCase().includes(q),
      )
      .slice(0, 8);
  }, [query]);

  const activeLabel = useMemo(() => {
    for (const group of navGroups) {
      for (const item of group.items) {
        if (navItemIsActive(item.href, pathname, search)) {
          return item.label;
        }
      }
    }
    return "Overview";
  }, [pathname, search]);

  const breadcrumbs = useMemo(
    () => buildAdminBreadcrumbs(pathname, search),
    [pathname, search],
  );

  const signOut = async () => {
    try {
      await logoutApi();
    } catch {
      /* ignore */
    }
    clearAuthToken();
    window.location.href = "/admin/login/";
  };

  return (
    <div className="admin-console min-h-svh bg-[#04080d] text-[#ecf0f5]">
      <Toaster />
      <div className="flex min-h-svh">
        <aside
          className={`fixed inset-y-0 left-0 z-50 flex h-svh max-h-svh w-[236px] flex-col overflow-hidden border-r border-[#182433] bg-[#070d15] transition-transform lg:sticky lg:top-0 lg:translate-x-0 ${
            mobileOpen ? "translate-x-0" : "-translate-x-full"
          }`}
        >
          <div className="flex shrink-0 items-center justify-between px-3 pb-2.5 pt-3.5">
            <Link href={adminPath("/admin/dashboard")} className="flex items-center gap-2.5 px-2">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/images/upclift-icon.png" alt="" width={28} height={28} className="h-7 w-7 shrink-0 object-contain" />
              <div>
                <p className="font-[family-name:var(--font-admin-display)] text-[15px] font-semibold leading-none text-[#ecf0f5]">
                  Upclift
                </p>
                <p className="mt-0.5 text-[11px] text-[#7b8899]">Control room</p>
              </div>
            </Link>
            <button
              type="button"
              className="rounded-md p-1.5 text-[#98a6b8] hover:bg-[#0b131d] lg:hidden"
              onClick={() => setMobileOpen(false)}
              aria-label="Close menu"
            >
              <X size={18} />
            </button>
          </div>

          <nav className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-2.5 pb-4">
            {navGroups.map((group) => (
              <div key={group.label} className="mb-1">
                <p className="mb-1 mt-3.5 px-2 text-[10.5px] font-medium uppercase tracking-[0.09em] text-[#7b8899]">
                  {group.label}
                </p>
                <ul>
                  {group.items.map(({ href, label, icon: Icon }) => {
                    const active = navItemIsActive(href, pathname, search);
                    return (
                      <li key={`${group.label}:${href}`}>
                        <Link
                          href={href}
                          onClick={() => setMobileOpen(false)}
                          className={`flex items-center gap-2.5 rounded-md px-2.5 py-[7px] text-[13px] transition ${
                            active
                              ? "bg-[#2a170a] text-[#8bb7ec]"
                              : "text-[#98a6b8] hover:bg-[#0b131d] hover:text-[#ecf0f5]"
                          }`}
                        >
                          <Icon size={16} className="shrink-0 opacity-90" strokeWidth={1.7} />
                          {label}
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </nav>

          <div className="shrink-0 space-y-0.5 border-t border-[#182433] p-2.5">
            <Link
              href="/"
              className="flex items-center gap-2 rounded-md px-2.5 py-2 text-[13px] text-[#7b8899] hover:bg-[#0b131d] hover:text-[#ecf0f5]"
            >
              <ExternalLink size={15} />
              Public site
            </Link>
            <button
              type="button"
              onClick={signOut}
              className="flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-[13px] text-[#7b8899] hover:bg-[#0b131d] hover:text-[#ff5d6c]"
            >
              <LogOut size={15} />
              Sign out
            </button>
          </div>
        </aside>

        {mobileOpen ? (
          <button
            type="button"
            className="fixed inset-0 z-40 bg-black/60 lg:hidden"
            aria-label="Close overlay"
            onClick={() => setMobileOpen(false)}
          />
        ) : null}

        <div className="flex min-w-0 flex-1 flex-col">
          <header className="sticky top-0 z-30 flex flex-wrap items-center gap-2.5 border-b border-[#182433] bg-[rgba(2,8,20,.94)] px-4 py-2.5 backdrop-blur-md lg:px-6">
            <button
              type="button"
              className="rounded-md border border-[#24303f] p-2 text-[#98a6b8] hover:bg-[#0b131d] lg:hidden"
              onClick={() => setMobileOpen(true)}
              aria-label="Open menu"
            >
              <Menu size={18} />
            </button>
            <h2 className="mr-1.5 font-[family-name:var(--font-admin-display)] text-[15px] font-semibold text-[#ecf0f5]">
              {activeLabel}
            </h2>
            <div className="relative min-w-[180px] max-w-[380px] flex-1">
              <Search
                size={14}
                className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[#7b8899]"
              />
              <input
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setSearchOpen(true);
                }}
                onFocus={() => setSearchOpen(true)}
                onBlur={() => {
                  window.setTimeout(() => setSearchOpen(false), 150);
                }}
                placeholder="Search modules, partners, brands…"
                className="w-full rounded-md border border-[#24303f] bg-[#0b131d] py-1.5 pl-8 pr-3 text-[13px] text-[#ecf0f5] outline-none placeholder:text-[#7b8899] focus:border-[#2a7de1]"
              />
              {searchOpen && searchHits.length > 0 ? (
                <div className="absolute left-0 right-0 top-9 z-50 max-h-80 overflow-auto rounded-lg border border-[#24303f] bg-[#0b131d]">
                  {searchHits.map((hit) => (
                    <button
                      key={hit.href}
                      type="button"
                      className="flex w-full gap-2 border-b border-[#182433] px-2.5 py-2 text-left text-[13px] last:border-0 hover:bg-[#101925]"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => {
                        router.push(adminPath(hit.href));
                        setQuery("");
                        setSearchOpen(false);
                        setMobileOpen(false);
                      }}
                    >
                      <span className="font-medium text-[#8bb7ec]">{hit.label}</span>
                      <span className="truncate text-[#7b8899]">{hit.desc}</span>
                    </button>
                  ))}
                </div>
              ) : null}
            </div>
            <AdminNotificationBell />
          </header>

          <main className="flex-1 px-4 py-5 lg:px-6 lg:pb-16">
            <div className="mx-auto max-w-[1560px]">
              <AdminBreadcrumb items={breadcrumbs} />
              {children}
            </div>
          </main>
        </div>
      </div>
    </div>
  );
}
