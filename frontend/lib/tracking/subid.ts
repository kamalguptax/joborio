import { APP_URL, getApiBaseUrl } from "@/lib/config";

export function publicCodeForUser(user: {
  id: number;
  public_code?: string | null;
}): string {
  const stored = user.public_code?.trim();
  if (stored) return stored;
  return `VIG${String(user.id).padStart(3, "0")}`;
}

/** Add or replace subid on a WhatJobs / XML deeplink. */
export function withSubid(url: string, code: string): string {
  const id = code.trim();
  if (!url || !id) return url;
  try {
    const parsed = new URL(url);
    parsed.searchParams.set("subid", id);
    return parsed.toString();
  } catch {
    const join = url.includes("?") ? "&" : "?";
    return `${url}${join}subid=${encodeURIComponent(id)}`;
  }
}

/** Public site used in copied share links (current origin in browser, else APP_URL). */
function publicSiteBase(): string {
  if (typeof window !== "undefined" && window.location?.origin) {
    return window.location.origin.replace(/\/$/, "");
  }
  const fromEnv = (APP_URL || "").replace(/\/$/, "");
  return fromEnv || "https://upclift.sevenapps.in";
}

/** Fields used to build a readable job slug. Anything missing is simply left out. */
export type ShareJobMeta = {
  title?: string | null;
  company?: string | null;
  location?: string | null;
};

function slugPart(value: string | null | undefined): string {
  return (value || "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/** The part of a feed reference after the feed prefix: "vigyapanam-in:1831_20937359" -> "1831_20937359". */
function rawJobId(referenceId: string): string {
  const ref = referenceId.trim();
  const i = ref.lastIndexOf(":");
  return i >= 0 ? ref.slice(i + 1) : ref;
}

/** `position-company-location-{jobId}`. The job id is always the last "-" separated token. */
export function jobSlug(referenceId: string, meta?: ShareJobMeta): string {
  const id = rawJobId(referenceId).replace(/-/g, "_");
  const words = [meta?.title, meta?.company, meta?.location]
    .map(slugPart)
    .filter(Boolean)
    .join("-")
    .slice(0, 90)
    .replace(/-+$/g, "");
  return words ? `${words}-${id}` : id;
}

/** Reverse of jobSlug: pull the job id (last "-" token) back out of a slug. */
export function jobIdFromSlug(slug: string): string {
  const s = slug.trim();
  const i = s.lastIndexOf("-");
  return i >= 0 ? s.slice(i + 1) : s;
}

/**
 * Link a creator / network member copies: `/@{handleOrCode}/{position-company-location-jobId}`.
 * The sharer's id (e.g. VIG001) follows the "@". Opening it shows the job in a pop-up with
 * the description, similar jobs and "Apply now"; the click is counted when Apply now is pressed.
 * Needs the nginx rewrite for `/@name/slug` (see GoRedirect).
 */
export function shareJobUrl(code: string, referenceId: string, meta?: ShareJobMeta): string {
  const memberRef = code.trim();
  const who = ownHandleFor(memberRef) || memberRef;
  return `${publicSiteBase()}/@${encodeURIComponent(who)}/${jobSlug(referenceId, meta)}`;
}

/**
 * Creators have a public @handle: their own share links use it instead of the VIG code.
 * Read from the signed-in user cache, and only swapped in when `code` is that user's own
 * code, so a network member's or someone else's code is never replaced. The API accepts
 * either the code or the handle, so falling back to the code still works.
 */
function ownHandleFor(code: string): string {
  if (typeof window === "undefined" || !code) return "";
  try {
    const raw = sessionStorage.getItem("upclift_user_cache");
    if (!raw) return "";
    const user = (JSON.parse(raw) as { user?: { id: number; public_code?: string | null; creator?: { handle?: string | null } | null } }).user;
    const handle = user?.creator?.handle?.trim();
    if (!user || !handle) return "";
    const own = publicCodeForUser({ id: user.id, public_code: user.public_code });
    return own.toUpperCase() === code.toUpperCase() ? handle : "";
  } catch {
    return "";
  }
}

/** Campaign / employer destination share for network members (and creators when destination is known). */
export function shareDestinationUrl(
  code: string,
  destination: string,
  opts?: { title?: string; referenceId?: string },
): string {
  const memberRef = code.trim();
  const params = new URLSearchParams({
    code: memberRef,
    subid: memberRef,
    to: destination,
  });
  if (opts?.title) params.set("title", opts.title);
  if (opts?.referenceId) params.set("ref", opts.referenceId);
  return `${publicSiteBase()}/go/?${params.toString()}`;
}

/** API hop that records the click and redirects to the employer URL with subid. */
export function trackedClickUrl(
  code: string,
  destination: string,
  title?: string,
  referenceId?: string,
): string {
  const params = new URLSearchParams({ to: destination });
  if (title) params.set("title", title);
  if (referenceId) params.set("ref", referenceId);
  return `${getApiBaseUrl()}/api/v1/go/${encodeURIComponent(code)}?${params.toString()}`;
}
