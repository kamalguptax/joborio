import { publicCodeForUser } from "@/lib/tracking/subid";

const TOKEN_KEY = "upclift_auth_token";
const CODE_KEY = "upclift_public_code";

/**
 * Login lives in sessionStorage: it survives a page refresh, but is wiped as soon as
 * the browser tab / window is closed, so closing the tab signs the user out
 * (Admin, Creator, Publisher, Brand and Network alike).
 * Older builds kept the token in localStorage; those leftovers are removed here so a
 * stale login can never survive a tab close.
 */
function dropLegacyLocalStorage(): void {
  try {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(CODE_KEY);
    localStorage.removeItem("upclift_user_cache");
  } catch {
    /* storage blocked: ignore */
  }
}

export function rememberPublicCode(user: {
  id: number;
  public_code?: string | null;
}): string {
  const code = publicCodeForUser(user);
  if (typeof window !== "undefined") {
    sessionStorage.setItem(CODE_KEY, code);
  }
  return code;
}

export function getPublicCode(): string | null {
  if (typeof window === "undefined") return null;
  return sessionStorage.getItem(CODE_KEY);
}

export function getAuthToken(): string | null {
  if (typeof window === "undefined") return null;
  dropLegacyLocalStorage();
  return sessionStorage.getItem(TOKEN_KEY);
}

export function setAuthToken(token: string): void {
  dropLegacyLocalStorage();
  sessionStorage.setItem(TOKEN_KEY, token);
}

export function clearAuthToken(): void {
  sessionStorage.removeItem(TOKEN_KEY);
  sessionStorage.removeItem(CODE_KEY);
  dropLegacyLocalStorage();
}

export function postLoginRedirect(hasCreator: boolean): string {
  return hasCreator ? "/creator/dashboard" : "/onboarding";
}
