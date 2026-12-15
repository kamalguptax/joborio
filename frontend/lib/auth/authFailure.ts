import { ApiClientError } from "@/lib/api/client";
import { clearAuthToken } from "@/lib/auth/session";
import { clearCachedUser } from "@/lib/auth/userCache";

/**
 * What a failed /auth/me means for a protected screen.
 *
 *   "signed-out"  -> the server rejected the login (401 / 403): go to the login page.
 *   "unreachable" -> network error, timeout, 5xx, rate limit ...: the session may
 *                    still be fine, so do NOT bounce to the login page (that was
 *                    what made a refresh flash login -> dashboard -> login).
 *
 * A 401 means the token is dead, so it is dropped here. A 403 (e.g. an admin-console
 * token) is left alone.
 */
export type AuthFailure = "signed-out" | "unreachable";

export function classifyAuthError(err: unknown): AuthFailure {
  if (err instanceof ApiClientError && (err.status === 401 || err.status === 403)) {
    if (err.status === 401) {
      clearAuthToken();
      clearCachedUser();
    }
    return "signed-out";
  }
  return "unreachable";
}
