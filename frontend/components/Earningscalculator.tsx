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
const PLATFORM_FEE = 0.25;
const INR_RATE = 84;

// Monthly actions for a 10K audience: ~7% engagement x ~8 campaign posts a month.
const BASE_ACTIONS = { clicks: 450, leads: 65, applies: 20, hires: 3 };

type Prices = { clicks: number; leads: number; applies: number; hires: number };
type Region = { key: string; label: string; inr: boolean; price: Prices };
type Niche = { key: string; label: string; mult: number };

// Blended payout per action in USD (see 2026 pricing matrix).
const REGIONS: Region[] = [
  { key: "in", label: "India", inr: true, price: { clicks: 0.04, leads: 0.45, applies: 1.5, hires: 6 } },
  { key: "gulf", label: "UAE / Gulf", inr: false, price: { clicks: 0.16, leads: 1.75, applies: 5.25, hires: 18 } },
  { key: "global", label: "US / UK / Global", inr: false, price: { clicks: 0.35, leads: 3.5, applies: 10.5, hires: 37.5 } },
];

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

/** Amounts are held in USD; India shows rupees. Large numbers go compact so they fit small cards. */
function fmt(usdValue: number, inr: boolean) {
  if (inr) {
    const v = usdValue * INR_RATE;
    if (v >= 100_000) return `₹${inrCompact.format(v)}`;
    return `₹${inrFmt.format(v >= 1_000 ? Math.round(v / 100) * 100 : Math.round(v))}`;
  }
  return usdValue >= 100_000 ? `$${compact.format(usdValue)}` : `$${money.format(Math.round(usdValue))}`;
}

const fmtRange = (lo: number, hi: number, inr: boolean) => `${fmt(lo, inr)} – ${fmt(hi, inr)}`;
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
      className="relative h-[220px] cursor-ew-resize touch-pan-y select-none rounded-2xl px-4 outline-none focus-visible:ring-2 focus-visible:ring-[#4FE9D3]/70 sm:h-[260px] sm:px-6 lg:h-[300px]"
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
              <stop offset="0%" stopColor="#4FE9D3" stopOpacity="0.38" />
              <stop offset="100%" stopColor="#0A5FCF" stopOpacity="0" />
            </linearGradient>
            <linearGradient id={`${gid}-stroke`} x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#8DBBFF" />
              <stop offset="100%" stopColor="#4FE9D3" />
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
          className="absolute bottom-0 w-px border-l border-dashed border-[#4FE9D3]/60"
          style={{ left: `${pct}%`, top: `${hy}%` }}
        />

        {/* marker */}
        <span
          aria-hidden="true"
          className="absolute -translate-x-1/2 -translate-y-1/2"
          style={{ left: `${pct}%`, top: `${hy}%` }}
        >
          {!touched && (
            <span className="absolute inset-0 animate-ping rounded-full bg-[#4FE9D3]/50 motion-reduce:animate-none" />
          )}
          <span
            className={`relative block h-6 w-6 rounded-full border-[5px] border-white bg-[#0A5FCF] shadow-[0_6px_18px_rgba(79,233,211,0.45)] transition-transform duration-150 ${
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
          <span className="mt-1 block text-[15px] font-extrabold leading-none tabular-nums text-[#0A2150]">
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
      <p className="mb-1.5 text-xs font-medium text-[#8DBBFF]">{label}</p>
      <div
        role="group"
        aria-label={label}
        className="grid grid-cols-3 gap-1 rounded-2xl bg-white/[0.07] p-1 ring-1 ring-white/10"
      >
        {options.map((o) => {
          const on = o.key === value;
          return (
            <button
              key={o.key}
              type="button"
              aria-pressed={on}
              onClick={() => onChange(o.key)}
              className={`btn-tap rounded-xl px-1.5 py-2 text-[12px] font-semibold leading-tight transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#4FE9D3] sm:text-[13px] ${
                on ? "bg-white text-[#0A2150] shadow" : "text-[#BCD6FF] hover:bg-white/10 hover:text-white"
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
  const inr = region.inr;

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
  const tagText = fmtRange(keepLowT, keepHighT, inr);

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
  const feeLow = shownLow * PLATFORM_FEE;
  const feeHigh = shownHigh * PLATFORM_FEE;

  const perDay = keepMid / 30;
  const perWeek = keepMid / 4.345;
  const perYear = keepMid * 12;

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
        description="Pick your region and niche, then slide along the curve to see what an audience of your size can earn each month."
      />

      <div
        className={`relative mt-8 overflow-hidden rounded-[28px] bg-[#0A2150] p-3 shadow-[0_40px_80px_-40px_rgba(10,33,80,0.7)] transition-all duration-700 ease-out motion-reduce:transition-none sm:mt-12 sm:rounded-[40px] sm:p-5 lg:p-6 ${
          hidden ? "translate-y-6 opacity-0" : "translate-y-0 opacity-100"
        }`}
      >
        {/* one quiet light source, nothing else decorative */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -left-24 -top-32 h-[420px] w-[520px] rounded-full bg-[#0A5FCF]/35 blur-[110px]"
        />

        <div className="relative grid gap-3 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)] lg:gap-6">
          {/* ───────── Left: audience + curve ───────── */}
          <div className="min-w-0 px-1 pb-2 pt-3 sm:px-3 sm:pt-4 lg:px-4 lg:pb-4 lg:pt-5">
            <div className="mb-6 grid gap-3 sm:grid-cols-2">
              <Segmented
                label="Region"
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
                <p className="text-sm font-medium text-[#8DBBFF]">Audience size</p>
                <p className="mt-1 text-[clamp(1.6rem,5.5vw,2.25rem)] font-extrabold leading-none tracking-tight text-white tabular-nums">
                  {label}
                  <span className="ml-2 text-base font-semibold text-[#8DBBFF] sm:text-lg">followers</span>
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-2" role="group" aria-label="Fine tune audience size">
                <button
                  type="button"
                  onClick={() => change(pct - 2)}
                  disabled={pct <= 0}
                  aria-label="Decrease audience size"
                  className="btn-tap flex h-11 w-11 items-center justify-center rounded-full bg-white/10 text-white ring-1 ring-white/15 transition hover:bg-white/20 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4FE9D3] disabled:opacity-35"
                >
                  <Icon name="minus" />
                </button>
                <button
                  type="button"
                  onClick={() => change(pct + 2)}
                  disabled={pct >= 100}
                  aria-label="Increase audience size"
                  className="btn-tap flex h-11 w-11 items-center justify-center rounded-full bg-white/10 text-white ring-1 ring-white/15 transition hover:bg-white/20 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4FE9D3] disabled:opacity-35"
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
                    className={`btn-tap rounded-xl px-1 py-2.5 text-[13px] font-semibold transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#4FE9D3] sm:text-sm ${
                      on ? "bg-white text-[#0A2150] shadow" : "text-[#BCD6FF] hover:bg-white/10 hover:text-white"
                    }`}
                  >
                    {t}
                  </button>
                );
              })}
            </div>

            {/* what this audience can drive */}
            <p className="mt-5 text-xs font-medium text-[#8DBBFF]">What this audience drives each month</p>
            <dl className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4 sm:gap-3">
              {[
                { k: "Valid clicks", v: est.counts.clicks },
                { k: "Signups / leads", v: est.counts.leads },
                { k: "Applications", v: est.counts.applies },
                { k: "Hires / sales", v: est.counts.hires },
              ].map((s) => (
                <div key={s.k} className="min-w-0 rounded-2xl bg-white/[0.07] px-3 py-3 ring-1 ring-white/10 sm:px-4">
                  <dt className="text-xs font-medium text-[#8DBBFF]">{s.k}</dt>
                  <dd className="mt-1 truncate text-lg font-bold tabular-nums text-white sm:text-xl">
                    {fmtCount(s.v)}
                  </dd>
                </div>
              ))}
            </dl>
          </div>

          {/* ───────── Right: payout receipt ───────── */}
          <div className="min-w-0">
            <div className="relative flex h-full flex-col rounded-3xl bg-white p-5 text-[#0A2150] shadow-[0_30px_60px_-30px_rgba(0,0,0,0.6)] sm:p-7">
              <div className="flex items-center justify-between gap-3">
                <p className="text-sm font-semibold text-slate-500">You keep (estimated)</p>
                <span className="rounded-full bg-[#EEF5FF] px-3 py-1 text-xs font-semibold text-[#0A5FCF]">
                  Per month
                </span>
              </div>

              <p
                aria-live="polite"
                className="mt-3 text-[clamp(1.75rem,6vw,2.5rem)] font-extrabold leading-tight tracking-tight tabular-nums"
              >
                {fmtRange(keepLow, keepHigh, inr)}
              </p>
              <p className="mt-2 text-sm text-slate-500">
                for {label} followers · {region.label} · {niche.label}
              </p>
              {inr && (
                <p className="mt-0.5 text-xs text-slate-400">≈ {fmtRange(keepLow, keepHigh, false)} (USD)</p>
              )}

              <div className="mt-5 flex items-center justify-between gap-3 rounded-xl bg-slate-50 px-3 py-2.5 text-sm">
                <span className="font-medium text-slate-500">Total value generated</span>
                <span className="font-bold tabular-nums">{fmtRange(shownLow, shownHigh, inr)}</span>
              </div>

              {/* 75 / 25 */}
              <div className="mt-6">
                <div className="flex h-2.5 overflow-hidden rounded-full bg-slate-100">
                  <span
                    className="h-full bg-gradient-to-r from-[#0A5FCF] to-[#2B7BE8] transition-[width] duration-500"
                    style={{ width: `${CREATOR_KEEP * 100}%` }}
                  />
                  <span className="h-full flex-1 bg-[#4FE9D3]" />
                </div>
                <ul className="mt-4 space-y-2.5 text-sm">
                  <li className="flex items-center justify-between gap-3">
                    <span className="flex min-w-0 items-center gap-2 font-semibold">
                      <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-[#0A5FCF]" />
                      You keep 75%
                    </span>
                    <span className="font-bold tabular-nums">{fmtRange(keepLow, keepHigh, inr)}</span>
                  </li>
                  <li className="flex items-center justify-between gap-3 text-slate-500">
                    <span className="flex min-w-0 items-center gap-2">
                      <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-[#4FE9D3]" />
                      Upclift fee 25%
                    </span>
                    <span className="font-semibold tabular-nums">{fmtRange(feeLow, feeHigh, inr)}</span>
                  </li>
                </ul>
              </div>

              {/* perforation */}
              <div className="relative -mx-5 my-6 sm:-mx-7" aria-hidden="true">
                <span className="absolute -left-2.5 top-1/2 h-5 w-5 -translate-y-1/2 rounded-full bg-[#0A2150]" />
                <span className="absolute -right-2.5 top-1/2 h-5 w-5 -translate-y-1/2 rounded-full bg-[#0A2150]" />
                <div className="mx-6 border-t-2 border-dashed border-slate-200 sm:mx-8" />
              </div>

              <dl className="grid grid-cols-3 gap-2 text-center sm:gap-3">
                {[
                  { k: "Per day", v: `~${fmt(perDay, inr)}` },
                  { k: "Per week", v: `~${fmt(perWeek, inr)}` },
                  { k: "Per year", v: `~${fmt(perYear, inr)}` },
                ].map((s) => (
                  <div key={s.k} className="min-w-0">
                    <dt className="text-xs font-medium text-slate-500">{s.k}</dt>
                    <dd className="mt-1 truncate text-base font-bold tabular-nums sm:text-lg">{s.v}</dd>
                  </div>
                ))}
              </dl>

              <Link
                href="/signup"
                className="btn-tap group mt-7 inline-flex h-12 w-full items-center justify-center gap-2 rounded-full bg-gradient-to-r from-[#0A5FCF] to-[#2563EB] px-6 text-sm font-semibold text-white shadow-[0_14px_30px_-14px_rgba(31,115,230,0.8)] transition hover:brightness-110 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0A5FCF] sm:text-base"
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
                Based on ~7% engagement across ~8 campaign posts a month, with blended payouts per click, signup, application and hire. Actual earnings vary by niche, engagement and audience quality.
              </p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}