"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { fetchMe } from "@/lib/api/auth";
import PublisherShell from "@/components/publisher/PublisherShell";
import PendingApprovalGate from "@/components/common/PendingApprovalGate";
import AuthUnreachable from "@/components/auth/AuthUnreachable";
import { CenteredCardSkeleton } from "@/components/ui/Skeleton";
import { classifyAuthError } from "@/lib/auth/authFailure";
import { getAuthToken } from "@/lib/auth/session";
import { homePathForUser, navigateTo, publisherOnboardingPending } from "@/lib/auth/redirect";
import { ONBOARDING_PATHS } from "@/lib/auth/onboardingFlag";

const PUBLIC_PATHS = new Set(["/publisher", "/publisher/register", "/publisher/login", "/publisher/verify"]);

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
  const [account, setAccount] = useState({ name: "", email: "" });
  // The session could not be checked (API down / slow): not the same as "signed out".
  const [unreachable, setUnreachable] = useState(false);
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

        // Onboarding not finished (server says so): nothing else opens until it is done,
        // and the account is not sent to admin for approval before that.
        if (!isOnboarding && publisherOnboardingPending(u)) {
          router.replace(ONBOARDING_PATHS.publisher);
          return;
        }

        const active = u.publisher_users?.find((m) => m.is_active);
        setUsername(active?.publisher?.username ?? u.name);
        setRole(active?.role === "manager" ? "manager" : "owner");
        setAccount({ name: u.name, email: u.email });
        setStatus(active?.publisher?.status ?? "activated");
      })
      .catch((err) => {
        // Only a rejected login goes back to the login page. A network hiccup must
        // not bounce a signed-in publisher there (login -> dashboard -> login flicker).
        if (classifyAuthError(err) === "signed-out") router.replace("/publisher/login");
        else setUnreachable(true);
      });
    // `pathname` is not a dependency: isPublic / isOnboarding already follow it, and
    // re-checking the session on every sub-page click only adds chances to fail.
  }, [router, isPublic, isOnboarding]);

  if (isPublic || isOnboarding) {
    return <>{children}</>;
  }

  if (unreachable) return <AuthUnreachable />;

  // Until we know the account is verified, show nothing of the dashboard: no sidebar,
  // no header. Not-yet-verified accounts get the full-screen verification page.
  if (status === null) return <CenteredCardSkeleton />;
  if (status !== "activated") {
    return <PendingApprovalGate kind="publisher" rejected={status === "rejected"} {...account} />;
  }

  return (
    <PublisherShell username={username} role={role}>
      {children}
    </PublisherShell>
  );
}
