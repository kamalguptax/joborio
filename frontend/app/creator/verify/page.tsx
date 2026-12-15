"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { FormEvent, Suspense, useEffect, useState } from "react";
import { acceptTerms } from "@/lib/api/auth";
import { resendEmailOtp, verifyEmailOtp } from "@/lib/api/brandAuth";
import { ApiClientError } from "@/lib/api/client";
import { rememberPublicCode, setAuthToken } from "@/lib/auth/session";
import { markOnboardingPending } from "@/lib/auth/onboardingFlag";
import AuthShell from "@/components/auth/AuthShell";
import {
  authAlertError,
  authAlertSuccess,
  authField,
  authLabel,
  authLink,
  authPrimaryButton,
} from "@/components/auth/authStyles";
import { FormSkeleton } from "@/components/ui/Skeleton";

const EMAIL_KEY = "upclift_creator_verify_email";
const DEBUG_OTP_KEY = "upclift_creator_debug_otp";
const TERMS_KEY = "upclift_creator_terms_accepted";

function VerifyForm() {
  const router = useRouter();
  const params = useSearchParams();
  const [email, setEmail] = useState("");
  const [otp, setOtp] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const fromQuery = params.get("email");
    const stored = sessionStorage.getItem(EMAIL_KEY);
    setEmail((fromQuery || stored || "").trim());
    const debugOtp = sessionStorage.getItem(DEBUG_OTP_KEY);
    if (debugOtp) setInfo(`Dev OTP: ${debugOtp}`);
    else setInfo("We sent a 6-digit code to your email. It expires in 15 minutes.");
  }, [params]);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const data = await verifyEmailOtp({ email, otp: otp.trim() });
      setAuthToken(data.token);
      rememberPublicCode(data.user);
      // The Terms checkbox on the signup form was the acceptance.
      if (sessionStorage.getItem(TERMS_KEY)) {
        await acceptTerms().catch(() => undefined);
      }
      sessionStorage.removeItem(EMAIL_KEY);
      sessionStorage.removeItem(DEBUG_OTP_KEY);
      sessionStorage.removeItem(TERMS_KEY);
      // Only a verified email reaches onboarding.
      markOnboardingPending(data.user.id, "creator");
      sessionStorage.setItem("upclift_signup_role", "creator");
      router.push("/onboarding");
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Verification failed.");
    } finally {
      setLoading(false);
    }
  }

  async function resend() {
    setError(null);
    setInfo(null);
    try {
      const data = await resendEmailOtp({ email });
      setInfo(
        data.debug_otp ? `${data.message} Dev OTP: ${data.debug_otp}` : data.message,
      );
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Could not resend code.");
    }
  }

  return (
    <form className="space-y-4" onSubmit={onSubmit}>
      {error ? <p className={authAlertError}>{error}</p> : null}
      {info ? <p className={authAlertSuccess}>{info}</p> : null}

      <label className={authLabel}>
        Email<span className="text-violet-600">*</span>
        <input
          required
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className={authField}
        />
      </label>

      <label className={authLabel}>
        6-digit verification code<span className="text-violet-600">*</span>
        <input
          required
          inputMode="numeric"
          pattern="[0-9]{6}"
          maxLength={6}
          value={otp}
          onChange={(e) => setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))}
          placeholder="••••••"
          className={`${authField} text-center text-lg tracking-[0.5em]`}
        />
      </label>

      <button
        type="submit"
        disabled={loading || otp.length !== 6}
        className={authPrimaryButton}
      >
        {loading ? "Verifying…" : "Verify email"}
      </button>

      <button
        type="button"
        onClick={() => void resend()}
        className={`${authLink} w-full text-center text-sm`}
      >
        Resend code
      </button>

      <p className="text-center text-sm text-slate-500">
        Wrong email?{" "}
        <Link href="/creator/register" className={authLink}>
          Register again
        </Link>
      </p>
    </form>
  );
}

export default function CreatorVerifyPage() {
  return (
    <AuthShell
      title="Verify your email"
      subtitle="Enter the one-time code we emailed you to continue to your profile setup."
      topPrompt="Wrong email?"
      topLinkLabel="Register again"
      topLinkHref="/creator/register"
      panelHeading="One quick step to go."
      panelBody="Confirm your email and we'll take you straight to your profile setup."
    >
      <Suspense fallback={<FormSkeleton />}>
        <VerifyForm />
      </Suspense>
    </AuthShell>
  );
}
