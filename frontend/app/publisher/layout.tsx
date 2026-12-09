"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { fetchMe } from "@/lib/api/auth";
import PublisherShell from "@/components/publisher/PublisherShell";
import PendingApprovalGate from "@/components/common/PendingApprovalGate";
import { getAuthToken } from "@/lib/auth/session";
import { homePathForUser, navigateTo } from "@/lib/auth/redirect";
import { isOnboardingPending, ONBOARDING_PATHS } from "@/lib/auth/onboardingFlag";

const PUBLIC_PATHS = new Set(["/publisher", "/publisher/register", "/publisher/login"]);

function normalizePath(path: string | null): string {
  if (!path) return "";
  // Static export uses trailingSlash — /publisher/login/ must still be public.
  // Compare case-insensitively so /Publisher behaves like /publisher.
  const lower = path.toLowerCase();
  if (lower.length > 1 && lower.endsWith("/")) return lower.slice(0, -1);
  return lower;
}

export default function PublisherLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [username, setUsername] = useState<string | undefined>();
  const [role, setRole] = useState<"owner" | "manager" | undefined>();
  // null = not checked yet, otherwise the publisher account status.
  const [status, setStatus] = useState<string | null>(null);
  const path = normalizePath(pathname);
  const isPublic = PUBLIC_PATHS.has(path);
  const isOnboarding = path === ONBOARDING_PATHS.publisher;

  useEffect(() => {
    if (isPublic) return;

    if (!getAuthToken()) {
      router.replace("/publisher/login");
      return;
    }

    fetchMe()
      .then((u) => {
        // A session opened on /admin/login is for the admin console only.
        if (u.admin_session) {
          router.replace("/publisher/login");
          return;
        }
        const isPublisher =
          u.roles?.some((r) => r.name === "publisher") ||
          (u.publisher_users?.some((m) => m.is_active) ?? false);

        if (!isPublisher) {
          // Signed in with another account type: go to its own dashboard.
          const home = homePathForUser(u);
          navigateTo(router, home === "/onboarding" ? "/publisher/register" : home);
          return;
        }

        // Publisher that just registered: finish onboarding first.
        if (!isOnboarding && isOnboardingPending(u.id, "publisher")) {
          router.replace(ONBOARDING_PATHS.publisher);
          return;
        }

        const active = u.publisher_users?.find((m) => m.is_active);
        setUsername(active?.publisher?.username ?? u.name);
        setRole(active?.role === "manager" ? "manager" : "owner");
        setStatus(active?.publisher?.status ?? "activated");
      })
      .catch(() => router.replace("/publisher/login"));
  }, [router, isPublic, isOnboarding, pathname]);

  if (isPublic || isOnboarding) {
    return <>{children}</>;
  }

  return (
    <PublisherShell username={username} role={role}>
      {status === null ? null : status === "activated" ? (
        children
      ) : (
        <PendingApprovalGate kind="publisher" rejected={status === "rejected"} />
      )}
    </PublisherShell>
  );
}
