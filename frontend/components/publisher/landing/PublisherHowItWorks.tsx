"use client";

import type { ReactNode } from "react";
import { HowItWorksSection, themes, type Step } from "@/components/Howitworks";
import PublisherWhyChoose from "@/components/publisher/landing/PublisherWhyChoose";

/**
 * Publisher "How it works" — same sticky-stack design as the home page section
 * (components/Howitworks.tsx), with the publisher journey content.
 *
 * Each step uses a real illustration from /public/images/how-it-works/publisher/step-01.webp … step-08.webp
 * (transparent WebP). If a file is missing, the built-in SVG art (`renderArt`) is shown instead.
 * To swap an illustration, just replace the file with the same name.
 */

/* ------------------------------------------------------------------ */
/*  Illustrations (same style as the creator art)                      */
/* ------------------------------------------------------------------ */

const BLUE = "#0b5fd0";
const LIGHT = "#d2e5fd";
const PALE = "#eef5fd";
const STROKE = "#b6d4fc";

function Scene({ alt, children }: { alt: string; children: ReactNode }) {
  return (
    <svg viewBox="0 0 240 180" role="img" aria-label={alt} className="h-full w-full">
      <ellipse cx="120" cy="168" rx="86" ry="8" fill="#0b5fd0" opacity=".08" />
      {children}
      <defs>
        <linearGradient id="pw-a" x1="0" y1="0" x2="1" y2="1">
          <stop stopColor="#0b5fd0" />
          <stop offset="1" stopColor="#0b5fd0" />
        </linearGradient>
        <linearGradient id="pw-v" x1="0" y1="0" x2="1" y2="1">
          <stop stopColor="#0b5fd0" />
          <stop offset="1" stopColor="#2875d9" />
        </linearGradient>
        <linearGradient id="pw-g" x1="0" y1="0" x2="0" y2="1">
          <stop stopColor="#ffd86b" />
          <stop offset="1" stopColor="#f59e0b" />
        </linearGradient>
      </defs>
    </svg>
  );
}

function Person({ x, y, s = 1, fill = "url(#pw-a)" }: { x: number; y: number; s?: number; fill?: string }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <circle cx="0" cy="-12" r="9" fill={fill} />
      <path d="M-16 14c2-16 30-16 32 0z" fill={fill} />
    </g>
  );
}

function Badge({ x, y, plus = false }: { x: number; y: number; plus?: boolean }) {
  return (
    <g>
      <circle cx={x} cy={y} r="14" fill="#22c55e" stroke="#fff" strokeWidth="3" />
      {plus ? (
        <path d={`M${x - 6} ${y}h12M${x} ${y - 6}v12`} stroke="#fff" strokeWidth="3" strokeLinecap="round" />
      ) : (
        <path d={`M${x - 6} ${y + 0.5}l4 4 8-9`} stroke="#fff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" fill="none" />
      )}
    </g>
  );
}

const art = {
  account: (alt: string) => (
    <Scene alt={alt}>
      <path d="M70 128h100l12 14H58z" fill={LIGHT} stroke={STROKE} strokeWidth="2" strokeLinejoin="round" />
      <rect x="64" y="40" width="112" height="88" rx="10" fill="#fff" stroke={BLUE} strokeWidth="3" />
      <Person x={106} y={84} s={0.8} />
      <Person x={134} y={84} s={0.8} fill="#8bb7ec" />
      <Person x={120} y={78} s={1} />
      <path d="M150 36l6-14 8 8 8-8 6 14z" fill="url(#pw-g)" stroke="#f59e0b" strokeWidth="1.5" strokeLinejoin="round" />
    </Scene>
  ),
  profile: (alt: string) => (
    <Scene alt={alt}>
      <rect x="40" y="36" width="156" height="104" rx="14" fill="#fff" stroke={BLUE} strokeWidth="3" />
      <circle cx="82" cy="78" r="16" fill="url(#pw-a)" />
      <path d="M58 118c3-18 45-18 48 0z" fill="url(#pw-a)" />
      <rect x="118" y="62" width="62" height="8" rx="4" fill={LIGHT} />
      <rect x="118" y="80" width="48" height="8" rx="4" fill={LIGHT} />
      <rect x="118" y="98" width="56" height="8" rx="4" fill={PALE} />
      <Badge x={188} y={132} />
    </Scene>
  ),
  niche: (alt: string) => (
    <Scene alt={alt}>
      <circle cx="104" cy="76" r="48" fill={BLUE} />
      <circle cx="104" cy="76" r="36" fill="#fff" />
      <circle cx="104" cy="76" r="25" fill={BLUE} />
      <circle cx="104" cy="76" r="14" fill="#fff" />
      <circle cx="104" cy="76" r="6" fill={BLUE} />
      <path d="M104 76L170 20" stroke="#f59e0b" strokeWidth="5" strokeLinecap="round" />
      <path d="M160 18l14-2-2 14z" fill="#f59e0b" />
      {[
        ["Education", 28],
        ["Jobs", 100],
        ["Tech", 150],
      ].map(([label, x]) => (
        <g key={label as string}>
          <rect x={x as number} y="138" width={label === "Education" ? 64 : 42} height="22" rx="11" fill="#fff" stroke={STROKE} strokeWidth="2" />
          <text x={(x as number) + (label === "Education" ? 32 : 21)} y="153" textAnchor="middle" fontSize="10.5" fontWeight="700" fill="#041b55">
            {label}
          </text>
        </g>
      ))}
    </Scene>
  ),
  network: (alt: string) => (
    <Scene alt={alt}>
      <path d="M120 86L68 112M120 86L172 112" stroke={STROKE} strokeWidth="3" strokeDasharray="4 5" strokeLinecap="round" />
      <Person x={120} y={56} s={1.15} fill="url(#pw-a)" />
      <Person x={64} y={118} s={1.1} fill="url(#pw-a)" />
      <Person x={176} y={118} s={1.1} fill="url(#pw-a)" />
      <Person x={120} y={112} s={1.25} fill="url(#pw-v)" />
      <Badge x={196} y={146} plus />
    </Scene>
  ),
  campaigns: (alt: string) => (
    <Scene alt={alt}>
      <path d="M56 78l76-38v96l-76-38z" fill="url(#pw-a)" />
      <rect x="40" y="70" width="26" height="32" rx="8" fill="#0849a8" />
      <path d="M64 108l12 40a6 6 0 0 0 10-2l-6-34z" fill="#0849a8" />
      <path d="M150 62l22-10M154 88h28M150 114l22 10" stroke="#f59e0b" strokeWidth="5" strokeLinecap="round" />
      <rect x="150" y="124" width="46" height="34" rx="9" fill="#f59e0b" />
      <path d="M168 132v18l14-9z" fill="#fff" />
    </Scene>
  ),
  share: (alt: string) => (
    <Scene alt={alt}>
      {["#25d366", "#ff0000", "#229ed9", "#E1306C", "#0a66c2", "#0b5fd0"].map((c, i) => {
        const x = 40 + (i % 3) * 56;
        const y = 38 + Math.floor(i / 3) * 58;
        return (
          <g key={c}>
            <rect x={x} y={y} width="48" height="48" rx="11" fill="#fff" stroke={STROKE} strokeWidth="2" />
            <circle cx={x + 24} cy={y + 19} r="11" fill={c} />
            <rect x={x + 12} y={y + 36} width="24" height="4" rx="2" fill={LIGHT} />
          </g>
        );
      })}
    </Scene>
  ),
  track: (alt: string) => (
    <Scene alt={alt}>
      <rect x="36" y="22" width="168" height="128" rx="18" fill="#fff" stroke={STROKE} strokeWidth="2" />
      {[44, 62, 52, 80, 70, 96].map((h, i) => (
        <rect key={i} x={54 + i * 24} y={134 - h} width="14" height={h} rx="5" fill={i === 5 ? "url(#pw-a)" : LIGHT} />
      ))}
      <path d="M60 100l24-14 24 6 24-24 24 8 20-24" stroke="#2a7de1" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" fill="none" />
      <rect x="146" y="30" width="48" height="22" rx="11" fill="#ddf6ec" />
      <text x="170" y="45" textAnchor="middle" fontSize="12" fontWeight="700" fill="#059669">
        Live
      </text>
    </Scene>
  ),
  earn: (alt: string) => (
    <Scene alt={alt}>
      <path d="M88 40h64v32c0 24-14 38-32 38S88 96 88 72z" fill="url(#pw-g)" />
      <path d="M88 52H70c0 22 8 34 22 36M152 52h18c0 22-8 34-22 36" stroke="#f59e0b" strokeWidth="6" strokeLinecap="round" fill="none" />
      <rect x="112" y="108" width="16" height="16" fill="#f59e0b" />
      <rect x="92" y="124" width="56" height="14" rx="5" fill="#b45309" />
      <path d="M120 54l5 11 12 1-9 8 3 12-11-6-11 6 3-12-9-8 12-1z" fill="#fff" />
      <circle cx="68" cy="40" r="3.5" fill="#22c55e" />
      <circle cx="176" cy="34" r="3.5" fill="#F43F5E" />
      <circle cx="186" cy="84" r="3" fill="#0b5fd0" />
    </Scene>
  ),
};

/* ------------------------------------------------------------------ */
/*  Steps (content from the Publisher Journey design)                  */
/* ------------------------------------------------------------------ */

const publisherSteps: Step[] = [
  {
    step: "01",
    image: "/images/how-it-works/publisher/step-01.webp",
    title: "Choose Publisher Account",
    description: "Start as a Publisher if you own a website, community or have a creator team.",
    points: ["Website, community or creator team", "Free to register"],
    cta: { label: "Learn More", href: "#network-types" },
    alt: "Laptop showing a team, with a crown",
    renderArt: () => art.account("Laptop showing a team, with a crown"),
    theme: themes.violet,
  },
  {
    step: "02",
    image: "/images/how-it-works/publisher/step-02.webp",
    title: "Create Your Profile",
    description: "Set up your account and verify your brand or platform.",
    points: ["Set up your account", "Verify your brand or platform"],
    cta: { label: "Get Started", href: "/publisher/register" },
    alt: "Profile card with a verified check",
    renderArt: () => art.profile("Profile card with a verified check"),
    theme: themes.sky,
  },
  {
    step: "03",
    image: "/images/how-it-works/publisher/step-03.webp",
    title: "Define Your Niche",
    description: "Set your audience type and industry (e.g. Students, Professionals, Tech, etc.).",
    points: ["Set your audience type and industry", "Education, Jobs, Tech and more"],
    cta: { label: "Choose Niches", href: "/publisher/register" },
    alt: "Target with Education, Jobs and Tech niche chips",
    renderArt: () => art.niche("Target with Education, Jobs and Tech niche chips"),
    theme: themes.pink,
  },
  {
    step: "04",
    image: "/images/how-it-works/publisher/step-04.webp",
    title: "Build Your Network",
    description: "Add your community and creator team to reach the right audience.",
    points: ["Add your community", "Add your creator team"],
    cta: { label: "Manage Network", href: "/publisher/network" },
    alt: "Connected group of people with an add badge",
    renderArt: () => art.network("Connected group of people with an add badge"),
    theme: themes.emerald,
  },
  {
    step: "05",
    image: "/images/how-it-works/publisher/step-05.webp",
    title: "Assign Campaigns",
    description: "Choose relevant campaigns and assign them to your community or team.",
    points: ["Choose relevant campaigns", "Assign them to your community or team"],
    cta: { label: "View Campaigns", href: "/publisher/marketplace" },
    alt: "Megaphone announcing a campaign",
    renderArt: () => art.campaigns("Megaphone announcing a campaign"),
    theme: themes.amber,
  },
  {
    step: "06",
    image: "/images/how-it-works/publisher/step-06.webp",
    title: "Share Across Your Platforms",
    description: "Promote tracking links on your website, community or social media.",
    points: ["Website, community or social media", "WhatsApp, YouTube, Telegram, Instagram, LinkedIn"],
    cta: { label: "Copy Tracking Link", href: "/publisher/communities" },
    alt: "Platform tiles for WhatsApp, YouTube, Telegram, Instagram and LinkedIn",
    renderArt: () => art.share("Platform tiles for WhatsApp, YouTube, Telegram, Instagram and LinkedIn"),
    theme: themes.indigo,
  },
  {
    step: "07",
    image: "/images/how-it-works/publisher/step-07.webp",
    title: "Track Performance Live",
    description: "Monitor clicks, signup and conversions in real-time.",
    points: ["Clicks, signup and conversions", "Updated in real-time"],
    cta: { label: "View Reports", href: "/publisher/reports" },
    alt: "Performance chart with a rising trend",
    renderArt: () => art.track("Performance chart with a rising trend"),
    theme: themes.teal,
  },
  {
    step: "08",
    image: "/images/how-it-works/publisher/step-08.webp",
    title: "Earn & Withdraw Payouts",
    description: "Get rewarded for your performance and withdraw your earnings easily.",
    points: ["Rewarded for your performance", "Withdraw your earnings easily"],
    cta: { label: "View Earnings", href: "/publisher/earnings" },
    alt: "Golden trophy",
    renderArt: () => art.earn("Golden trophy"),
    theme: themes.rose,
  },
];

/* ------------------------------------------------------------------ */
/*  Section                                                            */
/* ------------------------------------------------------------------ */

export default function PublisherHowItWorks() {
  return (
    <>
      <HowItWorksSection
        id="publisher-how-it-works"
        steps={publisherSteps}
        eyebrow="Publisher journey"
        titleLead="How it works for"
        titleAccent="Publishers"
        description="Grow your audience, manage your team, and earn more with Upclift."
        stats={[`${publisherSteps.length} simple steps`, "Free to register", "Live reporting"]}
      />
      <PublisherWhyChoose />
    </>
  );
}