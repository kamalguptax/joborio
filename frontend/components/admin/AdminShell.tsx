"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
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
  ChevronDown,
} from "lucide-react";
import { Suspense, useEffect, useMemo, useState } from "react";
import { logoutApi } from "@/lib/api/auth";
import { clearAuthToken, getAuthToken } from "@/lib/auth/session";
import { Toaster } from "@/components/ui/Toast";
import { readCachedUser } from "@/lib/auth/userCache";
import AdminNotificationBell from "@/components/admin/AdminNotificationBell";
import AdminBreadcrumb, {
  buildAdminBreadcrumbs,
} from "@/components/admin/AdminBreadcrumb";
import {
  adminNavFlat,
  adminPath,
  adminSidebarGroups,
  resolveActiveNav,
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
  "/admin/risk": ShieldAlert,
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
    rawHref: item.href,
    href: adminPath(item.href),
    icon: iconByHref[item.href.split("?")[0]] ?? LayoutDashboard,
    children: (item.children ?? []).map((child) => ({
      rawHref: child.href,
      href: adminPath(child.href),
      label: child.label,
    })),
  })),
}));

export default function AdminShell({ children }: { children: React.ReactNode }) {
  // useSearchParams needs a Suspense boundary for static export.
  return (
    <Suspense fallback={<div className="admin-console min-h-svh bg-[#0e0d15]" />}>
      <AdminShellInner>{children}</AdminShellInner>
    </Suspense>
  );
}

function AdminShellInner({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  // Next keeps this in sync with pushState/replaceState, so query-only changes
  // (e.g. ?view=launch) re-render the sidebar too.
  const search = useSearchParams().toString();
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({});
  const [adminName, setAdminName] = useState("Admin");

  useEffect(() => {
    const token = getAuthToken();
    if (token) setAdminName(readCachedUser(token)?.name || "Admin");
  }, []);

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

  const active = useMemo(
    () => resolveActiveNav(adminSidebarGroups, pathname, search),
    [pathname, search],
  );
  const activeLabel = active.label ?? "Overview";

  // Open the section that owns the page that is currently shown (and fold the rest).
  useEffect(() => {
    if (!active.itemHref) return;
    setOpenGroups({ [active.itemHref]: true });
  }, [active.itemHref]);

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
    <div className="admin-console min-h-svh bg-[#0e0d15] text-[#f4f3fa]">
      <Toaster />
      <div className="flex min-h-svh">
        <aside
          className={`fixed inset-y-0 left-0 z-50 flex h-svh max-h-svh w-[236px] flex-col overflow-hidden border-r border-[#2a2839] bg-[#15141e] transition-transform lg:sticky lg:top-0 lg:translate-x-0 ${
            mobileOpen ? "translate-x-0" : "-translate-x-full"
          }`}
        >
          <div className="flex shrink-0 items-center justify-between px-3 pb-2.5 pt-3.5">
            <Link href={adminPath("/admin/dashboard")} className="flex items-center gap-2.5 px-2">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/images/upclift-mark.svg" alt="" width={34} height={21} className="h-[21px] w-[34px] shrink-0 object-contain" />
              <div>
                <p className="font-[family-name:var(--font-admin-display)] text-[15px] font-semibold leading-none text-[#f4f3fa]">
                  Upclift
                </p>
                <p className="mt-0.5 text-[11px] text-[#8e8ca3]">Control room</p>
              </div>
            </Link>
            <button
              type="button"
              className="rounded-md p-1.5 text-[#b4b2c6] hover:bg-[#1c1b27] lg:hidden"
              onClick={() => setMobileOpen(false)}
              aria-label="Close menu"
            >
              <X size={18} />
            </button>
          </div>

          <nav
            aria-label="Admin"
            className="admin-sidebar-scroll min-h-0 flex-1 overflow-y-auto overscroll-contain px-2.5 pb-4"
          >
            {navGroups.map((group) => (
              <div key={group.label} className="mb-1">
                <p className="mb-1 mt-3.5 px-2 text-[10.5px] font-medium uppercase tracking-[0.09em] text-[#8e8ca3]">
                  {group.label}
                </p>
                <ul className="space-y-0.5">
                  {group.items.map(({ href, rawHref, label, icon: Icon, children }) => {
                    const hasChildren = children.length > 0;
                    const isOwner = active.itemHref === rawHref;
                    const open = hasChildren && Boolean(openGroups[rawHref]);
                    const rowCls = `group relative flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-left text-[13px] transition ${
                      isOwner
                        ? "bg-[#2b2940] font-medium text-[#c9c7f5]"
                        : "text-[#b4b2c6] hover:bg-[#1c1b27] hover:text-[#f4f3fa]"
                    }`;
                    const rail = isOwner ? (
                      <span
                        aria-hidden
                        className="absolute inset-y-2 left-0 w-[3px] rounded-r-full bg-[#8785d6]"
                      />
                    ) : null;

                    return (
                      <li key={`${group.label}:${rawHref}`}>
                        <Link
                          href={href}
                          aria-current={isOwner && !active.childHref ? "page" : undefined}
                          aria-expanded={hasChildren ? open : undefined}
                          onClick={(e) => {
                            if (hasChildren) {
                              if (isOwner) {
                                // Already inside this section: just fold / unfold it.
                                e.preventDefault();
                                setOpenGroups((c) => ({ ...c, [rawHref]: !c[rawHref] }));
                                return;
                              }
                              setOpenGroups((c) => ({ ...c, [rawHref]: true }));
                            }
                            setMobileOpen(false);
                          }}
                          className={rowCls}
                        >
                          {rail}
                          <Icon size={16} className="shrink-0 opacity-90" strokeWidth={1.7} />
                          <span className="flex-1 truncate">{label}</span>
                          {hasChildren ? (
                            <ChevronDown
                              size={14}
                              strokeWidth={2}
                              className={`shrink-0 text-[#8e8ca3] transition-transform duration-200 ${
                                open ? "rotate-180" : ""
                              }`}
                            />
                          ) : null}
                        </Link>

                        {hasChildren ? (
                          <div
                            className={`grid transition-[grid-template-rows] duration-200 ease-out ${
                              open ? "grid-rows-[1fr]" : "grid-rows-[0fr]"
                            }`}
                          >
                            <ul
                              className={`min-h-0 overflow-hidden ${open ? "" : "invisible"}`}
                            >
                              <li className="ml-[21px] mt-0.5 space-y-0.5 border-l border-[#2f2d44] pb-1 pl-2.5">
                                {children.map((child) => {
                                  const childActive =
                                    isOwner && active.childHref === child.rawHref;
                                  return (
                                    <Link
                                      key={child.rawHref}
                                      href={child.href}
                                      tabIndex={open ? 0 : -1}
                                      aria-current={childActive ? "page" : undefined}
                                      onClick={() => setMobileOpen(false)}
                                      className={`flex items-center gap-2 rounded-md px-2.5 py-1.5 text-[12.5px] transition ${
                                        childActive
                                          ? "bg-[#34324f] font-medium text-[#e2e1fb]"
                                          : "text-[#9d9bb3] hover:bg-[#1c1b27] hover:text-[#f4f3fa]"
                                      }`}
                                    >
                                      <span
                                        aria-hidden
                                        className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                                          childActive ? "bg-[#aeabe8]" : "bg-[#4a4870]"
                                        }`}
                                      />
                                      <span className="truncate">{child.label}</span>
                                    </Link>
                                  );
                                })}
                              </li>
                            </ul>
                          </div>
                        ) : null}
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </nav>

          <div className="shrink-0 space-y-0.5 border-t border-[#2a2839] p-2.5">
            <Link
              href="/"
              className="flex items-center gap-2 rounded-md px-2.5 py-2 text-[13px] text-[#8e8ca3] hover:bg-[#1c1b27] hover:text-[#f4f3fa]"
            >
              <ExternalLink size={15} />
              Public site
            </Link>
            <button
              type="button"
              onClick={signOut}
              className="flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-[13px] text-[#8e8ca3] hover:bg-[#1c1b27] hover:text-[#e5484d]"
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
          <header className="sticky top-0 z-30 flex flex-wrap items-center gap-2.5 border-b border-[#2a2839] bg-[rgba(14,13,21,.94)] px-4 py-2.5 backdrop-blur-md lg:px-6">
            <button
              type="button"
              className="rounded-md border border-[#34324a] p-2 text-[#b4b2c6] hover:bg-[#1c1b27] lg:hidden"
              onClick={() => setMobileOpen(true)}
              aria-label="Open menu"
            >
              <Menu size={18} />
            </button>
            <h2 className="mr-1.5 font-[family-name:var(--font-admin-display)] text-[15px] font-semibold text-[#f4f3fa]">
              {activeLabel === "Overview" ? `Welcome back, ${adminName}` : activeLabel}
            </h2>
            <div className="relative min-w-[180px] max-w-[380px] flex-1">
              <Search
                size={14}
                className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[#8e8ca3]"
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
                className="w-full rounded-md border border-[#34324a] bg-[#1c1b27] py-1.5 pl-8 pr-3 text-[13px] text-[#f4f3fa] outline-none placeholder:text-[#8e8ca3] focus:border-[#6664a8]"
              />
              {searchOpen && searchHits.length > 0 ? (
                <div className="absolute left-0 right-0 top-9 z-50 max-h-80 overflow-auto rounded-lg border border-[#34324a] bg-[#1c1b27]">
                  {searchHits.map((hit) => (
                    <button
                      key={hit.href}
                      type="button"
                      className="flex w-full gap-2 border-b border-[#2a2839] px-2.5 py-2 text-left text-[13px] last:border-0 hover:bg-[#232231]"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => {
                        router.push(adminPath(hit.href));
                        setQuery("");
                        setSearchOpen(false);
                        setMobileOpen(false);
                      }}
                    >
                      <span className="font-medium text-[#aeabe8]">{hit.label}</span>
                      <span className="truncate text-[#8e8ca3]">{hit.desc}</span>
                    </button>
                  ))}
                </div>
              ) : null}
            </div>
            <span className="ml-auto flex items-center gap-2 text-[13px]">
              <span className="hidden sm:inline">{adminName}</span>
              <span className="grid h-8 w-8 place-items-center rounded-full bg-[#6664a8] font-semibold">{adminName[0]?.toUpperCase()}</span>
            </span>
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
