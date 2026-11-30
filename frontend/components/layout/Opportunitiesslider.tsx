"use client";

import Link from "next/link";
import ViewJobLink from "@/components/jobs/ViewJobLink";
import { useEffect, useRef, useState } from "react";
import Slider from "react-slick";
import "slick-carousel/slick/slick.css";
import {
  CATEGORY_BADGE,
  fetchHomeOpportunities,
  mixOpportunitiesByCategory,
  type HomeOpportunityCard,
} from "@/lib/home/opportunityCards";
import SectionHeading from "@/components/layout/SectionHeading";
import { JobCardsSkeleton } from "@/components/ui/Skeleton";

type Opportunity = HomeOpportunityCard;

/**
 * Company name, logo initial and job title are blurred on the home page. A same-length placeholder is
 * rendered instead of the real text, so the real values never sit in the DOM (inspect / copy).
 */
function maskText(text: string): string {
  return text.replace(/[^\s]/g, (_ch, i) => (i === 0 ? "X" : "x"));
}

const BLUR = "pointer-events-none select-none blur-[5px]";

/* ------------------------------ icons ------------------------------ */

function VerifiedIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-[18px] w-[18px] shrink-0" aria-label="Verified">
      <circle cx="12" cy="12" r="11" fill="#1D8CF8" />
      <path
        d="M7 12.5l3.2 3.2L17 9"
        stroke="#fff"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      />
    </svg>
  );
}

function PinIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      className="h-4 w-4 shrink-0"
      fill="currentColor"
      aria-hidden="true"
    >
      <path d="M12 2a7 7 0 0 0-7 7c0 5 7 13 7 13s7-8 7-13a7 7 0 0 0-7-7zm0 9.5A2.5 2.5 0 1 1 12 6.5a2.5 2.5 0 0 1 0 5z" />
    </svg>
  );
}

function BriefcaseIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      className="h-4 w-4 shrink-0"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <rect x="3" y="7" width="18" height="13" rx="3" />
      <path d="M9 7V5.5A1.5 1.5 0 0 1 10.5 4h3A1.5 1.5 0 0 1 15 5.5V7M3 13h18" />
    </svg>
  );
}

function ClockIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      className="h-3.5 w-3.5 shrink-0"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3 2" />
    </svg>
  );
}

function ArrowIcon({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M5 12h14M13 6l6 6-6 6" />
    </svg>
  );
}

function ChevronIcon({ dir }: { dir: "left" | "right" }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className="h-5 w-5"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.4"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={dir === "left" ? "M15 5l-7 7 7 7" : "M9 5l7 7-7 7"} />
    </svg>
  );
}

function BookmarkIcon({ filled }: { filled: boolean }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className="h-5 w-5"
      fill={filled ? "currentColor" : "none"}
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M6 3h12v18l-6-4.5L6 21V3z" />
    </svg>
  );
}

/* ------------------------------- card ------------------------------ */

function OpportunityCard({ o }: { o: Opportunity }) {
  const [saved, setSaved] = useState(false);
  const badge = CATEGORY_BADGE[o.category] ?? CATEGORY_BADGE.hiring;
  const match = Math.min(100, Math.max(0, Number(o.match) || 0));

  return (
    <article className="opportunity-card group relative flex h-full flex-col overflow-hidden rounded-3xl border border-indigo-100 bg-white shadow-[0_10px_30px_-18px_rgba(10,61,145,0.25)] transition-[box-shadow,border-color] duration-300 hover:border-indigo-200 hover:shadow-[0_22px_50px_-20px_rgba(79,70,229,0.4)]">
      {/* accent line */}
      <div
        aria-hidden="true"
        className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-[#0A5FCF] via-[#6366F1] to-[#A855F7] opacity-0 transition-opacity duration-300 group-hover:opacity-100"
      />

      {/* header band */}
      <div className="relative border-b border-indigo-50 bg-gradient-to-br from-indigo-50/70 via-white to-sky-50/60 p-5 sm:p-6">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-10 -top-10 h-28 w-28 rounded-full bg-violet-200/40 blur-2xl"
        />

        <div className="relative flex items-center gap-3">
          <span
            className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-white bg-white text-xl font-bold shadow-[0_6px_18px_-8px_rgba(10,61,145,0.35)] ring-1 ring-slate-100 ${o.logoColor}`}
          >
            <span aria-hidden="true" className={BLUR}>
              {maskText(o.initial || "X")}
            </span>
          </span>

          <div className="min-w-0 flex-1">
            <div className="flex min-w-0 items-center gap-1.5">
              <span aria-hidden="true" className={`truncate text-sm font-semibold text-slate-900 ${BLUR}`}>
                {maskText(o.company)}
              </span>
              <span className="sr-only">Verified company</span>
              <VerifiedIcon />
            </div>
            <span
              className={`mt-1.5 inline-block whitespace-nowrap rounded-full px-2.5 py-1 text-[11px] font-semibold ${badge.className}`}
            >
              {badge.label}
            </span>
          </div>

          <button
            type="button"
            onClick={() => setSaved((v) => !v)}
            aria-pressed={saved}
            aria-label={saved ? "Remove from saved" : "Save opportunity"}
            className={`tap-target flex h-11 w-11 shrink-0 items-center justify-center self-start rounded-full border transition ${
              saved
                ? "border-violet-200 bg-violet-50 text-violet-600"
                : "border-slate-200 bg-white text-[#1E3A8A] hover:border-indigo-200 hover:bg-indigo-50"
            }`}
          >
            <BookmarkIcon filled={saved} />
          </button>
        </div>
      </div>

      {/* body */}
      <div className="flex flex-1 flex-col p-5 sm:p-6">
        <h3 className="text-card-heading line-clamp-2 min-h-[2.5rem] font-bold leading-snug text-[#0A1F5C]">
          <span aria-hidden="true" className={BLUR}>
            {maskText(o.title)}
          </span>
          <span className="sr-only">Opportunity</span>
        </h3>

        <p className="mt-3 inline-flex w-fit items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-100">
          <ClockIcon />
          {o.endsIn}
        </p>

        <ul className="mt-4 grid gap-2 text-sm text-slate-600">
          <li className="flex min-w-0 items-center gap-2.5">
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-indigo-50 text-[#2F4F9D]">
              <PinIcon />
            </span>
            <span className="truncate">{o.location}</span>
          </li>
          <li className="flex min-w-0 items-center gap-2.5">
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-indigo-50 text-[#2F4F9D]">
              <BriefcaseIcon />
            </span>
            <span className="truncate">{o.type}</span>
          </li>
        </ul>

        <div className="mt-4 flex min-h-[2rem] flex-wrap gap-2">
          {o.tags.map((t) => (
            <span
              key={t}
              className="rounded-full border border-indigo-100 bg-indigo-50/70 px-3 py-1.5 text-xs font-medium text-indigo-700 transition-colors hover:bg-indigo-100"
            >
              {t}
            </span>
          ))}
        </div>

        {/* footer — no earnings/amount */}
        <div className="mt-auto pt-5">
          <div className="flex items-center gap-4 border-t border-dashed border-slate-200 pt-4">
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-slate-500">Match</span>
                <span className="font-bold text-emerald-700">{match}%</span>
              </div>
              <div
                role="progressbar"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={match}
                aria-label="Match score"
                className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-emerald-100"
              >
                <div
                  className="h-full rounded-full bg-gradient-to-r from-emerald-400 to-emerald-500"
                  style={{ width: `${match}%` }}
                />
              </div>
            </div>

            <ViewJobLink
              href={o.href}
              ariaLabel="View opportunity"
              className="group/btn inline-flex h-11 shrink-0 items-center gap-2 rounded-full bg-gradient-to-r from-[#0A5FCF] to-[#4F46E5] pl-5 pr-4 text-sm font-semibold text-white shadow-lg shadow-indigo-500/25 transition hover:brightness-110 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-500"
            >
              View
              <ArrowIcon className="h-4 w-4 transition-transform duration-200 group-hover/btn:translate-x-0.5" />
            </ViewJobLink>
          </div>
        </div>
      </div>
    </article>
  );
}

/* ----------------------------- slider ------------------------------ */

/** Number of cards in the slider. */
const SLIDER_CARDS = 6;

const PER_VIEW = { xl: 4, lg: 3, sm: 2, xs: 1 } as const;

function sliderSettings(count: number) {
  return {
    arrows: false,
    dots: true,
    speed: 600,
    slidesToShow: PER_VIEW.xl,
    slidesToScroll: 1,
    infinite: count > PER_VIEW.xl,
    swipeToSlide: true,
    autoplay: true,
    autoplaySpeed: 4000,
    pauseOnHover: true,
    pauseOnFocus: true,
    responsive: [
      {
        breakpoint: 1280,
        settings: { slidesToShow: PER_VIEW.lg, infinite: count > PER_VIEW.lg },
      },
      {
        breakpoint: 1024,
        settings: { slidesToShow: PER_VIEW.sm, infinite: count > PER_VIEW.sm },
      },
      {
        breakpoint: 640,
        settings: { slidesToShow: PER_VIEW.xs, infinite: count > PER_VIEW.xs },
      },
    ],
  };
}

/* ----------------------------- section ----------------------------- */

export default function OpportunitiesSlider() {
  const [opportunities, setOpportunities] = useState<Opportunity[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const sliderRef = useRef<Slider>(null);

  useEffect(() => {
    // Fetch a bigger pool, then show 6 cards mixed across categories.
    fetchHomeOpportunities(24)
      .then((rows) => {
        setOpportunities(mixOpportunitiesByCategory(rows, SLIDER_CARDS));
        setError(null);
      })
      .catch(() => {
        setOpportunities([]);
        setError("Live jobs could not be loaded. Refresh the page and try again.");
      })
      .finally(() => setLoading(false));
  }, []);

  return (
    <section
      aria-label="Opportunities worth sharing"
      className="section-pad relative overflow-x-clip bg-gradient-to-b from-[#F7F8FC] via-[#F4F6FF] to-[#F7F8FC]"
    >
      {/* soft background accents */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -left-24 top-10 h-72 w-72 rounded-full bg-violet-200/30 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-24 bottom-10 h-72 w-72 rounded-full bg-sky-200/30 blur-3xl"
      />

      <div className="relative mx-auto w-full max-w-[1600px] px-4 sm:px-8">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
          <SectionHeading
            className="min-w-0"
            eyebrow="Fresh this week"
            title="Opportunities worth sharing"
            description="Curated, verified and ready for your audience."
          />

          <div className="flex shrink-0 items-center gap-4">
            <Link
              href="/opportunities"
              className="group/all inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-indigo-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-indigo-600"
            >
              <span className="group-hover/all:underline">View all opportunities</span>
              <ArrowIcon className="h-4 w-4 transition-transform duration-200 group-hover/all:translate-x-0.5" />
            </Link>

            {opportunities.length > 1 && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => sliderRef.current?.slickPrev()}
                  aria-label="Previous opportunities"
                  className="flex h-11 w-11 items-center justify-center rounded-full border border-indigo-100 bg-white text-[#1E3A8A] shadow-[0_6px_20px_rgba(10,61,145,0.12)] transition hover:bg-indigo-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-500"
                >
                  <ChevronIcon dir="left" />
                </button>
                <button
                  type="button"
                  onClick={() => sliderRef.current?.slickNext()}
                  aria-label="Next opportunities"
                  className="flex h-11 w-11 items-center justify-center rounded-full bg-gradient-to-r from-[#0A5FCF] to-[#4F46E5] text-white shadow-lg shadow-indigo-500/25 transition hover:brightness-110 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-500"
                >
                  <ChevronIcon dir="right" />
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Slider: 1 → 2 → 3 → 4 cards per view */}
        <div className="mt-8">
          {loading ? (
            <div><JobCardsSkeleton count={4} className="sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4" /></div>
          ) : error ? (
            <p className="w-full rounded-2xl border border-amber-200 bg-amber-50 px-4 py-4 text-sm text-amber-900 sm:px-6">
              {error}
            </p>
          ) : opportunities.length === 0 ? (
            <p className="w-full rounded-2xl border border-dashed border-indigo-200 bg-white px-4 py-12 text-center text-sm text-slate-500 sm:text-base">
              No opportunities yet. Check back soon or{" "}
              <Link href="/opportunities" className="font-semibold text-indigo-700 underline">
                browse all
              </Link>
              .
            </p>
          ) : (
            <Slider ref={sliderRef} {...sliderSettings(opportunities.length)} className="opp-slider">
              {opportunities.map((o) => (
                <div key={o.id} className="h-full">
                  <OpportunityCard o={o} />
                </div>
              ))}
            </Slider>
          )}
        </div>
      </div>
    </section>
  );
}