import { resolveMediaUrl } from "@/lib/mediaUrl";
import { apiFetch } from "@/lib/api/client";
import type { User } from "@/lib/api/types";

type AuthPayload = { user: User; token: string };

export function register(input: {
  name: string;
  email: string;
  password: string;
  captcha_id?: string;
  captcha_answer?: string;
  referral_code?: string;
}) {
  return apiFetch<AuthPayload>("/api/v1/auth/register", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function login(input: {
  email: string;
  password: string;
  captcha_id?: string;
  captcha_answer?: string;
  /** Role-specific login page; the server refuses any other account type. */
  login_as?: "creator" | "employer" | "publisher";
}) {
  return apiFetch<AuthPayload>("/api/v1/auth/login", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

/** Master dashboard login: the server only issues a token to accounts with the admin role. */
export function adminLogin(input: {
  email: string;
  password: string;
  captcha_id: string;
  captcha_answer: string;
}) {
  return apiFetch<AuthPayload>("/api/v1/auth/admin/login", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export async function fetchMe(): Promise<User> {
  const u = await apiFetch<User>("/api/v1/auth/me", { auth: true });
  // Make uploaded photo / cover URLs absolute so <img> loads them from the API host.
  return {
    ...u,
    avatar_url: resolveMediaUrl(u.avatar_url),
    ...("cover_url" in u ? { cover_url: resolveMediaUrl((u as { cover_url?: unknown }).cover_url) } : {}),
  };
}

export function logoutApi() {
  return apiFetch<{ message: string }>("/api/v1/auth/logout", {
    method: "POST",
    auth: true,
  });
}
