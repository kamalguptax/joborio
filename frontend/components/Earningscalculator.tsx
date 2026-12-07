"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import type { KeyboardEvent } from "react";
import Link from "next/link";
import SectionHeading from "@/components/layout/SectionHeading";

/* ------------------------------------------------------------------ */
/*  Estimate settings                                                  */
/* ------------------------------------------------------------------ */

const BASE_FOLLOWERS = 10_000;
const EXPONENT = 0.9; // reach per follower dips slightly as audiences grow
const HIGH_FACTOR = 1.45; // top of the range vs. the base estimate
const CREATOR_KEEP = 0.75;

// Monthly actions for a 10K audience: ~7% engagement x ~8 campaign posts a month.
const BASE_ACTIONS = { clicks: 450, leads: 65, applies: 20, hires: 3 };

type Prices = { clicks: number; leads: number; applies: number; hires: number };
type Currency = { symbol: string; rate: number; locale: string };
type FlagCode = "in" | "my" | "ae" | "globe";
type Region = { key: string; label: string; flag: FlagCode; hint: string; cur?: Currency; price: Prices };
type Niche = { key: string; label: string; mult: number };

// Local currencies shown for a region. Amounts are held in USD and converted for display.
const INR: Currency = { symbol: "₹", rate: 84, locale: "en-IN" };
const MYR: Currency = { symbol: "RM", rate: 4.3, locale: "en-MY" }; // approximate rate, update as needed

// Blended payout per action in USD (see 2026 pricing matrix).
const REGIONS: Region[] = [
  { key: "in", label: "India", flag: "in", hint: "INR · ₹", cur: INR, price: { clicks: 0.04, leads: 0.45, applies: 1.5, hires: 6 } },
  // Malaysia has its own pricing (not derived from India's).
  { key: "my", label: "Malaysia", flag: "my", hint: "MYR · RM", cur: MYR, price: { clicks: 0.1, leads: 1.0, applies: 3.0, hires: 10 } },
  { key: "gulf", label: "UAE / Gulf", flag: "ae", hint: "USD · $", price: { clicks: 0.16, leads: 1.75, applies: 5.25, hires: 18 } },
  { key: "global", label: "US / UK / Global", flag: "globe", hint: "USD · $", price: { clicks: 0.35, leads: 3.5, applies: 10.5, hires: 37.5 } },
];

/* Cost per action (USD ranges) by region, from the 2026 pricing matrix. */
type ActionKey = "ppe" | "ppc" | "cpc" | "ppr" | "ppl" | "ppa" | "cpa";

const ACTIONS: { key: ActionKey; short: string; name: string; unit: string }[] = [
  { key: "ppe", short: "PPE", name: "Pay per engagement", unit: "poll / video watch / community action" },
  { key: "ppc", short: "PPC", name: "Pay per click", unit: "unique valid click" },
  { key: "cpc", short: "CPC", name: "Cost per click", unit: "unique valid click" },
  { key: "ppr", short: "PPR", name: "Pay per registration", unit: "verified email / OTP signup" },
  { key: "ppl", short: "PPL", name: "Pay per qualified lead", unit: "lead with intent" },
  { key: "ppa", short: "PPA", name: "Pay per application", unit: "completed job / course application" },
  { key: "cpa", short: "CPA", name: "Cost per acquisition", unit: "paid enrollment / hire / sale" },
];

const RATES: Record<string, Record<ActionKey, [number, number]>> = {
  in: { ppe: [0.02, 0.05], ppc: [0.03, 0.06], cpc: [0.03, 0.06], ppr: [0.2, 0.35], ppl: [0.6, 1.2], ppa: [1, 2], cpa: [4, 12] },
  // Malaysia: assumed ranges (between India and UAE/Gulf), update with real numbers
  my: { ppe: [0.04, 0.1], ppc: [0.06, 0.15], cpc: [0.06, 0.15], ppr: [0.4, 0.8], ppl: [1.2, 2.5], ppa: [2, 4.5], cpa: [7, 20] },
  gulf: { ppe: [0.08, 0.15], ppc: [0.12, 0.25], cpc: [0.12, 0.25], ppr: [0.8, 1.5], ppl: [2, 4.5], ppa: [3.5, 7], cpa: [12, 35] },
  global: { ppe: [0.15, 0.3], ppc: [0.25, 0.6], cpc: [0.25, 0.6], ppr: [1.5, 3], ppl: [4, 10], ppa: [6, 15], cpa: [25, 75] },
};

const NICHES: Niche[] = [
  { key: "jobs", label: "Jobs & Careers", mult: 1 },
  { key: "courses", label: "Courses & EdTech", mult: 1.1 },
  { key: "tools", label: "Tools & SaaS", mult: 1.2 },
];

const TICKS = [1_000, 10_000, 100_000, 1_000_000, 2_000_000];
const TICK_LABELS = ["1K", "10K", "100K", "1M", "2M+"];

const money = new Intl.NumberFormat("en-US");
const compact = new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 });

const inrFmt = new Intl.NumberFormat("en-IN");
const inrCompact = new Intl.NumberFormat("en-IN", { notation: "compact", maximumFractionDigits: 1 });

/** Amounts are held in USD; regions with a local currency show it. Large numbers go compact so they fit small cards. */
function fmt(usdValue: number, cur?: Currency) {
  if (cur) {
    const v = usdValue * cur.rate;
    const isIn = cur.locale === "en-IN";
    const full = isIn ? inrFmt : money;
    const short = isIn ? inrCompact : compact;
    if (v >= 100_000) return `${cur.symbol}${short.format(v)}`;
    return `${cur.symbol}${full.format(v >= 1_000 ? Math.round(v / 100) * 100 : Math.round(v))}`;
  }
  return usdValue >= 100_000 ? `$${compact.format(usdValue)}` : `$${money.format(Math.round(usdValue))}`;
}

const fmtRange = (lo: number, hi: number, cur?: Currency) => `${fmt(lo, cur)} – ${fmt(hi, cur)}`;
/** Per-action prices are small, so keep decimals under 10 (e.g. $0.04, ₹2.52, RM0.26). */
function fmtPrice(usdValue: number, cur?: Currency) {
  const v = cur ? usdValue * cur.rate : usdValue;
  const text = new Intl.NumberFormat("en-US", {
    minimumFractionDigits: 0,
    maximumFractionDigits: v < 10 ? 2 : 0,
  }).format(v);
  return `${cur ? cur.symbol : "$"}${text}`;
}

const fmtPriceRange = (lo: number, hi: number, cur?: Currency) => `${fmtPrice(lo, cur)} – ${fmtPrice(hi, cur)}`;
const fmtCount = (v: number) => (v < 10 ? String(Math.round(v * 10) / 10) : money.format(Math.round(v)));

function followersAt(pct: number) {
  const p = Math.min(Math.max(pct, 0), 100) / 25;
  const i = Math.min(Math.floor(p), 3);
  const t = p - i;
  const a = Math.log10(TICKS[i]);
  const b = Math.log10(TICKS[i + 1]);
  const raw = Math.pow(10, a + (b - a) * t);
  const step =
    raw < 10_000 ? 100 : raw < 100_000 ? 1_000 : raw < 1_000_000 ? 10_000 : 50_000;
  return Math.round(raw / step) * step;
}

/** Monthly funnel and gross value (low/high, USD) for an audience in a region and niche. */
function estimate(followers: number, region: Region, niche: Niche) {
  const s = Math.pow(followers / BASE_FOLLOWERS, EXPONENT);
  const counts = {
    clicks: BASE_ACTIONS.clicks * s,
    leads: BASE_ACTIONS.leads * s,
    applies: BASE_ACTIONS.applies * s,
    hires: BASE_ACTIONS.hires * s,
  };
  const p = region.price;
  const low =
    (counts.clicks * p.clicks + counts.leads * p.leads + counts.applies * p.applies + counts.hires * p.hires) *
    niche.mult;
  return { counts, low, high: low * HIGH_FACTOR };
}

function followersLabel(f: number) {
  return f >= 2_000_000 ? "2M+" : f.toLocaleString("en-US");
}

function useSmooth(target: number, run: boolean) {
  const [v, setV] = useState(target);
  const cur = useRef(target);
  const started = useRef(false);

  useEffect(() => {
    if (!run) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!started.current) {
      started.current = true;
      if (!reduced) cur.current = 0;
    }
    let raf = 0;
    const tick = () => {
      cur.current = reduced ? target : cur.current + (target - cur.current) * 0.14;
      if (Math.abs(target - cur.current) < 0.5) cur.current = target;
      setV(cur.current);
      if (cur.current !== target) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, run]);

  return v;
}

/* ------------------------------------------------------------------ */
/*  Small icons                                                        */
/* ------------------------------------------------------------------ */

const stroke = {
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 2,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
};

function Icon({ name }: { name: "plus" | "minus" | "arrow" | "info" }) {
  return (
    <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true" {...stroke}>
      {name === "plus" && <path d="M12 5v14M5 12h14" />}
      {name === "minus" && <path d="M5 12h14" />}
      {name === "arrow" && <path d="M5 12h14M13 6l6 6-6 6" />}
      {name === "info" && (
        <>
          <circle cx="12" cy="12" r="9" />
          <path d="M12 11v5M12 8h.01" />
        </>
      )}
    </svg>
  );
}

/* ------------------------------------------------------------------ */
/*  Chart that is also the slider                                      */
/* ------------------------------------------------------------------ */

const SAMPLES = 72;
const Y_TOP = 22; // % from top where the highest earnings sit

// Mild compression so the low end of the curve stays visible.
const yOf = (e: number, max: number) => 100 - Math.pow(e / max, 0.5) * (100 - Y_TOP);

function EarningsSlider({
  pct,
  earnings,
  tagText,
  curve,
  label,
  active,
  touched,
  onChange,
}: {
  pct: number;
  earnings: number;
  tagText: string;
  curve: (followers: number) => number;
  label: string;
  active: boolean;
  touched: boolean;
  onChange: (next: number) => void;
}) {
  const gid = useId().replace(/:/g, "");
  const plotRef = useRef<HTMLDivElement>(null);
  const [dragging, setDragging] = useState(false);

  const { line, area, max } = useMemo(() => {
    const pts = Array.from({ length: SAMPLES }, (_, i) => {
      const sp = (i / (SAMPLES - 1)) * 100;
      return { sp, e: curve(followersAt(sp)) };
    });
    const m = pts[pts.length - 1].e;
    const l = pts
      .map((p, i) => `${i ? "L" : "M"}${p.sp.toFixed(2)} ${yOf(p.e, m).toFixed(2)}`)
      .join(" ");
    return { line: l, area: `${l} L100 100 L0 100 Z`, max: m };
  }, [curve]);

  const hy = yOf(earnings, max);
  const tipBelow = hy < 32;

  const setFromX = (clientX: number) => {
    const el = plotRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const p = ((clientX - r.left) / r.width) * 100;
    onChange(Math.round(Math.min(Math.max(p, 0), 100) * 2) / 2);
  };

  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const step = e.shiftKey ? 10 : 2;
    let next: number | null = null;
    if (e.key === "ArrowRight" || e.key === "ArrowUp") next = pct + step;
    else if (e.key === "ArrowLeft" || e.key === "ArrowDown") next = pct - step;
    else if (e.key === "PageUp") next = pct + 10;
    else if (e.key === "PageDown") next = pct - 10;
    else if (e.key === "Home") next = 0;
    else if (e.key === "End") next = 100;
    if (next === null) return;
    e.preventDefault();
    onChange(Math.min(100, Math.max(0, next)));
  };

  return (
    <div
      role="slider"
      tabIndex={0}
      aria-label="Audience size"
      aria-orientation="horizontal"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(pct)}
      aria-valuetext={`${label} followers, you keep about ${tagText} per month`}
      onKeyDown={onKey}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        setDragging(true);
        setFromX(e.clientX);
      }}
      onPointerMove={(e) => {
        if (dragging) setFromX(e.clientX);
      }}
      onPointerUp={() => setDragging(false)}
      onPointerCancel={() => setDragging(false)}
      className="relative h-[220px] cursor-ew-resize touch-pan-y select-none rounded-2xl px-4 outline-none focus-visible:ring-2 focus-visible:ring-[#8bb7ec]/70 sm:h-[260px] sm:px-6 lg:h-[300px]"
    >
      {/* Plot area: everything inside shares one coordinate space (0–100%) */}
      <div
        ref={plotRef}
        className="relative h-full transition-[clip-path] duration-[1100ms] ease-out motion-reduce:transition-none"
        style={{ clipPath: active ? "inset(-30% -10% -10% -10%)" : "inset(-30% 100% -10% -10%)" }}
      >
        <svg
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          className="absolute inset-0 h-full w-full overflow-visible"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id={`${gid}-fill`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#8bb7ec" stopOpacity="0.38" />
              <stop offset="100%" stopColor="#0b5fd0" stopOpacity="0" />
            </linearGradient>
            <linearGradient id={`${gid}-stroke`} x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#8bb7ec" />
              <stop offset="100%" stopColor="#8bb7ec" />
            </linearGradient>
            <clipPath id={`${gid}-done`}>
              <rect x="0" y="-20" width={pct} height="140" />
            </clipPath>
          </defs>

          {/* vertical ticks + horizontal guides */}
          {[0, 25, 50, 75, 100].map((x) => (
            <line
              key={x}
              x1={x}
              x2={x}
              y1="0"
              y2="100"
              stroke="white"
              strokeOpacity={x === 0 || x === 100 ? 0.12 : 0.07}
              vectorEffect="non-scaling-stroke"
            />
          ))}
          {[25, 50, 75].map((y) => (
            <line
              key={y}
              x1="0"
              x2="100"
              y1={y}
              y2={y}
              stroke="white"
              strokeOpacity="0.07"
              strokeDasharray="3 5"
              vectorEffect="non-scaling-stroke"
            />
          ))}

          {/* the part of the curve ahead of the marker */}
          <path
            d={line}
            fill="none"
            stroke="white"
            strokeOpacity="0.3"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            vectorEffect="non-scaling-stroke"
          />
          {/* the part up to the marker */}
          <g clipPath={`url(#${gid}-done)`}>
            <path d={area} fill={`url(#${gid}-fill)`} />
            <path
              d={line}
              fill="none"
              stroke={`url(#${gid}-stroke)`}
              strokeWidth="3.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              vectorEffect="non-scaling-stroke"
            />
          </g>
        </svg>

        {/* drop line */}
        <span
          aria-hidden="true"
          className="absolute bottom-0 w-px border-l border-dashed border-[#8bb7ec]/60"
          style={{ left: `${pct}%`, top: `${hy}%` }}
        />

        {/* marker */}
        <span
          aria-hidden="true"
          className="absolute -translate-x-1/2 -translate-y-1/2"
          style={{ left: `${pct}%`, top: `${hy}%` }}
        >
          {!touched && (
            <span className="absolute inset-0 animate-ping rounded-full bg-[#8bb7ec]/50 motion-reduce:animate-none" />
          )}
          <span
            className={`relative block h-6 w-6 rounded-full border-[5px] border-white bg-[#0b5fd0] shadow-[0_6px_18px_rgba(79,233,211,0.45)] transition-transform duration-150 ${
              dragging ? "scale-110" : ""
            }`}
          />
        </span>

        {/* value tag (edge aware: its anchor slides from left edge to right edge) */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute whitespace-nowrap rounded-xl bg-white px-3 py-1.5 text-center shadow-[0_10px_24px_-8px_rgba(0,0,0,0.5)]"
          style={{
            left: `${pct}%`,
            top: `${hy}%`,
            transform: `translate(-${pct}%, ${tipBelow ? "22px" : "calc(-100% - 22px)"})`,
          }}
        >
          <span className="block text-[10px] font-semibold leading-none text-slate-500">{label} followers</span>
          <span className="mt-1 block text-[15px] font-extrabold leading-none tabular-nums text-[#041b55]">
            {tagText}
          </span>
        </span>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Segmented option picker (region / niche)                           */
/* ------------------------------------------------------------------ */

function Segmented({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: { key: string; label: string }[];
  value: string;
  onChange: (key: string) => void;
}) {
  return (
    <div className="min-w-0">
      <p className="mb-1.5 text-xs font-medium text-[#8bb7ec]">{label}</p>
      <div
        role="group"
        aria-label={label}
        className={`grid gap-1 rounded-2xl bg-white/[0.07] p-1 ring-1 ring-white/10 ${
          options.length > 3 ? "grid-cols-2" : "grid-cols-3"
        }`}
      >
        {options.map((o) => {
          const on = o.key === value;
          return (
            <button
              key={o.key}
              type="button"
              aria-pressed={on}
              onClick={() => onChange(o.key)}
              className={`btn-tap rounded-xl px-1.5 py-2 text-[12px] font-semibold leading-tight transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#8bb7ec] sm:text-[13px] ${
                on ? "bg-white text-[#041b55] shadow" : "text-[#b6d4fc] hover:bg-white/10 hover:text-white"
              }`}
            >
              {o.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Round SVG flags (render the same on every OS, unlike flag emoji)   */
/* ------------------------------------------------------------------ */

function FlagIcon({ code, className = "h-8 w-8" }: { code?: FlagCode; className?: string }) {
  const id = useId().replace(/:/g, "");
  return (
    <svg
      viewBox="0 0 32 32"
      aria-hidden="true"
      className={`shrink-0 rounded-full shadow-[0_0_0_1.5px_rgba(255,255,255,0.35)] ${className}`}
    >
      <defs>
        <clipPath id={`${id}-c`}>
          <circle cx="16" cy="16" r="16" />
        </clipPath>
        <linearGradient id={`${id}-g`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#8bb7ec" />
          <stop offset="100%" stopColor="#0b5fd0" />
        </linearGradient>
      </defs>
      <g clipPath={`url(#${id}-c)`}>
        {code === "in" && (
          <>
            <rect width="32" height="11" fill="#ff9933" />
            <rect y="10.5" width="32" height="11" fill="#ffffff" />
            <rect y="21" width="32" height="11" fill="#138808" />
            <circle cx="16" cy="16" r="3.6" fill="none" stroke="#01306f" strokeWidth="1.1" />
            <circle cx="16" cy="16" r="0.9" fill="#01306f" />
          </>
        )}
        {code === "my" && (
          <>
            <rect width="32" height="32" fill="#ffffff" />
            {[0, 1, 2, 3, 4, 5, 6].map((i) => (
              <rect key={i} y={i * 4.571} width="32" height="2.286" fill="#cc0001" />
            ))}
            <rect width="17" height="18.3" fill="#041b55" />
            <circle cx="7" cy="9.1" r="4.2" fill="#ffcc00" />
            <circle cx="8.3" cy="9.1" r="3.4" fill="#041b55" />
            <circle cx="11.6" cy="9.1" r="1.5" fill="#ffcc00" />
          </>
        )}
        {code === "ae" && (
          <>
            <rect width="32" height="10.7" fill="#00732f" />
            <rect y="10.7" width="32" height="10.7" fill="#ffffff" />
            <rect y="21.3" width="32" height="10.7" fill="#000000" />
            <rect width="10" height="32" fill="#ff0000" />
          </>
        )}
        {(code === "globe" || !code) && (
          <>
            <rect width="32" height="32" fill={`url(#${id}-g)`} />
            <g fill="none" stroke="#ffffff" strokeOpacity="0.85" strokeWidth="1.2">
              <circle cx="16" cy="16" r="10" />
              <ellipse cx="16" cy="16" rx="4.4" ry="10" />
              <path d="M6 16h20M7.4 10.5h17.2M7.4 21.5h17.2" />
            </g>
          </>
        )}
      </g>
    </svg>
  );
}

/* ------------------------------------------------------------------ */
/*  Custom dropdown (country)                                          */
/* ------------------------------------------------------------------ */

type DropdownOption = { key: string; label: string; flag?: FlagCode; hint?: string };

function Dropdown({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: DropdownOption[];
  value: string;
  onChange: (key: string) => void;
}) {
  const id = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const selectedIndex = Math.max(0, options.findIndex((o) => o.key === value));
  const [hi, setHi] = useState(selectedIndex);
  const selected = options[selectedIndex];

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, [open]);

  const openList = () => {
    setHi(selectedIndex);
    setOpen(true);
  };

  const pick = (i: number) => {
    onChange(options[i].key);
    setOpen(false);
  };

  const onKey = (e: KeyboardEvent<HTMLButtonElement>) => {
    if (e.key === "Escape" || e.key === "Tab") {
      setOpen(false);
      return;
    }
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (!open) return openList();
      setHi((h) => (e.key === "ArrowDown" ? (h + 1) % options.length : (h - 1 + options.length) % options.length));
    } else if (e.key === "Home" && open) {
      e.preventDefault();
      setHi(0);
    } else if (e.key === "End" && open) {
      e.preventDefault();
      setHi(options.length - 1);
    } else if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      if (open) pick(hi);
      else openList();
    }
  };

  return (
    <div className="relative min-w-0" ref={rootRef}>
      <p id={`${id}-label`} className="mb-1.5 text-xs font-medium text-[#8bb7ec]">
        {label}
      </p>

      <button
        type="button"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={`${id}-list`}
        aria-labelledby={`${id}-label`}
        aria-activedescendant={open ? `${id}-opt-${hi}` : undefined}
        onClick={() => (open ? setOpen(false) : openList())}
        onKeyDown={onKey}
        className={`btn-tap group flex w-full items-center gap-3 rounded-2xl p-2 pr-3.5 text-left transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#8bb7ec] ${
          open
            ? "bg-white/[0.12] ring-2 ring-[#8bb7ec]/70"
            : "bg-white/[0.07] ring-1 ring-white/10 hover:bg-white/[0.11] hover:ring-white/25"
        }`}
      >
        <FlagIcon code={selected.flag} className="h-9 w-9" />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[14px] font-bold leading-tight text-white">{selected.label}</span>
          {selected.hint && (
            <span className="mt-0.5 block truncate text-[11px] font-medium text-[#8bb7ec]">{selected.hint}</span>
          )}
        </span>
        <span
          className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full transition ${
            open ? "bg-[#8bb7ec] text-[#041b55]" : "bg-white/10 text-[#b6d4fc] group-hover:bg-white/20"
          }`}
        >
          <svg
            className={`h-3.5 w-3.5 transition-transform duration-200 ${open ? "rotate-180" : ""}`}
            viewBox="0 0 24 24"
            aria-hidden="true"
            {...stroke}
            strokeWidth={2.5}
          >
            <path d="M6 9l6 6 6-6" />
          </svg>
        </span>
      </button>

      <ul
        id={`${id}-list`}
        role="listbox"
        aria-labelledby={`${id}-label`}
        aria-hidden={!open}
        className={`absolute left-0 right-0 top-full z-30 mt-2 origin-top overflow-hidden rounded-2xl bg-white p-1.5 text-[#041b55] shadow-[0_28px_56px_-16px_rgba(0,0,0,0.6)] ring-1 ring-black/5 transition duration-150 ease-out motion-reduce:transition-none ${
          open ? "translate-y-0 scale-100 opacity-100" : "pointer-events-none -translate-y-1 scale-95 opacity-0"
        }`}
      >
        <li role="presentation" className="px-3 pb-1 pt-2 text-[10px] font-bold uppercase tracking-wider text-slate-400">
          Select country
        </li>
        {options.map((o, i) => {
          const on = o.key === value;
          return (
            <li
              key={o.key}
              id={`${id}-opt-${i}`}
              role="option"
              aria-selected={on}
              onPointerEnter={() => setHi(i)}
              onClick={() => pick(i)}
              className={`flex cursor-pointer items-center gap-3 rounded-xl px-2 py-2 transition-colors ${
                on ? "bg-[#eef5fd]" : hi === i ? "bg-slate-50" : ""
              }`}
            >
              <FlagIcon code={o.flag} className="h-9 w-9 !shadow-[0_0_0_1.5px_rgba(4,27,85,0.12)]" />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[14px] font-bold leading-tight">{o.label}</span>
                {o.hint && <span className="mt-0.5 block truncate text-[11px] text-slate-500">{o.hint}</span>}
              </span>
              <span
                className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full transition ${
                  on ? "bg-[#0b5fd0] text-white" : "ring-1 ring-slate-200"
                }`}
              >
                {on && (
                  <svg className="h-3 w-3" viewBox="0 0 24 24" aria-hidden="true" {...stroke} strokeWidth={3}>
                    <path d="M5 12.5l4.5 4.5L19 7.5" />
                  </svg>
                )}
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Main                                                               */
/* ------------------------------------------------------------------ */

export default function EarningsCalculator() {
  const sectionRef = useRef<HTMLElement>(null);

  const [pct, setPct] = useState(25);
  const [touched, setTouched] = useState(false);

  const [armed, setArmed] = useState(false);
  const [active, setActive] = useState(false);
  const hidden = armed && !active;

  const [regionKey, setRegionKey] = useState("in");
  const [nicheKey, setNicheKey] = useState("jobs");
  const region = REGIONS.find((r) => r.key === regionKey) ?? REGIONS[0];
  const niche = NICHES.find((n) => n.key === nicheKey) ?? NICHES[0];
  const cur = region.cur; // undefined = show USD only

  const [actionKey, setActionKey] = useState<ActionKey>("ppe");
  const action = ACTIONS.find((a) => a.key === actionKey) ?? ACTIONS[0];
  const [rateLo, rateHi] = (RATES[region.key] ?? RATES.in)[actionKey];

  const followers = followersAt(pct);
  const est = useMemo(() => estimate(followers, region, niche), [followers, region, niche]);
  const grossLow = Math.round(est.low);
  const grossHigh = Math.round(est.high);
  const shownLow = useSmooth(grossLow, active);
  const shownHigh = useSmooth(grossHigh, active);
  const label = followersLabel(followers);

  // chart plots the middle of what the creator keeps, for the chosen region and niche
  const curve = useMemo(
    () => (f: number) => {
      const e = estimate(f, region, niche);
      return ((e.low + e.high) / 2) * CREATOR_KEEP;
    },
    [region, niche],
  );
  const keepLowT = grossLow * CREATOR_KEEP;
  const keepHighT = grossHigh * CREATOR_KEEP;
  const keepMid = (keepLowT + keepHighT) / 2;
  const tagText = fmtRange(keepLowT, keepHighT, cur);

  const change = (next: number) => {
    setPct(Math.min(100, Math.max(0, next)));
    setTouched(true);
  };

  useEffect(() => {
    const el = sectionRef.current;
    if (!el) return;
    let r1 = 0;
    let r2 = 0;
    let io: IntersectionObserver | undefined;
    r1 = requestAnimationFrame(() => {
      setArmed(true);
      if (typeof IntersectionObserver === "undefined") {
        setActive(true);
        return;
      }
      io = new IntersectionObserver(
        ([e]) => {
          if (e.isIntersecting) {
            r2 = requestAnimationFrame(() => setActive(true));
            io?.disconnect();
          }
        },
        { threshold: 0.12 },
      );
      io.observe(el);
    });
    return () => {
      cancelAnimationFrame(r1);
      cancelAnimationFrame(r2);
      io?.disconnect();
    };
  }, []);

  const keepLow = shownLow * CREATOR_KEEP;
  const keepHigh = shownHigh * CREATOR_KEEP;

  return (
    <section
      ref={sectionRef}
      aria-label="Earnings calculator"
      className="section-pad mx-auto w-full max-w-[1600px] px-4 sm:px-8 lg:px-10"
    >
      <SectionHeading
        className="max-w-3xl min-w-0"
        eyebrow="Earnings calculator"
        title="Estimate your earnings"
        description="Pick your country and niche, then slide along the curve to see what an audience of your size can earn each month."
      />

      <div
        className={`relative mt-8 overflow-hidden rounded-[28px] bg-[#041b55] p-3 shadow-[0_40px_80px_-40px_rgba(4,27,85,0.7)] transition-all duration-700 ease-out motion-reduce:transition-none sm:mt-12 sm:rounded-[40px] sm:p-5 lg:p-6 ${
          hidden ? "translate-y-6 opacity-0" : "translate-y-0 opacity-100"
        }`}
      >
        {/* one quiet light source, nothing else decorative */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -left-24 -top-32 h-[420px] w-[520px] rounded-full bg-[#0b5fd0]/35 blur-[110px]"
        />

        <div className="relative grid gap-3 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)] lg:gap-6">
          {/* ───────── Left: audience + curve ───────── */}
          <div className="min-w-0 px-1 pb-2 pt-3 sm:px-3 sm:pt-4 lg:px-4 lg:pb-4 lg:pt-5">
            <div className="mb-6 grid gap-3 sm:grid-cols-2">
              <Dropdown
                label="Country"
                options={REGIONS}
                value={regionKey}
                onChange={(k) => {
                  setRegionKey(k);
                  setTouched(true);
                }}
              />
              <Segmented
                label="Niche"
                options={NICHES}
                value={nicheKey}
                onChange={(k) => {
                  setNicheKey(k);
                  setTouched(true);
                }}
              />
            </div>

            <div className="flex items-end justify-between gap-3">
              <div className="min-w-0">
                <p className="text-sm font-medium text-[#8bb7ec]">Audience size</p>
                <p className="mt-1 text-[clamp(1.6rem,5.5vw,2.25rem)] font-extrabold leading-none tracking-tight text-white tabular-nums">
                  {label}
                  <span className="ml-2 text-base font-semibold text-[#8bb7ec] sm:text-lg">followers</span>
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-2" role="group" aria-label="Fine tune audience size">
                <button
                  type="button"
                  onClick={() => change(pct - 2)}
                  disabled={pct <= 0}
                  aria-label="Decrease audience size"
                  className="btn-tap flex h-11 w-11 items-center justify-center rounded-full bg-white/10 text-white ring-1 ring-white/15 transition hover:bg-white/20 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8bb7ec] disabled:opacity-35"
                >
                  <Icon name="minus" />
                </button>
                <button
                  type="button"
                  onClick={() => change(pct + 2)}
                  disabled={pct >= 100}
                  aria-label="Increase audience size"
                  className="btn-tap flex h-11 w-11 items-center justify-center rounded-full bg-white/10 text-white ring-1 ring-white/15 transition hover:bg-white/20 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8bb7ec] disabled:opacity-35"
                >
                  <Icon name="plus" />
                </button>
              </div>
            </div>

            <div className="mt-8 sm:mt-10">
              <EarningsSlider
                pct={pct}
                earnings={keepMid}
                tagText={tagText}
                curve={curve}
                label={label}
                active={active}
                touched={touched}
                onChange={change}
              />
            </div>

            {/* presets: large tap targets, always 5 equal columns */}
            <div
              className="mt-4 grid grid-cols-5 gap-1 rounded-2xl bg-white/[0.07] p-1 ring-1 ring-white/10"
              role="group"
              aria-label="Audience size presets"
            >
              {TICK_LABELS.map((t, i) => {
                const on = Math.abs(pct - i * 25) < 12.5;
                return (
                  <button
                    key={t}
                    type="button"
                    aria-pressed={on}
                    onClick={() => change(i * 25)}
                    className={`btn-tap rounded-xl px-1 py-2.5 text-[13px] font-semibold transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#8bb7ec] sm:text-sm ${
                      on ? "bg-white text-[#041b55] shadow" : "text-[#b6d4fc] hover:bg-white/10 hover:text-white"
                    }`}
                  >
                    {t}
                  </button>
                );
              })}
            </div>

            {/* what this audience can drive */}
            <p className="mt-5 text-xs font-medium text-[#8bb7ec]">What this audience drives each month</p>
            <dl className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4 sm:gap-3">
              {[
                { k: "Valid clicks", v: est.counts.clicks },
                { k: "Signups / leads", v: est.counts.leads },
                { k: "Applications", v: est.counts.applies },
                { k: "Hires / sales", v: est.counts.hires },
              ].map((s) => (
                <div key={s.k} className="min-w-0 rounded-2xl bg-white/[0.07] px-3 py-3 ring-1 ring-white/10 sm:px-4">
                  <dt className="text-xs font-medium text-[#8bb7ec]">{s.k}</dt>
                  <dd className="mt-1 truncate text-lg font-bold tabular-nums text-white sm:text-xl">
                    {fmtCount(s.v)}
                  </dd>
                </div>
              ))}
            </dl>
          </div>

          {/* ───────── Right: payout receipt ───────── */}
          <div className="min-w-0">
            <div className="relative flex h-full flex-col rounded-3xl bg-white p-5 text-[#041b55] shadow-[0_30px_60px_-30px_rgba(0,0,0,0.6)] sm:p-7">
              {/* cost per action */}
              <div className="mb-6">
                <p className="mb-1.5 text-xs font-medium text-slate-500">Cost per action</p>
                <div
                  role="group"
                  aria-label="Action type"
                  className="grid grid-cols-4 gap-1 rounded-2xl bg-slate-100 p-1 sm:grid-cols-7"
                >
                  {ACTIONS.map((a) => {
                    const on = a.key === actionKey;
                    return (
                      <button
                        key={a.key}
                        type="button"
                        aria-pressed={on}
                        onClick={() => {
                          setActionKey(a.key);
                          setTouched(true);
                        }}
                        className={`btn-tap rounded-xl px-1 py-2 text-[12px] font-bold transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#0b5fd0] sm:text-[13px] ${
                          on ? "bg-[#041b55] text-white shadow" : "text-slate-600 hover:bg-white"
                        }`}
                      >
                        {a.short}
                      </button>
                    );
                  })}
                </div>

                <div className="mt-3 rounded-xl bg-[#eef5fd] px-4 py-3">
                  <p className="text-xs font-medium text-slate-500">
                    {action.name} · {region.label}
                  </p>
                  <p aria-live="polite" className="mt-1 text-xl font-extrabold tabular-nums">
                    {fmtPriceRange(rateLo, rateHi, cur)}
                    <span className="ml-1.5 text-xs font-semibold text-slate-500">per {action.unit}</span>
                  </p>
                  {cur && (
                    <p className="mt-0.5 text-xs text-slate-400">≈ {fmtPriceRange(rateLo, rateHi)} (USD)</p>
                  )}
                </div>
              </div>

              <div className="flex items-center justify-between gap-3">
                <p className="text-sm font-semibold text-slate-500">You keep (estimated)</p>
                <span className="rounded-full bg-[#eef5fd] px-3 py-1 text-xs font-semibold text-[#0b5fd0]">
                  Per month
                </span>
              </div>

              <p
                aria-live="polite"
                className="mt-3 text-[clamp(1.75rem,6vw,2.5rem)] font-extrabold leading-tight tracking-tight tabular-nums"
              >
                {fmtRange(keepLow, keepHigh, cur)}
              </p>
              <p className="mt-2 text-sm text-slate-500">
                for {label} followers · {region.label} · {niche.label}
              </p>
              {cur && (
                <p className="mt-0.5 text-xs text-slate-400">≈ {fmtRange(keepLow, keepHigh, undefined)} (USD)</p>
              )}

              <div className="mt-5 flex items-center justify-between gap-3 rounded-xl bg-slate-50 px-3 py-2.5 text-sm">
                <span className="font-medium text-slate-500">Total value generated</span>
                <span className="font-bold tabular-nums">{fmtRange(shownLow, shownHigh, cur)}</span>
              </div>

              <Link
                href="/signup"
                className="btn-tap group mt-7 inline-flex h-12 w-full items-center justify-center gap-2 rounded-full bg-[#0b5fd0] px-6 text-sm font-semibold text-white shadow-[0_14px_30px_-14px_rgba(27,108,200,0.8)] transition hover:brightness-110 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0b5fd0] sm:text-base"
              >
                Start earning
                <span className="transition-transform group-hover:translate-x-1">
                  <Icon name="arrow" />
                </span>
              </Link>

              <p className="mt-5 flex items-start gap-2 text-[11px] leading-snug text-slate-500 lg:mt-auto lg:pt-5">
                <span className="mt-px shrink-0 text-slate-400">
                  <Icon name="info" />
                </span>
                <span>
                  Based on ~7% engagement across ~8 campaign posts a month, with blended payouts per click, signup,
                  application and hire. Local-currency amounts (₹, RM) are approximate conversions from USD. Actual
                  earnings vary by niche, engagement and audience quality.
                </span>
              </p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}