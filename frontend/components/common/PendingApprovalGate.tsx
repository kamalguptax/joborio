"use client";

import { Clock3, Mail, ShieldAlert, ShieldCheck } from "lucide-react";

type Props = {
  kind: "creator" | "publisher";
  rejected?: boolean;
};

/**
 * Shown instead of the real dashboard while an admin has not verified the account.
 * The page behind the message is only a blurred placeholder: no real data is rendered
 * (and the API answers 403 for these accounts anyway).
 */
export default function PendingApprovalGate({ kind, rejected = false }: Props) {
  const who = kind === "publisher" ? "publisher" : "creator";

  return (
    <div className="relative min-h-[70vh] overflow-hidden rounded-2xl">
      {/* Blurred placeholder dashboard */}
      <div
        aria-hidden="true"
        className="pointer-events-none select-none space-y-5 p-1 blur-md"
      >
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="rounded-2xl bg-slate-200/80 p-5">
              <div className="h-3 w-20 rounded bg-slate-300" />
              <div className="mt-4 h-8 w-24 rounded bg-slate-300" />
            </div>
          ))}
        </div>
        <div className="grid gap-4 lg:grid-cols-3">
          <div className="h-64 rounded-2xl bg-slate-200/80 lg:col-span-2" />
          <div className="h-64 rounded-2xl bg-slate-200/80" />
        </div>
        <div className="h-48 rounded-2xl bg-slate-200/80" />
      </div>

      {/* Message */}
      <div className="absolute inset-0 flex items-center justify-center bg-white/40 px-4">
        <div
          role="status"
          className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-7 text-center shadow-[0_24px_60px_-30px_rgba(15,23,42,0.5)]"
        >
          <div
            className={`mx-auto flex h-14 w-14 items-center justify-center rounded-2xl ${
              rejected ? "bg-red-50 text-red-600" : "bg-amber-50 text-amber-600"
            }`}
          >
            {rejected ? (
              <ShieldAlert size={28} strokeWidth={1.8} />
            ) : (
              <Clock3 size={28} strokeWidth={1.8} />
            )}
          </div>

          <h2 className="mt-4 text-xl font-bold tracking-tight text-slate-900">
            {rejected ? "Account not approved" : "Your account is under verification"}
          </h2>

          {rejected ? (
            <p className="mt-2 text-sm leading-6 text-slate-600">
              Your {who} account was not approved. Please contact support if you
              think this is a mistake.
            </p>
          ) : (
            <>
              <p className="mt-2 text-sm leading-6 text-slate-600">
                Thanks for completing your profile. Our team is verifying your{" "}
                {who} account. This usually takes <b>24 to 48 hours</b>.
              </p>
              <ul className="mt-5 space-y-3 rounded-2xl border border-slate-100 bg-slate-50 px-4 py-4 text-left text-sm text-slate-700">
                <li className="flex gap-3">
                  <ShieldCheck className="mt-0.5 shrink-0 text-violet-600" size={18} />
                  <span>
                    Until then your dashboard stays locked and no activity or
                    payouts are possible.
                  </span>
                </li>
                <li className="flex gap-3">
                  <Mail className="mt-0.5 shrink-0 text-violet-600" size={18} />
                  <span>
                    You will get an <b>email</b> as soon as your account is
                    verified.
                  </span>
                </li>
              </ul>
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="mt-6 inline-flex items-center justify-center rounded-full bg-violet-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-violet-500"
              >
                Check status
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
