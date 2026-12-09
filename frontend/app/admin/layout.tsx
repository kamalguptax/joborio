"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import AdminShell from "@/components/admin/AdminShell";
import { fetchMe } from "@/lib/api/auth";
import { getAuthToken } from "@/lib/auth/session";
import { cacheUser, readCachedUser } from "@/lib/auth/userCache";

/** Re-check /auth/me at most this often while moving around the admin console. */
const REVERIFY_MS = 5 * 60 * 1000;

export default function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const router = useRouter();
  const pathname = usePathname() ?? "";
  const [ok, setOk] = useState(false);
  const lastVerified = useRef(0);
  // The admin sign-in page lives inside /admin but must render without the console shell.
  const isLoginPage = pathname.startsWith("/admin/login");

  useEffect(() => {
    if (isLoginPage) return;
    const toLogin = () =>
      router.replace(`/admin/login/?next=${encodeURIComponent(pathname || "/admin/dashboard/")}`);
    const token = getAuthToken();
    if (!token) {
      toLogin();
      return;
    }

    // Moving between admin pages must not run /auth/me again every single time.
    if (Date.now() - lastVerified.current < REVERIFY_MS) return;

    // A returning admin (user cached at sign-in) gets the console immediately, so the page's
    // own data request starts in parallel with /auth/me instead of waiting behind it. The API
    // still checks the admin token on every call, and a failed check below signs them out.
    const cached = readCachedUser(token);
    if (cached?.admin_session && cached.roles?.some((r) => r.name === "admin")) {
      queueMicrotask(() => setOk(true));
    }

    fetchMe()
      .then((u) => {
        const isAdmin = u.roles?.some((r) => r.name === "admin");
        // Master dashboard opens only for a session created on /admin/login.
        if (!isAdmin || !u.admin_session) {
          lastVerified.current = 0;
          setOk(false);
          router.replace("/admin/login/");
          return;
        }
        lastVerified.current = Date.now();
        cacheUser(u, token);
        setOk(true);
      })
      .catch(() => {
        lastVerified.current = 0;
        setOk(false);
        toLogin();
      });
  }, [router, pathname, isLoginPage]);

  if (isLoginPage) return <>{children}</>;

  if (!ok) {
    return (
      <div className="admin-console flex min-h-svh items-center justify-center bg-[#04080d]">
        <div className="text-center">
          <div className="mx-auto h-8 w-8 animate-spin rounded-full border-2 border-[#24303f] border-t-[#2a7de1]" />
          <p className="mt-4 text-sm text-[#7b8899]">Verifying admin access…</p>
        </div>
      </div>
    );
  }

  return <AdminShell>{children}</AdminShell>;
}
