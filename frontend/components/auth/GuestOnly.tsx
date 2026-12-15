"use client";

import { useEffect, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { fetchMe } from "@/lib/api/auth";
import { ApiClientError } from "@/lib/api/client";
import { clearAuthToken, getAuthToken } from "@/lib/auth/session";
import { clearCachedUser } from "@/lib/auth/userCache";
import {
  canVisit,
  hasLoginRole,
  homePathForRole,
  homePathForUser,
  navigateTo,
  nextForRole,
  type LoginRole,
} from "@/lib/auth/redirect";
import { sanitizeNextParam } from "@/lib/auth/safeRedirect";
import AuthShellSkeleton from "@/components/auth/AuthShellSkeleton";

/**
 * For login / signup / register pages. A signed-in user is sent straight to their
 * dashboard (or to ?next=) and never sees the form. Visitors without a valid
 * session see the page as usual.
 *
 * Auth is client-side (token in localStorage), so the check runs in the browser
 * once, on mount. Signing in from the form later does not re-trigger it.
 */
export default function GuestOnly({
  children,
  prefer,
  role,
  wide = false,
  fields = 3,
}: {
  children: ReactNode;
  prefer?: "employer";
  /** Skeleton shape: same as AuthShell's `wide` (registration pages). */
  wide?: boolean;
  /** Skeleton shape: number of input rows. */
  fields?: number;
  /**
   * Creator / brand / publisher pages: only a signed-in user of THIS account
   * type is sent on to the dashboard. Someone signed in as another type still
   * sees the form, so they can sign in with the right account.
   */
  role?: LoginRole;
}) {
  const router = useRouter();
  const [isGuest, setIsGuest] = useState(false);

  useEffect(() => {
    let cancelled = false;

    if (!getAuthToken()) {
      setIsGuest(true);
      return;
    }

    fetchMe()
      .then((me) => {
        if (cancelled) return;
        const next = sanitizeNextParam(
          new URLSearchParams(window.location.search).get("next"),
        );
        if (role) {
          // An admin-console session never counts as signed in on these pages.
          if (me.admin_session || !hasLoginRole(me, role)) {
            setIsGuest(true);
            return;
          }
          navigateTo(router, nextForRole(next, me, role) ?? homePathForRole(me, role));
          return;
        }
        navigateTo(
          router,
          next && canVisit(next, me) ? next : homePathForUser(me, { prefer }),
        );
      })
      .catch((err) => {
        if (cancelled) return;
        // Only drop the token when the server says it is no longer valid (401); if the
        // API is merely unreachable (or it is an admin-console token), keep it and let
        // the visitor see the form.
        if (err instanceof ApiClientError && err.status === 401) {
          clearAuthToken();
          clearCachedUser();
        }
        setIsGuest(true);
      });

    return () => {
      cancelled = true;
    };
  }, [router, prefer, role]);

  if (!isGuest) return <AuthShellSkeleton wide={wide} fields={fields} />;
  return <>{children}</>;
}
