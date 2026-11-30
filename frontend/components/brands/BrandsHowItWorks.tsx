"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import {
  ArrowRight,
  BarChart3,
  CreditCard,
  Handshake,
  LayoutDashboard,
  PiggyBank,
  ShieldAlert,
  ShieldCheck,
  Shuffle,
  SlidersHorizontal,
  Sparkles,
  Star,
  Tag,
  Target,
  Users,
  Zap,
  type LucideIcon,
} from "lucide-react";
import { HowItWorksSection, themes, type Step } from "@/components/Howitworks";
import SectionHeading from "@/components/layout/SectionHeading";

/**
 * Brands "How it works" — same sticky-stack design as the Creators and Publishers
 * pages (components/Howitworks.tsx), with the brand journey content.
 *
 * Each step uses a real illustration from /public/images/how-it-works/brands/step-01.webp … step-06.webp.
 * If a file is missing or fails to load, the built-in SVG art (`renderArt`) is shown instead.
 * To swap an illustration, just replace the file with the same name.
 */

/* ------------------------------------------------------------------ */
/*  Illustrations (same style as the creator / publisher art)          */
/* ------------------------------------------------------------------ */

const BLUE = "#2563EB";
const LIGHT = "#DBE9FF";
const PALE = "#EEF5FF";
const STROKE = "#BCD6FF";

function Scene({ alt, children }: { alt: string; children: ReactNode }) {
  return (
    <svg viewBox="0 0 240 180" role="img" aria-label={alt} className="h-full w-full">
      <ellipse cx="120" cy="168" rx="86" ry="8" fill="#0a5fcf" opacity=".08" />
      {children}
      <defs>
        <linearGradient id="bw-a" x1="0" y1="0" x2="1" y2="1">
          <stop stopColor="#0A5FCF" />
          <stop offset="1" stopColor="#2563EB" />
        </linearGradient>
        <linearGradient id="bw-v" x1="0" y1="0" x2="1" y2="1">
          <stop stopColor="#8B5CF6" />
          <stop offset="1" stopColor="#6D28D9" />
        </linearGradient>
        <linearGradient id="bw-g" x1="0" y1="0" x2="0" y2="1">
          <stop stopColor="#FFD86B" />
          <stop offset="1" stopColor="#F59E0B" />
        </linearGradient>
      </defs>
    </svg>
  );
}

function Person({ x, y, s = 1, fill = "url(#bw-a)" }: { x: number; y: number; s?: number; fill?: string }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <circle cx="0" cy="-12" r="9" fill={fill} />
      <path d="M-16 14c2-16 30-16 32 0z" fill={fill} />
    </g>
  );
}

function Tick({ x, y, r = 14 }: { x: number; y: number; r?: number }) {
  const k = r / 14;
  return (
    <g>
      <circle cx={x} cy={y} r={r} fill="#22C55E" stroke="#fff" strokeWidth={3} />
      <path
        d={`M${x - 6 * k} ${y + 0.5 * k}l${4 * k} ${4 * k} ${8 * k}-${9 * k}`}
        stroke="#fff"
        strokeWidth={3}
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      />
    </g>
  );
}

const art = {
  /* 01 - megaphone: create your campaign */
  campaign: (alt: string) => (
    <Scene alt={alt}>
      <path d="M56 78l76-38v96l-76-38z" fill="url(#bw-a)" />
      <rect x="40" y="70" width="26" height="32" rx="8" fill="#1D4ED8" />
      <path d="M64 108l12 40a6 6 0 0 0 10-2l-6-34z" fill="#1D4ED8" />
      <path d="M150 62l22-10M154 88h28M150 114l22 10" stroke="#F59E0B" strokeWidth="5" strokeLinecap="round" />
      <rect x="150" y="124" width="52" height="30" rx="9" fill="#fff" stroke={STROKE} strokeWidth="2" />
      <text x="176" y="144" textAnchor="middle" fontSize="12" fontWeight="800" fill={BLUE}>
        PPC
      </text>
      <circle cx="196" cy="40" r="3.5" fill="#8B5CF6" />
      <circle cx="52" cy="40" r="3" fill="#F43F5E" />
    </Scene>
  ),

  /* 02 - matched with relevant partners */
  match: (alt: string) => (
    <Scene alt={alt}>
      <path d="M120 88L58 52M120 88L182 52M120 88L58 128M120 88L182 128" stroke={STROKE} strokeWidth="3" strokeDasharray="4 5" strokeLinecap="round" />
      <Person x={58} y={62} s={1.05} />
      <Person x={182} y={62} s={1.05} fill="#60A5FA" />
      <Person x={58} y={138} s={1.05} fill="#60A5FA" />
      <Person x={182} y={138} s={1.05} />
      <circle cx="120" cy="88" r="28" fill="url(#bw-v)" />
      <path d="M120 70l4 11 11 4-11 4-4 11-4-11-11-4 11-4z" fill="#fff" />
      <path d="M144 66l2 5 5 2-5 2-2 5-2-5-5-2 5-2z" fill="#FDE68A" />
    </Scene>
  ),

  /* 03 - managed partner selection and distribution */
  managed: (alt: string) => (
    <Scene alt={alt}>
      {Array.from({ length: 8 }).map((_, i) => (
        <rect key={i} x="111" y="38" width="18" height="18" rx="4" fill="url(#bw-a)" transform={`rotate(${i * 45} 120 88)`} />
      ))}
      <circle cx="120" cy="88" r="40" fill="url(#bw-a)" />
      <circle cx="120" cy="88" r="22" fill="#fff" />
      <circle cx="120" cy="88" r="10" fill={LIGHT} stroke={BLUE} strokeWidth="3" />
      <Person x={44} y={138} s={0.9} />
      <Person x={196} y={138} s={0.9} fill="#60A5FA" />
      <path d="M62 128L92 114M178 128L148 114" stroke={STROKE} strokeWidth="3" strokeDasharray="4 5" strokeLinecap="round" />
      <Tick x={190} y={40} />
    </Scene>
  ),

  /* 04 - launch faster (within 12 hours) */
  launch: (alt: string) => (
    <Scene alt={alt}>
      <circle cx="56" cy="52" r="3.5" fill="#8B5CF6" />
      <circle cx="196" cy="116" r="3" fill="#F43F5E" />
      <circle cx="40" cy="108" r="2.5" fill="#22C55E" />
      <g transform="translate(120 84) rotate(38)">
        <path d="M-12 38C-6 54 6 54 12 38z" fill="#F59E0B" />
        <path d="M-6 38C-3 48 3 48 6 38z" fill="#FDE68A" />
        <path d="M-14 12L-30 34l16-4zM14 12l16 22-16-4z" fill="#1D4ED8" />
        <path d="M0-46C16-32 20-8 14 22H-14C-20-8-16-32 0-46z" fill="#fff" stroke={BLUE} strokeWidth="3" strokeLinejoin="round" />
        <path d="M0-46C8-40 12-34 13-28H-13C-12-34-8-40 0-46z" fill="url(#bw-a)" />
        <circle cx="0" cy="-6" r="9" fill={LIGHT} stroke={BLUE} strokeWidth="3" />
      </g>
      <rect x="150" y="120" width="64" height="30" rx="15" fill="#fff" stroke={STROKE} strokeWidth="2" />
      <circle cx="166" cy="135" r="8" fill="none" stroke={BLUE} strokeWidth="2.5" />
      <path d="M166 130v5l3 2" stroke={BLUE} strokeWidth="2.5" strokeLinecap="round" fill="none" />
      <text x="192" y="139" textAnchor="middle" fontSize="11" fontWeight="800" fill="#0A2150">
        12 hrs
      </text>
    </Scene>
  ),

  /* 05 - one dashboard */
  track: (alt: string) => (
    <Scene alt={alt}>
      <rect x="30" y="22" width="180" height="128" rx="18" fill="#fff" stroke={STROKE} strokeWidth="2" />
      <rect x="30" y="22" width="180" height="26" rx="18" fill={PALE} />
      <rect x="30" y="36" width="180" height="12" fill={PALE} />
      <circle cx="46" cy="35" r="4" fill="#F43F5E" />
      <circle cx="58" cy="35" r="4" fill="#F59E0B" />
      <circle cx="70" cy="35" r="4" fill="#22C55E" />
      {[34, 52, 44, 70, 62, 88].map((h, i) => (
        <rect key={i} x={48 + i * 22} y={134 - h} width="13" height={h} rx="5" fill={i === 5 ? "url(#bw-a)" : LIGHT} />
      ))}
      <path d="M54 104l22-12 22 6 22-22 22 8 20-22" stroke="#1FD6BF" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" fill="none" />
      <rect x="170" y="58" width="30" height="52" rx="8" fill={PALE} stroke={STROKE} strokeWidth="2" />
      <path d="M177 72h16M177 84h16M177 96h10" stroke={BLUE} strokeWidth="3" strokeLinecap="round" />
      <path d="M185 148v14M178 156l7 7 7-7" stroke="#22C55E" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" fill="none" />
    </Scene>
  ),

  /* 06 - optimise or close */
  optimise: (alt: string) => (
    <Scene alt={alt}>
      <circle cx="120" cy="82" r="50" fill={PALE} />
      <circle cx="120" cy="82" r="38" fill="url(#bw-a)" />
      <path d="M102 83l12 12 26-27" stroke="#fff" strokeWidth="8" strokeLinecap="round" strokeLinejoin="round" fill="none" />
      <rect x="22" y="40" width="48" height="26" rx="13" fill="#fff" stroke={STROKE} strokeWidth="2" />
      <rect x="38" y="48" width="5" height="10" rx="2" fill="#F59E0B" />
      <rect x="47" y="48" width="5" height="10" rx="2" fill="#F59E0B" />
      <rect x="170" y="40" width="48" height="26" rx="13" fill="#fff" stroke={STROKE} strokeWidth="2" />
      <path d="M182 46v14M190 50v10M198 44v16" stroke={BLUE} strokeWidth="3" strokeLinecap="round" />
      <rect x="146" y="128" width="64" height="28" rx="14" fill="#fff" stroke={STROKE} strokeWidth="2" />
      <text x="178" y="146" textAnchor="middle" fontSize="11" fontWeight="800" fill="#0A2150">
        24 hrs
      </text>
    </Scene>
  ),
};

/* ------------------------------------------------------------------ */
/*  Steps                                                              */
/* ------------------------------------------------------------------ */

const brandSteps: Step[] = [
  {
    step: "01",
    image: "/images/how-it-works/brands/step-01.webp",
    title: "Create Your Campaign",
    description: "Set audience, industry, location, budget and conversion model.",
    points: ["Audience, industry and location", "Budget and conversion model"],
    cta: { label: "Create a Campaign", href: "/brand/register" },
    alt: "Megaphone announcing a new campaign",
    renderArt: () => art.campaign("Megaphone announcing a new campaign"),
    theme: themes.violet,
  },
  {
    step: "02",
    image: "/images/how-it-works/brands/step-02.webp",
    title: "Get Matched with Relevant Partners",
    description: "AI-assisted matching where available, based on niche and geography.",
    points: ["AI-assisted matching where available", "Based on niche and geography"],
    alt: "Brand matched with relevant creators and publishers",
    renderArt: () => art.match("Brand matched with relevant creators and publishers"),
    theme: themes.sky,
  },
  {
    step: "03",
    image: "/images/how-it-works/brands/step-03.webp",
    title: "Managed Partner Selection & Distribution",
    description: "Upclift coordinates selection, verification, assignments and onboarding.",
    points: ["Selection and verification", "Assignments and onboarding"],
    alt: "Gear connected to partners with a verified check",
    renderArt: () => art.managed("Gear connected to partners with a verified check"),
    theme: themes.pink,
  },
  {
    step: "04",
    image: "/images/how-it-works/brands/step-04.webp",
    title: "Launch Your Campaign Faster",
    description:
      "Approved, funded campaigns with complete requirements are targeted for launch within 12 hours.",
    points: ["Approved and funded campaigns", "Complete requirements, launch targeted within 12 hours"],
    time: "Within 12 hours",
    alt: "Rocket launching with a 12 hour badge",
    renderArt: () => art.launch("Rocket launching with a 12 hour badge"),
    theme: themes.emerald,
  },
  {
    step: "05",
    image: "/images/how-it-works/brands/step-05.webp",
    title: "Track Everything in One Dashboard",
    description:
      "Monitor clicks, registrations, leads, applications, approved conversions, spend and downloadable reports.",
    points: ["Clicks, registrations, leads and applications", "Approved conversions, spend and downloadable reports"],
    alt: "Dashboard with charts and a report download",
    renderArt: () => art.track("Dashboard with charts and a report download"),
    theme: themes.amber,
  },
  {
    step: "06",
    image: "/images/how-it-works/brands/step-06.webp",
    title: "Optimise or Close",
    description:
      "Request changes, pause distribution or submit closure; eligible requests targeted within 24 hours.",
    points: ["Request changes or pause distribution", "Submit closure, eligible requests targeted within 24 hours"],
    time: "Within 24 hours",
    cta: { label: "Start Your First Campaign", href: "/brand/register" },
    alt: "Large check mark with pause, adjust and 24 hour badges",
    renderArt: () => art.optimise("Large check mark with pause, adjust and 24 hour badges"),
    theme: themes.indigo,
  },
];

/* ------------------------------------------------------------------ */
/*  Why brands choose Upclift                                          */
/* ------------------------------------------------------------------ */

type Reason = { title: string; note?: string; icon: LucideIcon };

const reasons: Reason[] = [
  { title: "Verified Creator & Publisher Network", icon: ShieldCheck },
  { title: "AI-Assisted Campaign Matching", icon: Sparkles },
  {
    title: "Potential 10–20% Acquisition-Cost Savings",
    note: "(depends on campaign and comparison)",
    icon: PiggyBank,
  },
  { title: "Transparent Pricing, No Hidden Charges", icon: Tag },
  { title: "No Creator Hunting or Individual Onboarding", icon: Users },
  { title: "Everything in One Dashboard", icon: LayoutDashboard },
  { title: "Transparent Tracking & Reporting", icon: BarChart3 },
  { title: "Fraud Detection & Traffic Quality Controls", icon: ShieldAlert },
  { title: "One Consolidated Billing Workflow", icon: CreditCard },
  { title: "Less Coordination, Fewer Follow-ups", icon: Handshake },
  { title: "Faster Campaign Activation", icon: Zap },
  { title: "Brand Safety & Promotional Compliance", icon: Star },
  { title: "Flexible Models: PPC, PPR, PPL, PPA, PPE", icon: Shuffle },
  { title: "Scale Across Multiple Audiences", icon: Target },
  { title: "Campaign-Level Control", icon: SlidersHorizontal },
];

function WhyChoose() {
  return (
    <section
      className="relative overflow-hidden bg-white py-16 md:py-24"
      aria-labelledby="why-upclift-brands"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 left-1/2 h-72 w-[40rem] max-w-full -translate-x-1/2 rounded-full bg-violet-400/15 blur-[100px]"
      />
      <div className="relative mx-auto w-full max-w-[1600px] px-4 sm:px-8 lg:px-10">
        <SectionHeading
          id="why-upclift-brands"
          align="center"
          size="md"
          eyebrow="Why Upclift"
          title="Why Brand Choose Upclift"
        />

        <ul className="mt-10 grid gap-3 sm:mt-12 sm:grid-cols-2 sm:gap-4 lg:grid-cols-3 xl:grid-cols-5">
          {reasons.map(({ title, note, icon: Icon }) => (
            <li
              key={title}
              className="group flex min-w-0 items-center gap-4 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-[0_1px_2px_rgba(10,33,80,0.04),0_14px_30px_-24px_rgba(10,33,80,0.3)] transition duration-300 hover:-translate-y-0.5 hover:border-violet-200 hover:shadow-[0_22px_40px_-28px_rgba(10,95,207,0.45)] motion-reduce:transition-none motion-reduce:hover:translate-y-0 sm:p-5"
            >
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#E6F0FF] to-[#ECE8FF] text-[#2563EB] transition-transform duration-300 group-hover:scale-105 motion-reduce:transition-none">
                <Icon size={24} aria-hidden="true" />
              </span>
              <span className="min-w-0">
                <span className="block text-[15px] font-bold leading-snug text-[#0A2150]">{title}</span>
                {note ? (
                  <span className="mt-1 block text-xs leading-4 text-[#5E5E74]">{note}</span>
                ) : null}
              </span>
            </li>
          ))}
        </ul>

        <div className="mt-10 flex justify-center">
          <Link
            href="/brand/register"
            className="btn-tap group inline-flex h-12 w-full items-center justify-center gap-2 rounded-full bg-gradient-to-r from-[#0A5FCF] to-[#2563EB] px-8 text-[15px] font-semibold text-white shadow-[0_14px_30px_-14px_rgba(31,115,230,0.8)] transition hover:brightness-110 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-600 sm:w-auto"
          >
            Start Your Campaign
            <ArrowRight size={17} aria-hidden="true" className="transition-transform duration-200 group-hover:translate-x-0.5" />
          </Link>
        </div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/*  Section                                                            */
/* ------------------------------------------------------------------ */

export default function BrandsHowItWorks() {
  return (
    <>
      <HowItWorksSection
        id="brand-how-it-works"
        steps={brandSteps}
        eyebrow="Brand journey"
        titleLead="How it works for"
        titleAccent="Brands"
        description="From your first brief to verified results — launch, track and scale campaigns from one dashboard."
        stats={[`${brandSteps.length} simple steps`, "Launch targeted within 12 hours", "One dashboard for everything"]}
      />
      <WhyChoose />
    </>
  );
}