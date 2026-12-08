"use client";

import Link from "next/link";
import { useEffect } from "react";
import { clearAuthToken } from "@/lib/auth/session";
import { Clock3, ShieldCheck } from "lucide-react";

export default function CreatorPendingApprovalPage() {
  useEffect(() => {
    // Session ends here until an admin approves the account.
    clearAuthToken();
  }, []);

  return (
    <main className="flex min-h-svh items-center justify-center bg-[#f6f8fc] px-4 py-12">
      <div className="w-full max-w-lg rounded-3xl border border-slate-200 bg-white p-8 shadow-[0_24px_60px_-40px_rgba(15,23,42,0.45)]">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-50 text-amber-600">
          <Clock3 size={28} strokeWidth={1.8} />
        </div>
        <h1 className="mt-5 text-center font-display text-2xl font-bold tracking-tight text-slate-900">
          Wait for account approval
        </h1>
        <p className="mt-3 text-center text-sm leading-6 text-slate-600">
          Thanks for registering. Your creator account is under review. After an
          admin approves it, you can sign in and start sharing campaigns,
          tracking clicks, and earning.
        </p>

        <ul className="mt-6 space-y-3 rounded-2xl border border-slate-100 bg-slate-50 px-4 py-4 text-sm text-slate-700">
          <li className="flex gap-3">
            <ShieldCheck className="mt-0.5 shrink-0 text-violet-600" size={18} />
            <span>We check your profile links before enabling full access.</span>
          </li>
          <li className="flex gap-3">
            <Clock3 className="mt-0.5 shrink-0 text-amber-600" size={18} />
            <span>This usually takes a short time. You will use the same email and password after approval.</span>
          </li>
        </ul>

        <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:justify-center">
          <Link
            href="/creator/login"
            className="inline-flex items-center justify-center rounded-full bg-violet-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-violet-500"
          >
            Back to creator login
          </Link>
          <Link
            href="/"
            className="inline-flex items-center justify-center rounded-full border border-slate-200 bg-white px-5 py-2.5 text-sm font-semibold text-slate-700 hover:border-slate-300"
          >
            Go to homepage
          </Link>
        </div>
      </div>
    </main>
  );
}
