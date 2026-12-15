"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { fetchMe } from "@/lib/api/auth";
import { claimCreatorReferral } from "@/lib/api/creator";
import CreatorShell from "@/components/creator/CreatorShell";
import PendingApprovalGate from "@/components/common/PendingApprovalGate";
import AuthUnreachable from "@/components/auth/AuthUnreachable";
import { CenteredCardSkeleton } from "@/components/ui/Skeleton";
import { classifyAuthError } from "@/lib/auth/authFailure";
import { clearReferralCode, getReferralCode } from "@/lib/auth/referralStorage";
import { getAuthToken } from "@/lib/auth/session";
import { creatorOnboardingPending, homePathForUser, navigateTo } from "@/lib/auth/redirect";

export default function CreatorLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [handle, setHandle] = useState<string | undefined>();
  // null = not checked yet, otherwise the creator's approval status.
  const [approval, setApproval] = useState<string | null>(null);
  const [account, setAccount] = useState({ name: "", email: "" });
  // The session could not be checked (API down / slow): not the same as "signed out".
  const [unreachable, setUnreachable] = useState(false);
  const path =
    pathname && pathname.length > 1 && pathname.endsWith("/")
      ? pathname.slice(0, -1)
      : pathname;
  const isPublicAuth =
    path === "/creator/register" ||
    path === "/creator/login" ||
    // Email-code step right after signup: the visitor has no session until the code is entered.
    path === "/creator/verify" ||
    path === "/creator/pending";

  useEffect(() => {
    if (isPublicAuth) return;

    if (!getAuthToken()) {
      router.replace("/creator/login");
      return;
    }
    fetchMe()
      .then((u) => {
        // A session opened on /admin/login is for the admin console only.
        if (u.admin_session) {
          router.replace("/creator/login");
          return;
        }
        // Not a creator: every account type goes to its own place
        // (publisher -> publisher dashboard, brand -> employer dashboard,
        //  brand-new account -> creator onboarding).
        if (!u.creator) {
          navigateTo(router, homePathForUser(u));
          return;
        }
        // Just signed up: finish onboarding before the dashboard.
        if (creatorOnboardingPending(u)) {
          router.replace("/onboarding");
          return;
        }
        const status = u.creator.approval_status ?? "pending";
        setHandle(u.creator.handle);
        setAccount({ name: u.name, email: u.email });
        setApproval(status);
        // Not verified yet: show the blurred "under verification" screen, no data calls.
        if (status !== "approved") return;

        // Repair missed attribution when signup created the creator before
        // onboarding applied the invite code.
        const pendingRef = getReferralCode();
        if (pendingRef) {
          claimCreatorReferral(pendingRef)
            .then((res) => {
              if (res.attached) clearReferralCode();
            })
            .catch(() => undefined);
        }
      })
      .catch((err) => {
        // Only a rejected login goes back to the login page. A network hiccup must
        // not bounce a signed-in creator there (login -> dashboard -> login flicker).
        if (classifyAuthError(err) === "signed-out") router.replace("/creator/login");
        else setUnreachable(true);
      });
  }, [router, isPublicAuth]);

  if (isPublicAuth) {
    return <>{children}</>;
  }

  if (unreachable) return <AuthUnreachable />;

  // Until we know the account is verified, show nothing of the dashboard: no sidebar,
  // no header. Not-yet-verified accounts get the full-screen verification page.
  if (approval === null) return <CenteredCardSkeleton />;
  if (approval !== "approved") {
    return <PendingApprovalGate kind="creator" rejected={approval === "rejected"} {...account} />;
  }

  return <CreatorShell handle={handle}>{children}</CreatorShell>;
}
