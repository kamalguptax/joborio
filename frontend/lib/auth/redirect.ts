import type { User } from "@/lib/api/types";
import { postLoginRedirect } from "@/lib/auth/session";
import {
  ONBOARDING_PATHS,
  clearOnboardingPending,
  isOnboardingPending,
} from "@/lib/auth/onboardingFlag";

/** Admin console on this site (not a separate admin.upclift.com host). */
export const ADMIN_HOME_PATH = "/admin/dashboard";

/** The only way into the master dashboard. */
export const ADMIN_LOGIN_PATH = "/admin/login";

/** Which account types this user has. One user can have more than one. */
export function roleFlags(me: User) {
  const roles = me.roles ?? [];
  const has = (name: string) => roles.some((r) => r.name === name);
  return {
    isAdmin: has("admin"),
    isPublisher:
      has("publisher") || (me.publisher_users?.some((m) => m.is_active) ?? false),
    isNetworkMember: has("network_member"),
    isEmployer: has("employer"),
    isCreator: !!me.creator,
  };
}

/**
 * True while a publisher OWNER has not finished onboarding. Decided by the server
 * (`onboarding_completed_at`), so it works on any device / after any login. Only an
 * old API without the field falls back to the local "just registered" flag.
 */
export function publisherOnboardingPending(me: User): boolean {
  const m = me.publisher_users?.find((x) => x.is_active);
  const done = m?.publisher?.onboarding_completed_at;
  if (m && done !== undefined) {
    return m.role === "owner" && done === null;
  }
  return isOnboardingPending(me.id, "publisher");
}

/**
 * True while a creator still has to finish onboarding. The server's
 * `onboarding_completed_at` wins: once it is set, onboarding never opens again
 * (the creator waits on the "under verification" screen instead).
 */
export function creatorOnboardingPending(me: User): boolean {
  if (me.creator?.onboarding_completed_at) {
    // Finished on the server: drop a stale local "pending" flag (e.g. onboarding was
    // completed on another device), otherwise login would flash /onboarding first.
    clearOnboardingPending(me.id, "creator");
    return false;
  }
  if (isOnboardingPending(me.id, "creator")) return true;
  // New browser / device: no local flag, but the profile was never finished.
  const f = roleFlags(me);
  const onlyCreator =
    f.isCreator && !f.isEmployer && !f.isPublisher && !f.isNetworkMember && !f.isAdmin;
  return onlyCreator;
}

/** Fresh account: no creator profile, no employer, no publisher, nothing yet. */
export function hasNoRole(me: User): boolean {
  const f = roleFlags(me);
  return !(f.isAdmin || f.isPublisher || f.isNetworkMember || f.isEmployer || f.isCreator);
}

/**
 * Whether the marketing site header should treat this user as signed in.
 * Admin-console sessions (`admin_session`) and admin-only accounts stay off
 * the public chrome — they use /admin only.
 */
export function isPublicMarketingUser(me: User): boolean {
  if (me.admin_session) return false;
  const f = roleFlags(me);
  if (f.isAdmin && !(f.isPublisher || f.isNetworkMember || f.isEmployer || f.isCreator)) {
    return false;
  }
  return true;
}

/**
 * Where a signed-in user lands, based on their account type:
 *   admin          -> /admin/dashboard
 *   publisher      -> /publisher/dashboard   (/publisher/onboarding until finished)
 *   network member -> /network/dashboard     (/network/onboarding until finished)
 *   brand/employer -> /brand/dashboard    (/brand/onboarding until finished)
 *   creator        -> /creator/dashboard
 *   nothing yet    -> /onboarding (creator onboarding)
 * `prefer: "employer"` is for the brand login page: a user who is both a
 * creator and a brand lands on the brand dashboard there.
 */
export function homePathForUser(
  me: User,
  opts?: { prefer?: "employer" },
): string {
  const f = roleFlags(me);
  // The master dashboard is opened only from /admin/login, never from a public
  // login. An admin-only account that lands here is sent to its own login.
  if (f.isAdmin && !(f.isPublisher || f.isNetworkMember || f.isEmployer || f.isCreator)) {
    return ADMIN_LOGIN_PATH;
  }
  // A freshly registered brand / publisher / network member finishes their own
  // onboarding first (the flag is set by their register form).
  if (f.isPublisher) {
    return publisherOnboardingPending(me)
      ? ONBOARDING_PATHS.publisher
      : "/publisher/dashboard";
  }
  if (f.isNetworkMember) {
    return isOnboardingPending(me.id, "network")
      ? ONBOARDING_PATHS.network
      : "/network/dashboard";
  }
  if (f.isCreator && creatorOnboardingPending(me) && opts?.prefer !== "employer") {
    return ONBOARDING_PATHS.creator;
  }
  if (f.isEmployer && (opts?.prefer === "employer" || !f.isCreator)) {
    return isOnboardingPending(me.id, "employer")
      ? ONBOARDING_PATHS.employer
      : "/brand/dashboard";
  }
  if (f.isCreator) {
    if (creatorOnboardingPending(me)) {
      return ONBOARDING_PATHS.creator;
    }
    return "/creator/dashboard";
  }
  return postLoginRedirect(false);
}

/** May this user open `path`? Used so `?next=` can never land on the wrong account's area. */
export function canVisit(path: string, me: User): boolean {
  const f = roleFlags(me);
  const p = path.split(/[?#]/)[0];
  if (p.startsWith("/admin")) return f.isAdmin;
  if (p.startsWith("/publisher")) return f.isPublisher;
  if (p.startsWith("/network")) return f.isNetworkMember;
  if (p.startsWith("/creator")) return f.isCreator;
  if (p.startsWith("/brand/setup")) {
    return !(f.isEmployer || f.isAdmin || f.isPublisher || f.isNetworkMember);
  }
  if (p === "/brand" || p.startsWith("/brand/")) {
    const open = ["/brand/login", "/brand/register", "/brand/verify", "/brand/onboarding"];
    if (open.some((x) => p === x || p.startsWith(`${x}/`))) return true;
    return f.isEmployer;
  }
  if (p.startsWith("/onboarding")) {
    return hasNoRole(me) || creatorOnboardingPending(me);
  }
  return true;
}

/** Client-side navigation that also works for absolute URLs (admin app). */
export function navigateTo(router: { replace: (path: string) => void }, path: string) {
  if (/^https?:\/\//i.test(path)) {
    window.location.href = path;
  } else {
    router.replace(path);
  }
}

/**
 * Which login page the visitor used. Each role-specific login page only lets
 * its own account type in and sends it to its own dashboard.
 *   creator   -> /creator/login   -> /creator/dashboard
 *   employer  -> /brand/login     -> /brand/dashboard
 *   publisher -> /publisher/login -> /publisher/dashboard
 */
export type LoginRole = "creator" | "employer" | "publisher";

export const LOGIN_ROLE_INFO: Record<
  LoginRole,
  { label: string; loginPath: string; area: string }
> = {
  creator: { label: "Creator", loginPath: "/creator/login", area: "/creator" },
  employer: { label: "Brand", loginPath: "/brand/login", area: "/brand" },
  publisher: { label: "Publisher", loginPath: "/publisher/login", area: "/publisher" },
};

/** Does this user actually have the account type of the login page? */
export function hasLoginRole(me: User, role: LoginRole): boolean {
  const f = roleFlags(me);
  if (role === "creator") return f.isCreator;
  if (role === "employer") return f.isEmployer;
  return f.isPublisher;
}

/** Dashboard (or onboarding, while it is pending) for exactly this account type. */
export function homePathForRole(me: User, role: LoginRole): string {
  if (role === "creator") {
    return creatorOnboardingPending(me)
      ? ONBOARDING_PATHS.creator
      : "/creator/dashboard";
  }
  if (role === "employer") {
    return isOnboardingPending(me.id, "employer")
      ? ONBOARDING_PATHS.employer
      : "/brand/dashboard";
  }
  return publisherOnboardingPending(me)
    ? ONBOARDING_PATHS.publisher
    : "/publisher/dashboard";
}

/** `?next=` is only honoured when it is inside the area of the login page used. */
export function nextForRole(
  next: string | null,
  me: User,
  role: LoginRole,
): string | null {
  if (!next || !canVisit(next, me)) return null;
  const area = LOGIN_ROLE_INFO[role].area;
  const p = next.split(/[?#]/)[0];
  return p === area || p.startsWith(`${area}/`) ? next : null;
}

/** Which account types this user has, as readable names (for error messages). */
export function accountTypeNames(me: User): string[] {
  const f = roleFlags(me);
  const names: string[] = [];
  if (f.isAdmin) names.push("Admin");
  if (f.isPublisher) names.push("Publisher");
  if (f.isNetworkMember) names.push("Network Member");
  if (f.isEmployer) names.push("Brand");
  if (f.isCreator) names.push("Creator");
  return names;
}

/** Login page the user should have used (shown in the "wrong login page" message). */
export function actualLoginPath(me: User): { label: string; href: string } {
  const f = roleFlags(me);
  if (f.isAdmin && !(f.isPublisher || f.isNetworkMember || f.isEmployer || f.isCreator)) {
    return { label: "Admin login", href: ADMIN_LOGIN_PATH };
  }
  if (f.isPublisher) return { label: "Publisher login", href: "/publisher/login" };
  if (f.isNetworkMember) return { label: "the main login", href: "/login" };
  if (f.isEmployer && !f.isCreator) return { label: "Brand login", href: "/brand/login" };
  if (f.isCreator) return { label: "Creator login", href: "/creator/login" };
  if (f.isEmployer) return { label: "Brand login", href: "/brand/login" };
  return { label: "the main login", href: "/login" };
}

/** Message + link for signing in on the wrong role page. */
export function wrongLoginMessage(me: User, role: LoginRole) {
  const names = accountTypeNames(me);
  const actual = actualLoginPath(me);
  const have = names.length ? names.join(" / ") : "different";
  return {
    message: `This email is registered as a ${have} account, not a ${LOGIN_ROLE_INFO[role].label} account.`,
    linkLabel: `Use ${actual.label}`,
    linkHref: actual.href,
  };
}
