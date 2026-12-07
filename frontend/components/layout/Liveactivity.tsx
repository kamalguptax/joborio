"use client";

import Link from "next/link";
import { useEffect, useState, type CSSProperties } from "react";
import { fetchHomeHighlights, formatUsd, type HomeRecentEarning } from "@/lib/api/homeHighlights";

/* Creator ke naam blur rakhne hain (privacy)? false karoge to poora naam dikhega. */
const BLUR_CREATOR_NAMES = true;

/* Ticker me kam se kam itne items ek group me rakhte hain, taaki badi screen par bhi bhara rahe */
const MIN_ITEMS_PER_GROUP = 8;

type Activity = HomeRecentEarning & { tone: "violet" | "sky" };

const marqueeCss = `
@keyframes la-marquee {
  from { transform: translateX(0); }
  to   { transform: translateX(-50%); }
}
.la-marquee-track {
  display: flex;
  width: max-content;
  will-change: transform;
  animation: la-marquee var(--la-duration, 50s) linear infinite;
}
.la-marquee:hover .la-marquee-track {
  animation-play-state: paused;
}
@media (prefers-reduced-motion: reduce) {
  .la-marquee-track { animation: none; }
}
`;

function Avatar({ a }: { a: Activity }) {
  const [failed, setFailed] = useState(false);

  if (a.photoUrl && !failed) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={a.photoUrl}
        alt=""
        width={40}
        height={40}
        loading="lazy"
        onError={() => setFailed(true)}
        className="h-10 w-10 shrink-0 rounded-full object-cover"
      />
    );
  }

  const tone = a.tone === "sky" ? "bg-sky-100 text-sky-500" : "bg-violet-100 text-violet-600";
  return (
    <span
      aria-hidden="true"
      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-sm font-semibold uppercase ${tone}`}
    >
      {a.name.trim()[0] || "?"}
    </span>
  );
}

function Item({ a }: { a: Activity }) {
  return (
    <div className="flex shrink-0 items-center gap-3">
      <Avatar a={a} />
      <div className="leading-tight">
        <p
          className={`whitespace-nowrap text-[15px] font-semibold text-slate-900 ${
            BLUR_CREATOR_NAMES ? "select-none blur-[5px]" : ""
          }`}
        >
          {a.name}
        </p>
        <p className="mt-1 whitespace-nowrap text-[13px] text-slate-500">
          Earned{" "}
          <span className="font-semibold tabular-nums text-emerald-600">{formatUsd(a.earnedUsd)}</span>
        </p>
      </div>
    </div>
  );
}

// Ek full set: list ko repeat karte hain jab tak MIN_ITEMS_PER_GROUP na ho jaye
function Group({ items, hidden = false }: { items: Activity[]; hidden?: boolean }) {
  return (
    <div className="flex shrink-0 items-center gap-8 pr-8" aria-hidden={hidden || undefined}>
      {items.map((a, idx) => (
        <div key={`${a.handle}-${idx}`} className="flex shrink-0 items-center gap-8">
          <Item a={a} />
          <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-indigo-200" aria-hidden="true" />
        </div>
      ))}
    </div>
  );
}

function MarqueeSkeleton() {
  return (
    <div className="flex items-center gap-8 overflow-hidden" aria-hidden="true">
      {[0, 1, 2, 3, 4].map((i) => (
        <div key={i} className="flex shrink-0 animate-pulse items-center gap-3 motion-reduce:animate-none">
          <span className="h-10 w-10 rounded-full bg-slate-200" />
          <div className="space-y-2">
            <span className="block h-3 w-20 rounded bg-slate-200" />
            <span className="block h-3 w-24 rounded bg-slate-100" />
          </div>
        </div>
      ))}
    </div>
  );
}

export default function LiveActivity() {
  /* undefined = loading, [] = abhi kisi creator ki earning nahi (section hide) */
  const [items, setItems] = useState<Activity[] | undefined>(undefined);

  useEffect(() => {
    let alive = true;
    fetchHomeHighlights().then((h) => {
      if (!alive) return;
      setItems(h.recentEarnings.map((r, i) => ({ ...r, tone: i % 2 === 0 ? "violet" : "sky" })));
    });
    return () => {
      alive = false;
    };
  }, []);

  if (items && items.length === 0) return null;

  const group: Activity[] = [];
  if (items) {
    const reps = Math.max(1, Math.ceil(MIN_ITEMS_PER_GROUP / items.length));
    for (let r = 0; r < reps; r++) group.push(...items);
  }
  const duration = `${Math.max(30, group.length * 6)}s`;

  return (
    <section aria-label="Live activity" className="mx-auto mt-4 w-full max-w-[1600px] px-4 sm:mt-5 sm:px-8 lg:px-10">
      <style dangerouslySetInnerHTML={{ __html: marqueeCss }} />

      <div className="flex flex-col gap-4 overflow-hidden rounded-3xl border border-indigo-100 bg-white p-4 shadow-[0_8px_30px_rgba(1,48,111,0.08)] md:flex-row md:items-center md:gap-6 md:px-6 lg:gap-8 lg:rounded-full lg:py-4 lg:pl-6 lg:pr-5">
        {/* Label */}
        <div className="flex shrink-0 items-center gap-3">
          <span className="relative flex h-10 w-10 items-center justify-center rounded-full bg-emerald-50">
            <span className="absolute h-3 w-3 animate-ping rounded-full bg-emerald-400/60 motion-reduce:animate-none" />
            <span className="relative h-2.5 w-2.5 rounded-full bg-emerald-500" />
          </span>
          <span className="text-card-heading text-slate-900 text-[16px] font-[900]">Recent Earnings</span>
        </div>

        {/* Marquee */}
        <div
          className="la-marquee min-w-0 overflow-hidden md:flex-1"
          style={{
            WebkitMaskImage:
              "linear-gradient(to right, transparent, black 6%, black 94%, transparent)",
            maskImage:
              "linear-gradient(to right, transparent, black 6%, black 94%, transparent)",
          }}
        >
          {items === undefined ? (
            <MarqueeSkeleton />
          ) : (
            <div className="la-marquee-track" style={{ "--la-duration": duration } as CSSProperties}>
              <Group items={group} />
              <Group items={group} hidden />
            </div>
          )}
        </div>

        {/* CTA */}
        <Link
          href="/creator/register"
          className="btn-tap group inline-flex h-12 min-h-11 w-full shrink-0 items-center justify-center gap-2 rounded-full bg-violet-100 px-6 text-sm font-semibold text-violet-600 transition hover:bg-violet-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-500 md:ml-auto md:w-auto"
        >
          Explore opportunities
          <svg
            className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-1"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M5 12h14M13 6l6 6-6 6" />
          </svg>
        </Link>
      </div>
    </section>
  );
}