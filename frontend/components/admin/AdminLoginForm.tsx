"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { FormEvent, useCallback, useEffect, useState } from "react";
import {
  AlertCircle,
  BadgeCheck,
  Banknote,
  Building2,
  LockKeyhole,
  Mail,
  Megaphone,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";
import { adminLogin, fetchMe } from "@/lib/api/auth";
import { ApiClientError } from "@/lib/api/client";
import { clearAuthToken, getAuthToken, rememberPublicCode, setAuthToken } from "@/lib/auth/session";
import { cacheUser } from "@/lib/auth/userCache";
import { sanitizeNextParam } from "@/lib/auth/safeRedirect";
import MathCaptcha, { isCaptchaFailureMessage } from "@/components/auth/MathCaptcha";
import PasswordInput from "@/components/auth/PasswordInput";

const ADMIN_HOME = "/admin/dashboard/";

const field =
  "h-12 w-full rounded-xl border border-[#243244] bg-[#070d15] pl-11 pr-3.5 text-sm text-white placeholder:text-[#4f5d70] transition focus:border-[#2a7de1] focus:outline-none focus:ring-4 focus:ring-[#2a7de1]/20";

const behindTheDoor = [
  { icon: Megaphone, title: "Campaigns", note: "Review, approve and pause live campaigns" },
  { icon: Banknote, title: "Payouts & withdrawals", note: "Release or hold creator earnings" },
  { icon: ShieldAlert, title: "Fraud & disputes", note: "Click quality, flags and resolutions" },
  { icon: Building2, title: "Brands & publishers", note: "Accounts, verification and access" },
];

/**
 * Master dashboard (admin console) sign-in — the ONLY way into /admin.
 * The server issues an admin session here and nowhere else, so creator,
 * brand and publisher logins can never open the console.
 */
export default function AdminLoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const next = sanitizeNextParam(searchParams.get("next"));
  const target = next && next.startsWith("/admin") && !next.startsWith("/admin/login") ? next : ADMIN_HOME;

  const [checking, setChecking] = useState(true);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [captcha, setCaptcha] = useState({ captcha_id: "", captcha_answer: "" });
  const [captchaResetKey, setCaptchaResetKey] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  // Already holding an admin session → straight to the dashboard.
  useEffect(() => {
    let cancelled = false;
    if (!getAuthToken()) {
      setChecking(false);
      return;
    }
    fetchMe()
      .then((me) => {
        if (cancelled) return;
        if (me.roles?.some((r) => r.name === "admin") && me.admin_session) router.replace(target);
        else setChecking(false);
      })
      .catch(() => {
        if (!cancelled) setChecking(false);
      });
    return () => {
      cancelled = true;
    };
  }, [router, target]);

  const onCaptcha = useCallback((v: { captcha_id: string; captcha_answer: string }) => setCaptcha(v), []);

  function resetCaptcha() {
    setCaptcha({ captcha_id: "", captcha_answer: "" });
    setCaptchaResetKey((k) => k + 1);
  }

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (loading) return;
    setError(null);

    if (!email.trim() || !password) {
      setError("Enter your email and password.");
      return;
    }
    if (!captcha.captcha_id || !captcha.captcha_answer.trim()) {
      setError("Complete the captcha.");
      return;
    }

    setLoading(true);
    try {
      const data = await adminLogin({
        email: email.trim(),
        password,
        captcha_id: captcha.captcha_id,
        captcha_answer: captcha.captcha_answer,
      });
      setAuthToken(data.token);

      const me = await fetchMe();
      if (!me.roles?.some((r) => r.name === "admin") || !me.admin_session) {
        clearAuthToken();
        setError("This account does not have admin access.");
        resetCaptcha();
        return;
      }
      rememberPublicCode(me);
      cacheUser(me, getAuthToken());
      router.replace(target);
    } catch (err) {
      const message =
        err instanceof ApiClientError ? err.message : "Unable to sign in. Check the API is running.";
      setError(message);
      resetCaptcha();
      if (!(err instanceof ApiClientError) || !isCaptchaFailureMessage(message)) setPassword("");
    } finally {
      setLoading(false);
    }
  }

  if (checking) {
    return (
      <div className="admin-console flex min-h-svh items-center justify-center bg-[#04080d]">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-[#24303f] border-t-[#2a7de1]" />
      </div>
    );
  }

  return (
    <div className="admin-console relative min-h-svh overflow-hidden bg-[#04080d]">
      {/* faint grid + one blue glow behind the form */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-[0.5]"
        style={{
          backgroundImage:
            "linear-gradient(rgba(120,150,190,0.07) 1px, transparent 1px), linear-gradient(90deg, rgba(120,150,190,0.07) 1px, transparent 1px)",
          backgroundSize: "48px 48px",
          maskImage: "radial-gradient(ellipse at 70% 40%, #000 0%, transparent 72%)",
          WebkitMaskImage: "radial-gradient(ellipse at 70% 40%, #000 0%, transparent 72%)",
        }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-40 top-1/4 h-[560px] w-[560px] rounded-full bg-[#2a7de1]/20 blur-[140px]"
      />

      <div className="relative mx-auto grid min-h-svh w-full max-w-6xl items-center gap-12 px-5 py-10 sm:px-8 lg:grid-cols-[1.05fr_minmax(0,440px)] lg:gap-20">
        {/* Left: what this door opens */}
        <section className="hidden lg:block">
          <div className="flex items-center gap-3">
            <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#2a7de1] text-white shadow-[0_10px_30px_-8px_rgba(42,125,225,0.8)]">
              <ShieldCheck size={22} aria-hidden="true" />
            </span>
            <span className="text-lg font-semibold tracking-tight text-white">Upclift</span>
          </div>

          <h1 className="font-display mt-14 max-w-md text-5xl font-bold leading-[1.05] tracking-tight text-white">
            Master dashboard
          </h1>
          <p className="mt-4 max-w-md text-[15px] leading-relaxed text-[#8493a7]">
            The control room for everything that moves money and traffic on the platform. Restricted to
            admin accounts.
          </p>

          <ul className="mt-12 max-w-md divide-y divide-[#142030] border-y border-[#142030]">
            {behindTheDoor.map(({ icon: Icon, title, note }) => (
              <li key={title} className="flex items-center gap-4 py-4">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#0c1522] text-[#5aa0f0] ring-1 ring-[#1b2a3d]">
                  <Icon size={18} aria-hidden="true" />
                </span>
                <span>
                  <span className="block text-sm font-semibold text-[#e6edf6]">{title}</span>
                  <span className="block text-[13px] text-[#6d7c90]">{note}</span>
                </span>
              </li>
            ))}
          </ul>
        </section>

        {/* Right: sign-in */}
        <section className="mx-auto w-full max-w-[440px]">
          <div className="mb-7 flex items-center gap-3 lg:hidden">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#2a7de1] text-white">
              <ShieldCheck size={20} aria-hidden="true" />
            </span>
            <span>
              <span className="block text-base font-semibold text-white">Master dashboard</span>
              <span className="block text-xs text-[#7b8899]">Admin access only</span>
            </span>
          </div>

          <div className="rounded-2xl border border-[#1c2a3b] bg-[#0a121c]/90 p-6 shadow-[0_30px_80px_-30px_rgba(0,0,0,0.9)] backdrop-blur sm:p-8">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="text-xl font-bold tracking-tight text-white">Admin sign in</h2>
                <p className="mt-1 text-sm text-[#7b8899]">Use your admin email and password.</p>
              </div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#2a7de1]/12 px-2.5 py-1 text-xs font-medium text-[#6fb0ff] ring-1 ring-[#2a7de1]/30">
                <BadgeCheck size={13} aria-hidden="true" />
                Secure
              </span>
            </div>

            <form onSubmit={onSubmit} noValidate className="mt-6 space-y-4">
              {error ? (
                <p
                  role="alert"
                  className="flex items-start gap-2.5 rounded-xl border border-red-500/30 bg-red-500/10 px-3.5 py-3 text-sm text-red-200"
                >
                  <AlertCircle size={16} className="mt-0.5 shrink-0 text-red-300" aria-hidden="true" />
                  <span>{error}</span>
                </p>
              ) : null}

              <div>
                <label htmlFor="admin-email" className="mb-1.5 block text-[13px] font-medium text-[#c3cedc]">
                  Admin email
                </label>
                <div className="relative">
                  <Mail
                    size={17}
                    aria-hidden="true"
                    className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#5b6a7e]"
                  />
                  <input
                    id="admin-email"
                    type="email"
                    autoComplete="username"
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      if (error) setError(null);
                    }}
                    placeholder="admin@example.com"
                    className={field}
                  />
                </div>
              </div>

              <div>
                <label htmlFor="admin-password" className="mb-1.5 block text-[13px] font-medium text-[#c3cedc]">
                  Password
                </label>
                <div className="relative">
                  <LockKeyhole
                    size={17}
                    aria-hidden="true"
                    className="pointer-events-none absolute left-3.5 top-1/2 z-10 -translate-y-1/2 text-[#5b6a7e]"
                  />
                  <PasswordInput
                    id="admin-password"
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      if (error) setError(null);
                    }}
                    placeholder="Enter your password"
                    className={field}
                  />
                </div>
              </div>

              <div className="-mt-1 text-right">
                <Link
                  href="/admin/login/forgot-password/"
                  className="text-[13px] font-medium text-[#8fbff5] hover:text-white"
                >
                  Forgot password?
                </Link>
              </div>

              <div className="rounded-xl">
                <MathCaptcha onChange={onCaptcha} resetKey={captchaResetKey} />
              </div>

              <button
                type="submit"
                disabled={loading}
                className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#2a7de1] px-5 text-sm font-semibold text-white shadow-[0_14px_30px_-12px_rgba(42,125,225,0.9)] transition hover:bg-[#3a8bee] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#6fb0ff] disabled:cursor-not-allowed disabled:opacity-60"
              >
                {loading ? (
                  <>
                    <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />
                    Signing in…
                  </>
                ) : (
                  "Sign in to master dashboard"
                )}
              </button>
            </form>
          </div>

          <p className="mt-6 text-center text-[13px] leading-relaxed text-[#6d7c90]">
            Not an admin? Use your own login:{" "}
            <Link href="/creator/login" className="font-medium text-[#8fbff5] hover:text-white">
              Creator
            </Link>
            ,{" "}
            <Link href="/brand/login" className="font-medium text-[#8fbff5] hover:text-white">
              Brand
            </Link>{" "}
            or{" "}
            <Link href="/publisher/login" className="font-medium text-[#8fbff5] hover:text-white">
              Publisher
            </Link>
            .
          </p>
        </section>
      </div>
    </div>
  );
}
