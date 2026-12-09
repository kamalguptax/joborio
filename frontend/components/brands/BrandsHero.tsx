import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowRight, BadgeCheck, BarChart3, Briefcase, GraduationCap, Rocket } from "lucide-react";
import SectionHeading from "@/components/layout/SectionHeading";
import { BTN_GHOST_DARK, BTN_PRIMARY } from "@/components/brands/brandUi";

/**
 * Optional photo for the right side of the hero (transparent PNG works best),
 * e.g. "/images/brand-hero.webp". Leave null to show the built-in campaign visual.
 */
const HERO_IMAGE: string | null = "/images/brand-hero.webp";

const bars = [34, 46, 40, 58, 52, 72, 88];

function Chip({
  children,
  className,
  delay = "0s",
}: {
  children: ReactNode;
  className: string;
  delay?: string;
}) {
  return (
    <div
      className={`brand-float absolute z-20 hidden items-center gap-2.5 rounded-2xl bg-white px-4 py-2.5 text-sm font-bold text-[#041b55] shadow-[0_18px_40px_-18px_rgba(2,15,51,0.7)] ring-1 ring-white/60 sm:flex ${className}`}
      style={{ animationDelay: delay }}
    >
      {children}
    </div>
  );
}

function HeroVisual() {
  return (
    <div className="relative mx-auto aspect-[1/1.02] w-full max-w-[400px] sm:aspect-square sm:max-w-[600px]" aria-hidden="true">
      <div className="absolute inset-[4%] rounded-full bg-gradient-to-br from-white/15 via-white/10 to-white/0 ring-1 ring-white/15" />
      <div className="absolute inset-[16%] rounded-full border border-white/15" />

      {HERO_IMAGE ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={HERO_IMAGE}
          alt=""
          className="absolute bottom-0 z-10 w-[100%]"
        />
      ) : (
        <div className="absolute inset-x-[4%] bottom-[8%] top-[10%] z-10 flex flex-col rounded-[2rem] bg-white p-4 shadow-[0_40px_80px_-35px_rgba(2,15,51,0.85)] ring-1 ring-white/60 sm:inset-x-[9%] sm:bottom-[10%] sm:top-[19%] sm:p-6">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400 sm:text-xs">Campaign performance</p>
              <p className="mt-0.5 truncate text-sm font-bold text-[#041b55] sm:text-base">All creators &amp; publishers</p>
            </div>
            <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-500 motion-reduce:animate-none" />
              Live
            </span>
          </div>

          <div className="mt-4 flex flex-1 items-end gap-2 sm:gap-3">
            {bars.map((h, i) => (
              <div
                key={i}
                className="flex-1 rounded-t-xl bg-gradient-to-t from-[#0849a8] to-[#2a7de1]"
                style={{ height: `${h}%`, opacity: 0.55 + i * 0.07 }}
              />
            ))}
          </div>

          <ul className="mt-4 grid grid-cols-3 gap-2 text-center text-[10px] font-semibold sm:text-xs">
            {["Clicks", "Registrations", "Applications"].map((label) => (
              <li key={label} className="truncate rounded-xl bg-violet-50 px-1.5 py-2 text-violet-700">
                {label}
              </li>
            ))}
          </ul>
          <p className="mt-2 text-center text-[10px] text-slate-400">Sample view of your campaign dashboard</p>
        </div>
      )}

  
    </div>
  );
}

/** Same dark navy hero as the home page and every other inner page. */
export default function BrandsHero() {
  return (
    <section className="relative isolate overflow-hidden pb-16 pt-32 text-white sm:pb-24 sm:pt-36 lg:pt-40 bg-[radial-gradient(60%_90%_at_88%_0%,rgba(11,95,208,0.5),transparent_62%),radial-gradient(45%_70%_at_0%_100%,rgba(79,143,220,0.2),transparent_60%),linear-gradient(135deg,#0B1D4F_0%,#14296B_48%,#2E2297_100%)]">
      <style>{`
        @keyframes brand-float { 0%, 100% { transform: translateY(0); } 50% { transform: translateY(-8px); } }
        .brand-float { animation: brand-float 5s ease-in-out infinite; }
        @media (prefers-reduced-motion: reduce) { .brand-float { animation: none; } }
      `}</style>

      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-10 opacity-60 [background-image:radial-gradient(rgba(255,255,255,0.14)_1px,transparent_1px)] [background-size:28px_28px] [mask-image:linear-gradient(to_bottom,black,transparent_88%)]"
      />

      <div className="relative mx-auto grid w-full max-w-[1600px] items-center gap-12 px-4 sm:px-8 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)] lg:px-10">
        <div className="min-w-0">
          <div className="inline-flex max-w-full items-center gap-2.5 rounded-full bg-white/[0.07] px-4 py-2 ring-1 ring-white/15 backdrop-blur">
            <span className="h-2 w-2 shrink-0 rounded-full bg-emerald-400 shadow-[0_0_0_4px_rgba(52,211,153,0.2)]" />
            <span className="text-eyebrow text-slate-200">Upclift for Brands</span>
          </div>

          <SectionHeading
            as="h1"
            variant="hero"
            tone="onDark"
            className="mt-5"
            titleClassName="max-w-4xl"
            title={
              <>
                Acquire customers, applicants and
                <span className="mt-1 block bg-gradient-to-r from-[#d2e5fd] via-[#8bb7ec] to-[#b9d4f4] bg-clip-text pb-1 text-transparent">
                  learners.
                </span>
              </>
            }
            description="Performance-based campaigns through creators and publishers. Pay only for the results you verify."
            descriptionClassName="text-slate-300"
          />

          <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:gap-4">
            <Link href="/brand/register" className={BTN_PRIMARY}>
              Create Brand Account
              <ArrowRight size={18} aria-hidden="true" className="shrink-0 transition-transform duration-200 group-hover:translate-x-1" />
            </Link>
            <Link href="#brand-how-it-works" className={BTN_GHOST_DARK}>
              How it work
              <ArrowRight size={18} aria-hidden="true" className="shrink-0 transition-transform duration-200 group-hover:translate-x-1" />
            </Link>
          </div>

          <ul className="mt-6 flex flex-wrap gap-x-6 gap-y-2 text-sm text-slate-300">
            {["Pay only for verified outcomes", "Track every creator", "Pause or scale anytime"].map((t) => (
              <li key={t} className="inline-flex items-center gap-2">
                <BadgeCheck size={16} className="shrink-0 text-emerald-300" aria-hidden="true" />
                {t}
              </li>
            ))}
          </ul>
        </div>

        <HeroVisual />
      </div>
    </section>
  );
}
