"use client";

// Creator-only "How it Works" — 7 steps.
// Images: /public/images/how-it-works/step-01.webp … step-07.webp
// If an image file is missing, the built-in illustration (StepArt) is shown instead.
// Sticky stack: heading scrolls away; each full-height card sticks and the next one slides over it.

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";

export type Theme = {
  card: string;
  ring: string;
  chip: string;
  panel: string;
  glow: string;
  num: string;
  check: string;
  dot: string;
};

export type Step = {
  step: string;
  title: string;
  description: string;
  points?: string[];
  /** Small duration chip on the illustration. Hidden when omitted. */
  time?: string;
  /** Optional call-to-action button under the points. */
  cta?: { label: string; href: string };
  image?: string;
  alt: string;
  /** Illustration shown when there is no `image` (or it fails to load). Defaults to the creator art. */
  renderArt?: () => ReactNode;
  theme: Theme;
};

export const themes: Record<string, Theme> = {
  violet: {
    card: "from-[#4f93f5] to-[#dbe9ff]",
    ring: "ring-violet-200/70",
    chip: "bg-violet-600 text-white",
    panel: "from-violet-200/80 via-violet-100/60 to-white",
    glow: "bg-violet-400/30",
    num: "text-violet-600/[0.10]",
    check: "bg-violet-600",
    dot: "bg-violet-600",
  },
  sky: {
    card: "from-[#F1F9FF] to-[#1a86fc]",
    ring: "ring-sky-200/70",
    chip: "bg-sky-600 text-white",
    panel: "from-sky-200/80 via-sky-100/60 to-white",
    glow: "bg-sky-400/30",
    num: "text-sky-600/[0.10]",
    check: "bg-sky-600",
    dot: "bg-sky-600",
  },
  pink: {
    card: "from-[#FFF3FA] to-[#4fe9d3]",
    ring: "ring-pink-200/70",
    chip: "bg-pink-600 text-white",
    panel: "from-pink-200/80 via-pink-100/60 to-white",
    glow: "bg-pink-400/30",
    num: "text-pink-600/[0.10]",
    check: "bg-pink-600",
    dot: "bg-pink-600",
  },
  emerald: {
    card: "from-[#F0FCF6] to-[#9cfbcb]",
    ring: "ring-emerald-200/70",
    chip: "bg-emerald-600 text-white",
    panel: "from-emerald-200/80 via-emerald-100/60 to-white",
    glow: "bg-emerald-400/30",
    num: "text-emerald-600/[0.10]",
    check: "bg-emerald-600",
    dot: "bg-emerald-600",
  },
  amber: {
    card: "from-[#FFF9EC] to-[#ffaf00]",
    ring: "ring-amber-200/70",
    chip: "bg-amber-600 text-white",
    panel: "from-amber-200/80 via-amber-100/60 to-white",
    glow: "bg-amber-400/30",
    num: "text-amber-600/[0.11]",
    check: "bg-amber-600",
    dot: "bg-amber-600",
  },
  indigo: {
    card: "from-[#F2F3FF] to-[#979fff]",
    ring: "ring-indigo-200/70",
    chip: "bg-indigo-600 text-white",
    panel: "from-indigo-200/80 via-indigo-100/60 to-white",
    glow: "bg-indigo-400/30",
    num: "text-indigo-600/[0.10]",
    check: "bg-indigo-600",
    dot: "bg-indigo-600",
  },
  rose: {
    card: "from-[#FFF1F4] to-[#fda4b8]",
    ring: "ring-rose-200/70",
    chip: "bg-rose-600 text-white",
    panel: "from-rose-200/80 via-rose-100/60 to-white",
    glow: "bg-rose-400/30",
    num: "text-rose-600/[0.10]",
    check: "bg-rose-600",
    dot: "bg-rose-600",
  },
  // 7th step theme
  teal: {
    card: "from-[#F0FDFA] to-[#5eead4]",
    ring: "ring-teal-200/70",
    chip: "bg-teal-600 text-white",
    panel: "from-teal-200/80 via-teal-100/60 to-white",
    glow: "bg-teal-400/30",
    num: "text-teal-600/[0.10]",
    check: "bg-teal-600",
    dot: "bg-teal-600",
  },
};

const creatorSteps: Step[] = [
  {
    step: "01",
    title: "Join as a Creator",
    description:
      "Sign up as a Creator and start promoting opportunities to your own audience.",
    points: ["Free creator account", "Promote to your own audience"],
    time: "1 min",
    image: "/images/how-it-works/step-01.webp",
    alt: "Creator account card with a selected check",
    theme: themes.violet,
  },
  {
    step: "02",
    title: "Create Your Profile",
    description:
      "Set up your account and verify your social channels, website or community.",
    points: ["Email verified", "Social channels and website linked"],
    time: "2 min",
    image: "/images/how-it-works/step-02.webp",
    alt: "Profile card with verified checks",
    theme: themes.sky,
  },
  {
    step: "03",
    title: "Choose Your Audience Type",
    description:
      "Select the audience you reach so Upclift can match relevant campaigns.",
    points: ["Students, job seekers, tech professionals", "Course learners and entrepreneurs"],
    time: "1 min",
    image: "/images/how-it-works/step-03.webp",
    alt: "Audience type chips with Students selected",
    theme: themes.pink,
  },
  {
    step: "04",
    title: "Pick Relevant Campaigns",
    description:
      "Review campaign details and reward before sharing.",
    points: ["PPC, PPR, PPA and PPE campaigns", "See the reward before you share"],
    time: "Anytime",
    image: "/images/how-it-works/step-04.webp",
    alt: "Campaign type cards: PPC, PPR, PPA and PPE",
    theme: themes.emerald,
  },
  {
    step: "05",
    title: "Share Across Your Platforms",
    description:
      "Use your unique tracking links across the channels your audience trusts.",
    points: ["WhatsApp, Telegram and Instagram", "YouTube, LinkedIn and your website"],
    time: "Your pace",
    image: "/images/how-it-works/step-05.webp",
    alt: "Platform tiles for WhatsApp, Telegram, Instagram, YouTube, LinkedIn and website",
    theme: themes.amber,
  },
  {
    step: "06",
    title: "Track Performance Live",
    description:
      "Monitor verified clicks, signup and conversions with duplicate-click filtering.",
    points: ["Verified clicks and signup", "Duplicate-click filtering"],
    time: "Real time",
    image: "/images/how-it-works/step-06.webp",
    alt: "Performance chart with rising trend",
    theme: themes.indigo,
  },
  {
    step: "07",
    title: "Earn & Withdraw Payouts",
    description:
      "Earnings move from Pending to Verified to Payable, then Instant or Scheduled Withdrawal.",
    points: ["Pending, Verified, then Payable", "Instant or scheduled withdrawal"],
    time: "Your choice",
    image: "/images/how-it-works/step-07.webp",
    alt: "Total earnings chart with coins",
    theme: themes.teal,
  },
];

/** Sheets stick at the very top of the viewport (0px). */
const NAV_H = 0;
/** Each next sheet sticks this many px lower, so the rounded edges of earlier sheets peek out. */
const PEEK = 0;
const stickyTop = (i: number) => NAV_H + i * PEEK;

/* ------------------------------------------------------------------ */
/*  Fallback art                                                       */
/* ------------------------------------------------------------------ */

function StepArt({ n, alt }: { n: number; alt: string }) {
  return (
    <svg viewBox="0 0 240 180" role="img" aria-label={alt} className="h-full w-full">
      <ellipse cx="120" cy="168" rx="86" ry="8" fill="#0a5fcf" opacity=".08" />

      {/* 01 — Join as Creator */}
      {n === 0 && (
        <>
          <rect x="62" y="22" width="116" height="132" rx="18" fill="#fff" stroke="#2563EB" strokeWidth="2.5" />
          <circle cx="160" cy="40" r="9" fill="#2563EB" />
          <path d="M155.5 40l3 3 5-6" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" fill="none" />
          <circle cx="120" cy="72" r="18" fill="url(#hw-a)" />
          <path d="M94 114c4-18 48-18 52 0" fill="url(#hw-a)" />
          <rect x="88" y="124" width="64" height="8" rx="4" fill="#DBE9FF" />
          <rect x="102" y="138" width="36" height="6" rx="3" fill="#EEF5FF" />
        </>
      )}

      {/* 02 — Profile */}
      {n === 1 && (
        <>
          <rect x="52" y="22" width="136" height="132" rx="18" fill="#fff" stroke="#BCD6FF" strokeWidth="2" />
          <circle cx="120" cy="62" r="22" fill="url(#hw-a)" />
          <circle cx="120" cy="56" r="8" fill="#fff" opacity=".9" />
          <path d="M106 78c3-9 25-9 28 0" stroke="#fff" strokeWidth="6" strokeLinecap="round" fill="none" opacity=".9" />
          <rect x="84" y="96" width="72" height="8" rx="4" fill="#DBE9FF" />
          <rect x="98" y="110" width="44" height="6" rx="3" fill="#EEF5FF" />
          <circle cx="94" cy="134" r="9" fill="#1FD6BF" />
          <circle cx="120" cy="134" r="9" fill="#2563EB" />
          <circle cx="146" cy="134" r="9" fill="#34D399" />
        </>
      )}

      {/* 03 — Audience */}
      {n === 2 && (
        <>
          {(
            [
              [30, 38, 86],
              [124, 38, 86],
              [30, 76, 108],
              [146, 76, 64],
              [30, 114, 96],
              [134, 114, 76],
            ] as const
          ).map(([x, y, w], i) => (
            <g key={i}>
              <rect x={x} y={y} width={w} height="28" rx="14" fill={i === 0 ? "#DBE9FF" : "#fff"} stroke={i === 0 ? "#2563EB" : "#BCD6FF"} strokeWidth="2" />
              <circle cx={x + 16} cy={y + 14} r="6" fill={i === 0 ? "#2563EB" : "#94A3B8"} />
              <rect x={x + 28} y={y + 11} width={w - 44} height="6" rx="3" fill={i === 0 ? "#2563EB" : "#DBE9FF"} />
            </g>
          ))}
        </>
      )}

      {/* 04 — Campaigns */}
      {n === 3 && (
        <>
          {(
            [
              ["PPC", "#DBEAFE", "#2563EB"],
              ["PPR", "#FFE4E6", "#F43F5E"],
              ["PPA", "#E0F2FE", "#0284C7"],
              ["PPE", "#FEF3C7", "#F59E0B"],
            ] as const
          ).map(([label, bg, fg], i) => (
            <g key={label} transform={`translate(${14 + i * 56} 0)`}>
              <rect x="0" y="46" width="48" height="88" rx="12" fill="#fff" stroke="#BCD6FF" strokeWidth="2" />
              <circle cx="24" cy="80" r="15" fill={bg} />
              <circle cx="24" cy="80" r="6" fill={fg} />
              <text x="24" y="116" textAnchor="middle" fontSize="11" fontWeight="700" fill="#0A2150">
                {label}
              </text>
            </g>
          ))}
        </>
      )}

      {/* 05 — Platforms */}
      {n === 4 && (
        <>
          {["#25D366", "#229ED9", "#E1306C", "#FF0000", "#0A66C2", "#2563EB"].map((c, i) => {
            const x = 40 + (i % 3) * 56;
            const y = 38 + Math.floor(i / 3) * 58;
            return (
              <g key={c}>
                <rect x={x} y={y} width="48" height="48" rx="11" fill="#fff" stroke="#BCD6FF" strokeWidth="2" />
                <circle cx={x + 24} cy={y + 19} r="11" fill={c} />
                <rect x={x + 12} y={y + 36} width="24" height="4" rx="2" fill="#DBE9FF" />
              </g>
            );
          })}
        </>
      )}

      {/* 06 — Track performance */}
      {n === 5 && (
        <>
          <rect x="36" y="22" width="168" height="128" rx="18" fill="#fff" stroke="#BCD6FF" strokeWidth="2" />
          {[44, 62, 52, 80, 70, 96].map((h, i) => (
            <rect key={i} x={54 + i * 24} y={134 - h} width="14" height={h} rx="5" fill={i === 5 ? "url(#hw-a)" : "#DBE9FF"} />
          ))}
          <path d="M60 100l24-14 24 6 24-24 24 8 20-24" stroke="#1FD6BF" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" fill="none" />
          <rect x="146" y="30" width="48" height="22" rx="11" fill="#DDF6EC" />
          <text x="170" y="45" textAnchor="middle" fontSize="12" fontWeight="700" fill="#059669">+32%</text>
        </>
      )}

      {/* 07 — Earn & withdraw */}
      {n === 6 && (
        <>
          <rect x="30" y="30" width="110" height="110" rx="18" fill="#fff" stroke="#BCD6FF" strokeWidth="2" />
          <path d="M44 120l24-20 20 10 28-34 14 6" stroke="#0A5FCF" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" fill="none" />
          <rect x="44" y="46" width="52" height="8" rx="4" fill="#DBE9FF" />
          <rect x="44" y="60" width="32" height="6" rx="3" fill="#EEF5FF" />
          {[0, 1, 2].map((i) => (
            <g key={i}>
              <ellipse cx="180" cy={138 - i * 14} rx="30" ry="11" fill="#FFAD6D" />
              <ellipse cx="180" cy={134 - i * 14} rx="30" ry="11" fill="#FFC98F" />
            </g>
          ))}
          <circle cx="180" cy="72" r="22" fill="#FFC98F" stroke="#FFAD6D" strokeWidth="4" />
          <text x="180" y="81" textAnchor="middle" fontSize="24" fontWeight="800" fill="#C2701F">₹</text>
        </>
      )}

      <defs>
        <linearGradient id="hw-a" x1="0" y1="0" x2="1" y2="1">
          <stop stopColor="#0A5FCF" />
          <stop offset="1" stopColor="#2563EB" />
        </linearGradient>
      </defs>
    </svg>
  );
}

function StepImage({ item, index }: { item: Step; index: number }) {
  const [failed, setFailed] = useState(false);
  if (!item.image || failed) {
    return item.renderArt ? <>{item.renderArt()}</> : <StepArt n={index} alt={item.alt} />;
  }
  return (
    <Image
      src={item.image}
      alt={item.alt}
      fill
      sizes="(min-width: 768px) 45vw, 90vw"
      loading={index === 0 ? "eager" : "lazy"}
      onError={() => setFailed(true)}
      className="object-contain"
    />
  );
}

function CheckIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M5 12.5l4.5 4.5L19 7.5" />
    </svg>
  );
}

function ClockIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3 2" />
    </svg>
  );
}

/* ------------------------------------------------------------------ */
/*  Card                                                               */
/* ------------------------------------------------------------------ */

function StepCard({
  item,
  index,
  covered,
  cardRef,
}: {
  item: Step;
  index: number;
  /** true once a later sheet has climbed on top of this one */
  covered: boolean;
  cardRef?: (el: HTMLElement | null) => void;
}) {
  const imageRight = index % 2 === 1;
  const t = item.theme;

  return (
    <article
      ref={cardRef}
      data-step-card
      data-step-index={index}
      // Stacking sheets only on screens tall and wide enough to show a whole sheet.
      // Phones and short landscape screens get normal, auto-height sections (nothing is cut off).
      className="relative w-full [@media(min-width:768px)_and_(min-height:640px)]:sticky [@media(min-width:768px)_and_(min-height:640px)]:h-[100svh] [@media(min-width:768px)_and_(min-height:640px)]:min-h-[560px]"
      style={{
        top: stickyTop(index),
        zIndex: index + 1,
      }}
    >
      <div
        className={`relative h-full w-full bg-gradient-to-br ${t.card}  transition-[filter] duration-500 motion-reduce:transition-none ${
          covered ? "brightness-[0.965]" : ""
        }`}
      >
        {/* Decorative background (clipped separately so content is never cut) */}
        <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden rounded-t-[inherit]">
          <div className={`absolute -left-24 top-1/4 h-80 w-80 rounded-full blur-[90px] ${t.glow}`} />
          <div className={`absolute -right-24 bottom-0 h-96 w-96 rounded-full blur-[110px] ${t.glow}`} />
          <div className="absolute inset-0 opacity-40 [background-image:radial-gradient(rgba(10,61,145,0.14)_1px,transparent_1.5px)] [background-size:22px_22px] [mask-image:radial-gradient(ellipse_at_center,black_30%,transparent_75%)]" />
        </div>

        <div className="relative mx-auto grid h-full max-w-[1400px] grid-rows-[minmax(0,1fr)_auto] gap-4 px-5 pb-8 pt-12 sm:px-8 sm:pt-14 md:grid-cols-2 md:grid-rows-1 md:items-center md:gap-10 md:px-12 lg:gap-20 lg:px-16 [@media(min-width:768px)_and_(min-height:640px)]:pb-8 [@media(min-width:768px)_and_(min-height:640px)]:pt-24">
          {/* Image */}
          <div className={`relative h-[240px] sm:h-[300px] [@media(min-width:768px)_and_(min-height:640px)]:h-[min(100%,560px)] ${imageRight ? "md:order-last" : ""}`}>
            <div aria-hidden className="absolute inset-[6%] rounded-full bg-gradient-to-br from-white/90 via-white/50 to-white/0" />
            <div aria-hidden className={`absolute inset-[20%] rounded-full blur-3xl ${t.glow}`} />
            <div className="relative h-full w-full transition-transform duration-500 ease-out hover:scale-[1.03] motion-reduce:transition-none">
              <StepImage item={item} index={index} />
            </div>

            {item.time ? (
              <span className="absolute bottom-2 left-2 inline-flex items-center gap-2 rounded-full bg-white/75 px-4 py-2 text-sm font-semibold text-[#2A2A40] shadow-[0_10px_30px_-10px_rgba(10,45,110,0.35)] backdrop-blur-md sm:bottom-4 sm:left-4">
                <span className={`flex h-6 w-6 items-center justify-center rounded-full text-white ${t.check}`}>
                  <ClockIcon />
                </span>
                {item.time}
              </span>
            ) : null}
          </div>

          {/* Copy */}
          <div className="relative min-w-0">
            <span
              aria-hidden
              className={`pointer-events-none absolute -top-6 left-0 select-none text-[110px] font-extrabold leading-none tracking-tighter sm:-top-10 sm:text-[170px] lg:text-[220px] ${t.num}`}
            >
              {item.step}
            </span>

            <div className="relative">
              <span className={`inline-block rounded-full px-5 py-2 text-sm font-semibold tracking-wide shadow-sm sm:text-base ${t.chip}`}>
                Step {item.step}
              </span>

              <h3 className="text-section-heading mt-4 max-w-[20ch] sm:mt-6">
                {item.title}
              </h3>
              <p className="mt-3 max-w-xl text-sm leading-6 text-[#5E5E74] sm:mt-5 sm:text-base sm:leading-7 lg:text-lg lg:leading-8">
                {item.description}
              </p>

              <ul className="mt-5 grid gap-2.5 sm:mt-7 sm:gap-3 lg:max-w-lg">
                {(item.points ?? []).map((p) => (
                  <li
                    key={p}
                    className="flex items-center gap-3 rounded-2xl bg-white/65 px-4 py-3 text-sm font-medium text-[#2A2A40] shadow-[0_8px_24px_-12px_rgba(10,45,110,0.25)] backdrop-blur-sm sm:text-base"
                  >
                    <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-white ${t.check}`}>
                      <CheckIcon />
                    </span>
                    {p}
                  </li>
                ))}
              </ul>

              {item.cta ? (
                <Link
                  href={item.cta.href}
                  className="group/cta mt-6 inline-flex min-h-11 items-center gap-2 rounded-full border border-white/80 bg-white/80 px-5 py-2.5 text-sm font-semibold text-[#0A2150] shadow-[0_8px_24px_-12px_rgba(10,45,110,0.35)] backdrop-blur-sm transition hover:bg-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-600 sm:mt-8"
                >
                  {item.cta.label}
                  <svg viewBox="0 0 24 24" className="h-4 w-4 transition-transform duration-200 group-hover/cta:translate-x-0.5" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M5 12h14M13 6l6 6-6 6" />
                  </svg>
                </Link>
              ) : null}
            </div>
          </div>
        </div>
      </div>
    </article>
  );
}

/* ------------------------------------------------------------------ */
/*  Section                                                            */
/* ------------------------------------------------------------------ */

type SectionProps = {
  steps: Step[];
  id?: string;
  eyebrow: string;
  /** Heading is `titleLead` + gradient `titleAccent`, e.g. "How it works" / "for Publishers". */
  titleLead: string;
  titleAccent: string;
  description: string;
  /** Quick pills under the heading. Defaults to step count + generic copy. */
  stats?: string[];
};

export function HowItWorksSection({
  steps,
  id = "how-it-works",
  eyebrow,
  titleLead,
  titleAccent,
  description,
  stats,
}: SectionProps) {
  const cardEls = useRef<(HTMLElement | null)[]>([]);
  const [active, setActive] = useState(0);

  const setCardRef = useCallback((index: number) => (el: HTMLElement | null) => {
    cardEls.current[index] = el;
  }, []);

  /** Update which sticky sheet is currently on top. */
  useEffect(() => {
    let raf = 0;
    const update = () => {
      raf = 0;
      let current = 0;
      cardEls.current.forEach((el, i) => {
        if (el && el.getBoundingClientRect().top <= stickyTop(i)) current = i;
      });
      setActive((prev) => (prev === current ? prev : current));
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(update);
    };

    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      if (raf) cancelAnimationFrame(raf);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, []);

  return (
    // No overflow-y / overflow:hidden on parents — sticky would break
    <section id={id} className="relative bg-white pt-16 md:pt-24">
      <div className="relative mx-auto max-w-[1600px] px-4 sm:px-6 lg:px-8">
        {/* Heading: centered, normal document flow — scrolls away, never sticky */}
        <div className="relative mx-auto mb-12 flex max-w-3xl flex-col items-center text-center sm:mb-16">
          {/* soft glow behind heading */}
          <div aria-hidden className="pointer-events-none absolute left-1/2 top-0 -z-0 h-48 w-[28rem] max-w-full -translate-x-1/2 rounded-full bg-violet-400/20 blur-[90px]" />

          <span className="relative inline-flex items-center gap-2 rounded-full border border-violet-200 bg-violet-50 px-4 py-1.5 text-xs font-semibold uppercase tracking-[0.14em] text-violet-700 shadow-sm sm:text-sm">
            <span className="relative flex h-2 w-2">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-violet-500 opacity-60 motion-reduce:animate-none" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-violet-600" />
            </span>
            {eyebrow}
          </span>

          <h2 className="relative mt-5 text-4xl font-extrabold leading-[1.1] tracking-tight text-[#0A1F5C] sm:text-5xl lg:text-6xl">
            {titleLead}{" "}
            <span className="bg-gradient-to-r from-[#2563EB] to-[#7C3AED] bg-clip-text text-transparent">
              {titleAccent}
            </span>
          </h2>

          <p className="relative mt-4 max-w-2xl text-base leading-7 text-[#5E5E74] sm:text-lg sm:leading-8">
            {description}
          </p>

          {/* accent line */}
          <div aria-hidden className="relative mt-6 flex items-center gap-1.5">
            <span className="h-1 w-10 rounded-full bg-violet-200" />
            <span className="h-1 w-16 rounded-full bg-gradient-to-r from-[#2563EB] to-[#7C3AED]" />
            <span className="h-1 w-10 rounded-full bg-violet-200" />
          </div>

          {/* quick stats */}
          <ul className="relative mt-8 flex flex-wrap items-center justify-center gap-3 text-sm font-medium text-[#2A2A40]">
            {(stats ?? [`${steps.length} simple steps`, "Free to join", "Track every click live"]).map((t) => (
              <li
                key={t}
                className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-4 py-2 shadow-[0_6px_20px_-10px_rgba(10,45,110,0.25)]"
              >
                <span className="flex h-5 w-5 items-center justify-center rounded-full bg-violet-600 text-white">
                  <CheckIcon />
                </span>
                {t}
              </li>
            ))}
          </ul>
        </div>
      </div>

      {/* Full-width sheets: every one is sticky + full height, the next slides over the previous */}
      <div className="relative flex flex-col">
        {steps.map((item, i) => (
          <StepCard
            key={item.step}
            item={item}
            index={i}
            covered={i < active}
            cardRef={setCardRef(i)}
          />
        ))}
      </div>
    </section>
  );
}

/** Creator "How it works" (home page and /creators). */
export default function HowItWorks() {
  return (
    <HowItWorksSection
      steps={creatorSteps}
      eyebrow="Creator journey"
      titleLead="How it"
      titleAccent="works"
      description="From choosing the right opportunity to getting paid — manage every step with Upclift."
    />
  );
}
