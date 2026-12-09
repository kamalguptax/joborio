"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { FileText } from "lucide-react";
import { acceptTerms, fetchMe } from "@/lib/api/auth";
import { authPrimaryButton } from "@/components/auth/authStyles";
import { getAuthToken } from "@/lib/auth/session";

const storageKey = (userId: number) => `upclift_terms_accepted:${userId}`;

/**
 * Popup shown before any onboarding step: the new user must read the Terms & Conditions
 * and tick the checkbox before the onboarding form becomes usable.
 * Acceptance is saved on the account (users.terms_accepted_at) and in this browser.
 */
export default function TermsAcceptanceModal() {
  const [state, setState] = useState<"loading" | "needed" | "done">("loading");
  const [userId, setUserId] = useState<number | null>(null);
  const [agreed, setAgreed] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!getAuthToken()) {
      setState("done"); // the page itself redirects signed-out visitors
      return;
    }
    let cancelled = false;
    fetchMe()
      .then((u) => {
        if (cancelled) return;
        setUserId(u.id);
        let local = false;
        try {
          local = localStorage.getItem(storageKey(u.id)) === "1";
        } catch {
          /* storage blocked */
        }
        setState(u.terms_accepted_at || local ? "done" : "needed");
      })
      .catch(() => {
        if (!cancelled) setState("done");
      });
    return () => {
      cancelled = true;
    };
  }, []);

  if (state !== "needed") return null;

  const accept = async () => {
    if (!agreed || saving) return;
    setSaving(true);
    try {
      await acceptTerms();
    } catch {
      /* still let the user continue; the browser flag below covers this device */
    }
    try {
      if (userId != null) localStorage.setItem(storageKey(userId), "1");
    } catch {
      /* ignore */
    }
    setState("done");
  };

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/60 px-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="terms-title"
    >
      <div className="w-full max-w-md rounded-3xl bg-white p-7 shadow-2xl">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-violet-50 text-violet-600">
          <FileText size={28} strokeWidth={1.8} />
        </div>
        <h2
          id="terms-title"
          className="mt-4 text-center text-xl font-bold tracking-tight text-slate-900"
        >
          Terms &amp; Conditions
        </h2>
        <p className="mt-2 text-center text-sm leading-6 text-slate-600">
          Before we set up your account, please read our Terms &amp; Conditions
          and Privacy Policy.
        </p>

        <div className="mt-4 flex flex-wrap justify-center gap-x-5 gap-y-1 text-sm font-semibold">
          <Link
            href="/terms"
            target="_blank"
            rel="noopener noreferrer"
            className="text-violet-600 underline underline-offset-2 hover:text-violet-500"
          >
            Read Terms &amp; Conditions
          </Link>
          <Link
            href="/privacy"
            target="_blank"
            rel="noopener noreferrer"
            className="text-violet-600 underline underline-offset-2 hover:text-violet-500"
          >
            Read Privacy Policy
          </Link>
        </div>

        <label className="mt-5 flex cursor-pointer items-start gap-3 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3.5 text-sm text-slate-700">
          <input
            type="checkbox"
            checked={agreed}
            onChange={(e) => setAgreed(e.target.checked)}
            className="mt-0.5 h-4 w-4 shrink-0 accent-violet-600"
          />
          <span>
            I have read and agree to the Terms &amp; Conditions and the Privacy
            Policy.
          </span>
        </label>

        <button
          type="button"
          disabled={!agreed || saving}
          onClick={accept}
          className={`${authPrimaryButton} mt-5 w-full disabled:cursor-not-allowed disabled:opacity-50`}
        >
          {saving ? "Saving…" : "Continue"}
        </button>
        <Link
          href="/"
          className="mt-3 block text-center text-[13px] font-semibold text-slate-500 hover:text-slate-800"
        >
          Cancel
        </Link>
      </div>
    </div>
  );
}
