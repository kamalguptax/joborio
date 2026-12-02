"use client";

import { useState } from "react";
import { ArrowRight, Check } from "lucide-react";
import { submitNewsletter } from "@/lib/api/public";

export default function SubscribeBand() {
  const [email, setEmail] = useState("");
  const [honeypot, setHoneypot] = useState("");
  const [status, setStatus] = useState<"idle" | "loading" | "done" | "error">("idle");
  const [errorMsg, setErrorMsg] = useState("Please enter a valid email address.");

  const onSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const v = email.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) {
      setErrorMsg("Please enter a valid email address.");
      setStatus("error");
      return;
    }
    setStatus("loading");
    try {
      await submitNewsletter({
        email: v,
        source: "blog",
        page_url: typeof window !== "undefined" ? window.location.href : undefined,
        website: honeypot,
      });
      setStatus("done");
      setEmail("");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not subscribe. Try again.");
      setStatus("error");
    }
  };

  return (
    <section className="mx-auto w-full max-w-[1600px] px-4 pb-16 sm:px-8 md:pb-24 lg:px-10">
      <div
        className="relative isolate overflow-hidden rounded-[28px] px-6 py-12 text-white sm:rounded-[44px] sm:px-12 sm:py-14 lg:px-16"
        style={{
          backgroundImage: "linear-gradient(135deg, #0A2150 0%, #0B3D91 42%, #0a4aa8 100%)",
          backgroundColor: "#0B3D91",
        }}
      >
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10">
          <div className="absolute -left-20 -top-24 h-72 w-72 rounded-full bg-[#2563EB]/30 blur-[100px]" />
          <div className="absolute -bottom-28 right-0 h-80 w-80 rounded-full bg-fuchsia-500/25 blur-[110px]" />
        </div>

        <div className="grid items-center gap-8 lg:grid-cols-[1.1fr_0.9fr] lg:gap-14">
          <div>
            <h2 className="max-w-xl text-balance text-3xl font-semibold leading-[1.1] tracking-tight sm:text-4xl">
              New guides, in your inbox
            </h2>
            <p className="mt-4 max-w-xl text-pretty text-base leading-7 text-indigo-100/90 sm:text-lg">
              One short email when we publish something worth your time. No spam, unsubscribe
              whenever you like.
            </p>
          </div>

          <form onSubmit={onSubmit} noValidate>
            <label htmlFor="blog-subscribe" className="sr-only">
              Email address
            </label>
            <div className="absolute -left-[9999px] h-0 w-0 overflow-hidden" aria-hidden="true">
              <input
                tabIndex={-1}
                autoComplete="off"
                value={honeypot}
                onChange={(e) => setHoneypot(e.target.value)}
              />
            </div>
            <div className="flex items-center gap-2 rounded-full bg-white p-1.5 shadow-[0_18px_40px_-18px_rgba(255,255,255,0.35)] focus-within:ring-4 focus-within:ring-violet-300/50">
              <input
                id="blog-subscribe"
                type="email"
                inputMode="email"
                autoComplete="email"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (status !== "idle") setStatus("idle");
                }}
                placeholder="you@example.com"
                aria-invalid={status === "error"}
                aria-describedby="blog-subscribe-msg"
                className="min-w-0 flex-1 bg-transparent px-4 py-2.5 text-[15px] text-slate-900 placeholder:text-slate-400 focus:outline-none"
              />
              <button
                type="submit"
                disabled={status === "loading" || status === "done"}
                className="btn-tap inline-flex h-11 shrink-0 items-center gap-2 rounded-full bg-gradient-to-r from-[#0A5FCF] to-[#2563EB] px-6 text-sm font-semibold text-white transition hover:brightness-110 disabled:opacity-70"
              >
                {status === "done" ? (
                  <>
                    <Check size={16} aria-hidden="true" /> Subscribed
                  </>
                ) : (
                  <>
                    {status === "loading" ? "Sending" : "Subscribe"}
                    <ArrowRight size={16} aria-hidden="true" />
                  </>
                )}
              </button>
            </div>
            <p
              id="blog-subscribe-msg"
              role="status"
              className={`mt-3 min-h-5 pl-4 text-sm ${
                status === "error" ? "text-rose-200" : "text-indigo-100/80"
              }`}
            >
              {status === "error"
                ? errorMsg
                : status === "done"
                  ? "Thanks, you are on the list."
                  : ""}
            </p>
          </form>
        </div>
      </div>
    </section>
  );
}
