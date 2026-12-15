"use client";

import { WifiOff } from "lucide-react";
import Logo from "@/components/layout/Logo";
import { authPrimaryButton } from "@/components/auth/authStyles";

/**
 * Full-screen message for "we could not check your session right now"
 * (API down / slow). Shown instead of redirecting a signed-in user to the login page.
 */
export default function AuthUnreachable() {
  return (
    <main className="flex min-h-svh flex-col bg-[#f8f9fb] px-4">
      <header className="py-5">
        <Logo tone="dark" compact />
      </header>
      <div className="flex flex-1 items-center justify-center pb-16">
        <div
          role="alert"
          className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-7 text-center shadow-[0_24px_60px_-30px_rgba(15,23,42,0.35)]"
        >
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100 text-slate-500">
            <WifiOff size={26} strokeWidth={1.8} />
          </div>
          <h1 className="mt-4 text-xl font-bold tracking-tight text-slate-900">
            Can&apos;t reach Upclift right now
          </h1>
          <p className="mt-2 text-sm leading-6 text-slate-600">
            Your session is safe. Check your connection and try again.
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className={`${authPrimaryButton} mt-6 w-full`}
          >
            Try again
          </button>
        </div>
      </div>
    </main>
  );
}
