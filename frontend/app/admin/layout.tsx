"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import AdminShell from "@/components/admin/AdminShell";
import { fetchMe } from "@/lib/api/auth";
import { getAuthToken } from "@/lib/auth/session";

export default function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const router = useRouter();
  const pathname = usePathname() ?? "";
  const [ok, setOk] = useState(false);
  // The admin sign-in page lives inside /admin but must render without the console shell.
  const isLoginPage = pathname.startsWith("/admin/login");

  useEffect(() => {
    if (isLoginPage) return;
    const toLogin = () =>
      router.replace(`/admin/login/?next=${encodeURIComponent(pathname || "/admin/dashboard/")}`);
    if (!getAuthToken()) {
      toLogin();
      return;
    }
    fetchMe()
      .then((u) => {
        const isAdmin = u.roles?.some((r) => r.name === "admin");
        // Master dashboard opens only for a session created on /admin/login.
        if (!isAdmin || !u.admin_session) {
          router.replace("/admin/login/");
          return;
        }
        setOk(true);
      })
      .catch(toLogin);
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
