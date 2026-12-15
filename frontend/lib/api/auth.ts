import { resolveMediaUrl } from "@/lib/mediaUrl";
import { apiFetch } from "@/lib/api/client";
import { getAuthToken } from "@/lib/auth/session";
import type { User } from "@/lib/api/types";

type AuthPayload = { user: User; token: string };

/** Signup no longer signs the person in: the email must be verified first. */
export type RegisterResult = {
  verification_required: true;
  email: string;
  message: string;
  otp_sent: boolean;
  debug_otp?: string | null;
};

export function register(input: {
  name: string;
  email: string;
  password: string;
  captcha_id?: string;
  captcha_answer?: string;
  referral_code?: string;
}) {
  return apiFetch<RegisterResult>("/api/v1/auth/register", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

/** Live uniqueness check for registration email fields. */
export function checkEmailAvailable(email: string) {
  const q = new URLSearchParams({ email: email.trim() });
  return apiFetch<{
    email: string;
    available: boolean;
    valid: boolean;
    message: string;
  }>(`/api/v1/auth/check-email?${q.toString()}`);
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

/**
 * A layout, a page and the header all call fetchMe() when a screen opens, and the API
 * loads four relations for every /auth/me. Calls made while one is already running share
 * that single request (nothing is cached afterwards, so a refetch after saving a profile
 * still returns fresh data).
 */
let meInFlight: { token: string | null; promise: Promise<User> } | null = null;

export function fetchMe(): Promise<User> {
  const token = getAuthToken();
  if (meInFlight && meInFlight.token === token) return meInFlight.promise;

  const promise: Promise<User> = apiFetch<User>("/api/v1/auth/me", { auth: true })
    .then((u) => ({
      ...u,
      // Make uploaded photo / cover URLs absolute so <img> loads them from the API host.
      avatar_url: resolveMediaUrl(u.avatar_url),
      ...("cover_url" in u ? { cover_url: resolveMediaUrl((u as { cover_url?: unknown }).cover_url) } : {}),
    }))
    .finally(() => {
      if (meInFlight?.promise === promise) meInFlight = null;
    });

  meInFlight = { token, promise };
  return promise;
}

export function logoutApi() {
  return apiFetch<{ message: string }>("/api/v1/auth/logout", {
    method: "POST",
    auth: true,
  });
}

/** Record that the signed-in user accepted the Terms & Conditions. */
export function acceptTerms(): Promise<{ terms_accepted_at: string | null }> {
  return apiFetch<{ terms_accepted_at: string | null }>("/api/v1/auth/terms/accept", {
    method: "POST",
    auth: true,
  });
}

/** Master dashboard "forgot password" step 1: emails a 6-digit code to an admin account. */
export function adminForgotPasswordOtp(input: {
  email: string;
  captcha_id: string;
  captcha_answer: string;
}) {
  return apiFetch<{ message: string; otp_sent?: boolean }>("/api/v1/auth/admin/forgot-password/otp", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

/** Step 2: code + new password. */
export function adminForgotPasswordReset(input: {
  email: string;
  otp: string;
  password: string;
  password_confirmation: string;
}) {
  return apiFetch<{ message: string }>("/api/v1/auth/admin/forgot-password/reset", {
    method: "POST",
    body: JSON.stringify(input),
  });
}
