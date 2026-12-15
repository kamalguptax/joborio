"use client";

import { useState } from "react";
import { Check, Clock3, Hourglass, Lock, LogOut, Mail, ShieldAlert } from "lucide-react";
import Logo from "@/components/layout/Logo";
import { logoutApi } from "@/lib/api/auth";
import { clearAuthToken } from "@/lib/auth/session";
import { clearCachedUser } from "@/lib/auth/userCache";
import { CONTACT_EMAIL } from "@/lib/site";

type Props = {
  kind: "creator" | "publisher";
  rejected?: boolean;
  name?: string;
  email?: string;
};

/**
 * Full-screen "under verification" page, shown INSTEAD of the dashboard while an admin
 * has not verified the account. It is rendered outside the dashboard shell on purpose:
 * no sidebar, no header, no dashboard data (the API answers 403 for these accounts anyway).
 */
export default function PendingApprovalGate({ kind, rejected = false, name, email }: Props) {
  const firstName = name?.trim().split(/\s+/)[0];
  const who = kind === "publisher" ? "publisher" : "creator";
  const [signingOut, setSigningOut] = useState(false);

  async function signOut() {
    if (signingOut) return;
    setSigningOut(true);
    try {
      await logoutApi();
    } catch {
      /* the local session is dropped below either way */
    }
    clearAuthToken();
    clearCachedUser();
    window.location.href = kind === "publisher" ? "/publisher/login" : "/creator/login";
  }

  const publisher = kind === "publisher";
  const headerButton =
    "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[13px] font-semibold text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 disabled:opacity-60";
  const marker = "flex h-8 w-8 shrink-0 items-center justify-center rounded-full";

  return (
    <main className="flex min-h-svh flex-col bg-[#f8f9fb] px-4">
      <header className="flex items-center justify-between py-5 sm:px-4">
        <Logo tone="dark" compact />
        <div className="flex items-center gap-1">
          {!rejected ? (
            <button type="button" onClick={() => window.location.reload()} className={headerButton}>
              Check status
            </button>
          ) : null}
          <button type="button" onClick={signOut} disabled={signingOut} className={headerButton}>
            <LogOut size={15} aria-hidden="true" />
            {signingOut ? "Signing out…" : "Sign out"}
          </button>
        </div>
      </header>

      <div className="flex flex-1 items-center justify-center pb-16">
        <div
          role="status"
          className="w-full max-w-5xl overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"
        >
          <div
            className={`grid items-center gap-10 p-6 sm:p-12 ${rejected ? "" : "lg:grid-cols-2 lg:gap-16"}`}
          >
            <div>
              <div
                className={`flex h-[72px] w-[68px] items-center justify-center [clip-path:polygon(50%_0,100%_25%,100%_75%,50%_100%,0_75%,0_25%)] ${
                  rejected ? "bg-red-100 text-red-600" : "bg-amber-100 text-amber-500"
                }`}
              >
                {rejected ? <ShieldAlert size={28} /> : <Hourglass size={28} />}
              </div>
              <p
                className={`mt-6 inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-sm font-semibold ${
                  rejected ? "border-red-200 bg-red-50 text-red-600" : "border-orange-200 bg-orange-50 text-orange-600"
                }`}
              >
                <span aria-hidden="true" className="h-2 w-2 rounded-full bg-current" />
                {rejected ? "Not approved" : "Under review"}
              </p>
              <h1 className="mt-3 text-2xl font-bold leading-snug tracking-tight text-slate-900 sm:text-[28px]">
                {rejected
                  ? "Account not approved"
                  : `Thanks${firstName ? `, ${firstName}` : ""}! Your application is in`}
              </h1>
              <p className="mt-3 text-base leading-7 text-slate-500">
                {rejected
                  ? `Your ${who} account was not approved. Please contact support if you think this is a mistake.`
                  : `We’re reviewing your ${who} account. Once approved, you’ll get full access to campaigns, tracking and payouts.`}
              </p>
              {!rejected ? (
                <p className="mt-5 flex gap-3 text-sm leading-6 text-slate-500">
                  <Clock3 size={18} className="mt-0.5 shrink-0" aria-hidden="true" />
                  <span>
                    Reviews usually take <b className="text-slate-800">1–2 business days</b>. We’ll email{" "}
                    <b className="break-all text-slate-800">{email || "you"}</b> as soon as your account is approved.
                  </span>
                </p>
              ) : null}
            </div>

            {!rejected ? (
              <ol className="rounded-2xl border border-slate-200 bg-slate-50/60 p-6 sm:p-7">
                <li className="relative flex gap-4 pb-6">
                  <span aria-hidden="true" className="absolute bottom-0 left-4 top-8 w-px bg-emerald-300" />
                  <span className={`${marker} bg-emerald-500 text-white`}>
                    <Check size={17} strokeWidth={3} />
                  </span>
                  <div>
                    <p className="font-semibold text-slate-900">Application submitted</p>
                    <p className="mt-0.5 text-sm leading-5 text-slate-500">
                      We’ve received your {publisher ? "details and promotion channels" : "profile and social links"}.
                    </p>
                  </div>
                </li>
                <li className="relative flex gap-4 pb-6" aria-current="step">
                  <span aria-hidden="true" className="absolute bottom-0 left-4 top-8 w-px bg-slate-200" />
                  <span className={`${marker} border-2 border-orange-400 bg-white`}>
                    <span className="h-2.5 w-2.5 rounded-full bg-orange-400" />
                  </span>
                  <div>
                    <p className="font-semibold text-slate-900">Under review</p>
                    <p className="mt-0.5 text-sm leading-5 text-slate-500">
                      Our team is verifying your {publisher ? "traffic sources" : "social profiles"}.
                    </p>
                  </div>
                </li>
                <li className="flex gap-4">
                  <span className={`${marker} border border-slate-200 bg-white text-slate-400`}>
                    <Lock size={14} />
                  </span>
                  <div>
                    <p className="font-semibold text-slate-500">Account activated</p>
                    <p className="mt-0.5 text-sm leading-5 text-slate-500">
                      Campaigns, tracking links and payouts unlock.
                    </p>
                  </div>
                </li>
              </ol>
            ) : null}
          </div>

          <p className="flex flex-wrap items-center justify-center gap-1.5 border-t border-slate-100 bg-slate-50/70 px-4 py-5 text-sm text-slate-500">
            <Mail size={16} aria-hidden="true" />
            Questions? Write to
            <a href={`mailto:${CONTACT_EMAIL}`} className="font-semibold text-emerald-600 hover:underline">
              {CONTACT_EMAIL}
            </a>
          </p>
        </div>
      </div>
    </main>
  );
}
