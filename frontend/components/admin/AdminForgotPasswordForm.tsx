"use client";

import Link from "next/link";
import { FormEvent, useCallback, useEffect, useState } from "react";
import { AlertCircle, ArrowLeft, CheckCircle2, KeyRound, Mail, ShieldCheck } from "lucide-react";
import { adminForgotPasswordOtp, adminForgotPasswordReset } from "@/lib/api/auth";
import { ApiClientError } from "@/lib/api/client";
import MathCaptcha from "@/components/auth/MathCaptcha";
import PasswordInput from "@/components/auth/PasswordInput";

const RESEND_SECONDS = 30;

const field =
  "h-12 w-full rounded-xl border border-[#243244] bg-[#070d15] px-3.5 text-sm text-white placeholder:text-[#4f5d70] transition focus:border-[#2a7de1] focus:outline-none focus:ring-4 focus:ring-[#2a7de1]/20";
const label = "mb-1.5 block text-[13px] font-medium text-[#c3cedc]";
const primaryBtn =
  "inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#2a7de1] px-5 text-sm font-semibold text-white transition hover:bg-[#3a8bee] disabled:cursor-not-allowed disabled:opacity-60";

/** Master dashboard "forgot password": 1) email + captcha → OTP mail, 2) OTP + new password. */
export default function AdminForgotPasswordForm() {
  const [step, setStep] = useState<"email" | "reset" | "done">("email");
  const [email, setEmail] = useState("");
  const [captcha, setCaptcha] = useState({ captcha_id: "", captcha_answer: "" });
  const [captchaResetKey, setCaptchaResetKey] = useState(0);
  const [otp, setOtp] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [cooldown, setCooldown] = useState(0);

  const onCaptcha = useCallback((v: { captcha_id: string; captcha_answer: string }) => setCaptcha(v), []);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  function freshCaptcha() {
    setCaptcha({ captcha_id: "", captcha_answer: "" });
    setCaptchaResetKey((k) => k + 1);
  }

  async function sendOtp(e?: FormEvent) {
    e?.preventDefault();
    if (loading) return;
    setError(null);
    setInfo(null);
    if (!email.trim()) return setError("Enter your admin email.");
    if (!captcha.captcha_id || !captcha.captcha_answer.trim()) return setError("Complete the captcha.");
    setLoading(true);
    try {
      const res = await adminForgotPasswordOtp({
        email: email.trim(),
        captcha_id: captcha.captcha_id,
        captcha_answer: captcha.captcha_answer,
      });
      setInfo(res.message);
      setStep("reset");
      setCooldown(RESEND_SECONDS);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Could not send the code. Try again.");
      freshCaptcha();
    } finally {
      setLoading(false);
    }
  }

  async function onReset(e: FormEvent) {
    e.preventDefault();
    if (loading) return;
    setError(null);
    if (!/^\d{6}$/.test(otp)) return setError("Enter the 6-digit code from your email.");
    if (password.length < 8) return setError("New password must be at least 8 characters.");
    if (password !== confirm) return setError("Passwords do not match.");
    setLoading(true);
    try {
      await adminForgotPasswordReset({
        email: email.trim(),
        otp,
        password,
        password_confirmation: confirm,
      });
      setStep("done");
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Could not reset the password. Try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="admin-console flex min-h-svh items-center justify-center bg-[#04080d] px-5 py-10">
      <div className="w-full max-w-[440px]">
        <div className="mb-7 flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#2a7de1] text-white">
            <ShieldCheck size={20} aria-hidden="true" />
          </span>
          <span>
            <span className="block text-base font-semibold text-white">Master dashboard</span>
            <span className="block text-xs text-[#7b8899]">Admin access only</span>
          </span>
        </div>

        <div className="rounded-2xl border border-[#1c2a3b] bg-[#0a121c]/90 p-6 shadow-[0_30px_80px_-30px_rgba(0,0,0,0.9)] sm:p-8">
          {step === "done" ? (
            <div className="text-center">
              <CheckCircle2 size={40} className="mx-auto text-emerald-400" aria-hidden="true" />
              <h1 className="mt-4 text-xl font-bold text-white">Password updated</h1>
              <p className="mt-1 text-sm text-[#7b8899]">Sign in with your new password.</p>
              <Link href="/admin/login/" className={`${primaryBtn} mt-6`}>
                Go to admin sign in
              </Link>
            </div>
          ) : (
            <>
              <h1 className="text-xl font-bold tracking-tight text-white">Forgot password</h1>
              <p className="mt-1 text-sm text-[#7b8899]">
                {step === "email"
                  ? "Enter your admin email. We will email you a 6-digit code."
                  : `Enter the code sent to ${email.trim()} and choose a new password.`}
              </p>

              <form onSubmit={step === "email" ? sendOtp : onReset} noValidate className="mt-6 space-y-4">
                {error ? (
                  <p
                    role="alert"
                    className="flex items-start gap-2.5 rounded-xl border border-red-500/30 bg-red-500/10 px-3.5 py-3 text-sm text-red-200"
                  >
                    <AlertCircle size={16} className="mt-0.5 shrink-0 text-red-300" aria-hidden="true" />
                    <span>{error}</span>
                  </p>
                ) : null}
                {info && !error ? (
                  <p className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-3 text-sm text-emerald-200">
                    {info}
                  </p>
                ) : null}

                {step === "email" ? (
                  <>
                    <div>
                      <label htmlFor="af-email" className={label}>Admin email</label>
                      <input
                        id="af-email"
                        type="email"
                        autoComplete="username"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="admin@example.com"
                        className={field}
                      />
                    </div>
                    <MathCaptcha onChange={onCaptcha} resetKey={captchaResetKey} />
                    <button type="submit" disabled={loading} className={primaryBtn}>
                      <Mail size={16} aria-hidden="true" />
                      {loading ? "Sending…" : "Send code"}
                    </button>
                  </>
                ) : (
                  <>
                    <div>
                      <label htmlFor="af-otp" className={label}>6-digit code</label>
                      <input
                        id="af-otp"
                        inputMode="numeric"
                        autoComplete="one-time-code"
                        maxLength={6}
                        value={otp}
                        onChange={(e) => setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))}
                        placeholder="••••••"
                        className={`${field} text-center text-lg font-semibold tracking-[0.5em]`}
                      />
                    </div>
                    <div>
                      <label htmlFor="af-new" className={label}>New password</label>
                      <PasswordInput
                        id="af-new"
                        autoComplete="new-password"
                        minLength={8}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        className={field}
                      />
                    </div>
                    <div>
                      <label htmlFor="af-confirm" className={label}>Confirm new password</label>
                      <PasswordInput
                        id="af-confirm"
                        autoComplete="new-password"
                        value={confirm}
                        onChange={(e) => setConfirm(e.target.value)}
                        className={field}
                      />
                    </div>
                    <button type="submit" disabled={loading || otp.length !== 6} className={primaryBtn}>
                      <KeyRound size={16} aria-hidden="true" />
                      {loading ? "Updating…" : "Reset password"}
                    </button>
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[13px]">
                      <button
                        type="button"
                        disabled={cooldown > 0 || loading}
                        onClick={() => {
                          setStep("email");
                          setOtp("");
                          setInfo(null);
                          freshCaptcha();
                        }}
                        className="font-medium text-[#8fbff5] hover:text-white disabled:cursor-not-allowed disabled:text-[#4f5d70]"
                      >
                        {cooldown > 0 ? `Resend code in ${cooldown}s` : "Resend code"}
                      </button>
                    </div>
                  </>
                )}
              </form>
            </>
          )}
        </div>

        {step !== "done" ? (
          <p className="mt-6 text-center text-[13px]">
            <Link href="/admin/login/" className="inline-flex items-center gap-1.5 font-medium text-[#8fbff5] hover:text-white">
              <ArrowLeft size={14} aria-hidden="true" />
              Back to admin sign in
            </Link>
          </p>
        ) : null}
      </div>
    </div>
  );
}
