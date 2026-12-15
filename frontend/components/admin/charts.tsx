"use client";

import { useId, useState } from "react";

/* ───────────────────────── shared look ───────────────────────── */

export const CLICK_COLOR = "#8785d6";
export const CONV_COLOR = "#3ee08f";
export const WARN_COLOR = "#f2c94c";
export const BAD_COLOR = "#e5484d";

/** Card shell used by every chart block on the dashboard. */
export const CHART_CARD =
  "rounded-2xl border border-[#2a2839] bg-gradient-to-br from-[#16151f] to-[#1a1926] p-4 sm:p-5";

export const CHART_TITLE =
  "font-[family-name:var(--font-admin-display)] text-[15px] font-semibold text-[#f4f3fa]";

const fmtNum = (n: number) => Number(n || 0).toLocaleString();

export type ChartPoint = {
  date: string;
  label: string;
  [key: string]: string | number;
};

export type ChartSeries = {
  key: string;
  name: string;
  color: string;
  /** "left" (default) or "right" y axis */
  axis?: "left" | "right";
  format?: (v: number) => string;
};

function niceMax(v: number, steps: number) {
  const x = Math.max(v, 1) / steps;
  const p = 10 ** Math.floor(Math.log10(x));
  const m = x / p;
  const s = (m <= 1 ? 1 : m <= 2 ? 2 : m <= 5 ? 5 : 10) * p;
  return Math.max(1, s) * steps;
}

function tickIndexes(n: number, count = 7): number[] {
  if (n <= 1) return [0];
  const out: number[] = [];
  for (let i = 0; i < count; i++) {
    out.push(Math.round((i / (count - 1)) * (n - 1)));
  }
  return [...new Set(out)];
}

/** Smooth (monotone-ish) path through points. */
function smoothPath(pts: Array<[number, number]>) {
  if (pts.length === 0) return "";
  if (pts.length === 1) return `M${pts[0][0]},${pts[0][1]}`;
  let d = `M${pts[0][0].toFixed(1)},${pts[0][1].toFixed(1)}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const [x0, y0] = pts[i];
    const [x1, y1] = pts[i + 1];
    const cx = (x0 + x1) / 2;
    d += ` C${cx.toFixed(1)},${y0.toFixed(1)} ${cx.toFixed(1)},${y1.toFixed(1)} ${x1.toFixed(1)},${y1.toFixed(1)}`;
  }
  return d;
}

/* ───────────────────────── line / area chart ───────────────────────── */

/**
 * One chart used everywhere: smooth lines, gradient area, dotted grid,
 * dual y axes (optional) and hover tooltip.
 */
export function AdminLineChart({
  points,
  series,
  height = 300,
  emptyText = "No activity in this range yet",
}: {
  points: ChartPoint[];
  series: ChartSeries[];
  height?: number;
  emptyText?: string;
}) {
  const uid = useId().replace(/:/g, "");
  const [hover, setHover] = useState<number | null>(null);

  const W = 760;
  const H = Math.round((height / 300) * 280);
  const hasRight = series.some((s) => s.axis === "right");
  const pl = 52;
  const pr = hasRight ? 52 : 16;
  const pt = 16;
  const pb = 28;
  const n = points.length;

  const maxFor = (axis: "left" | "right") =>
    niceMax(
      Math.max(
        1,
        ...series
          .filter((s) => (s.axis ?? "left") === axis)
          .flatMap((s) => points.map((p) => Number(p[s.key] ?? 0))),
      ),
      4,
    );
  const maxL = maxFor("left");
  const maxR = hasRight ? maxFor("right") : maxL;

  const X = (i: number) =>
    pl + (n > 1 ? (i / (n - 1)) * (W - pl - pr) : 0.5 * (W - pl - pr));
  const Y = (v: number, axis: "left" | "right") =>
    H - pb - (v / (axis === "right" ? maxR : maxL)) * (H - pb - pt);

  const leftColor = series.find((s) => (s.axis ?? "left") === "left")?.color;
  const rightColor = series.find((s) => s.axis === "right")?.color;

  const hasSignal = points.some((p) =>
    series.some((s) => Number(p[s.key] ?? 0) > 0),
  );
  const active = hover != null && points[hover] ? hover : null;
  const tip = active != null ? points[active] : null;
  const tipLeftPct =
    active != null ? Math.min(80, Math.max(10, (X(active) / W) * 100)) : 0;

  return (
    <div className="relative w-full" onMouseLeave={() => setHover(null)}>
      <svg
        className="block h-auto w-full"
        style={{ minHeight: Math.min(height, 220) }}
        viewBox={`0 0 ${W} ${H}`}
        role="img"
      >
        <defs>
          {series.map((s) => (
            <linearGradient
              key={s.key}
              id={`${uid}-${s.key}`}
              x1="0"
              y1="0"
              x2="0"
              y2="1"
            >
              <stop offset="0%" stopColor={s.color} stopOpacity="0.28" />
              <stop offset="100%" stopColor={s.color} stopOpacity="0" />
            </linearGradient>
          ))}
        </defs>

        {[0, 1, 2, 3, 4].map((i) => {
          const y = H - pb - (i / 4) * (H - pb - pt);
          return (
            <g key={i}>
              <line
                x1={pl}
                x2={W - pr}
                y1={y}
                y2={y}
                stroke="#2a2839"
                strokeDasharray={i === 0 ? undefined : "3 5"}
              />
              <text
                x={pl - 8}
                y={y + 3.5}
                textAnchor="end"
                fill={leftColor && hasRight ? "#b4b2c6" : "#b4b2c6"}
                fontSize="11"
              >
                {fmtNum(Math.round((maxL * i) / 4))}
              </text>
              {hasRight ? (
                <text
                  x={W - pr + 8}
                  y={y + 3.5}
                  fill={rightColor}
                  fontSize="11"
                >
                  {fmtNum(Math.round((maxR * i) / 4))}
                </text>
              ) : null}
            </g>
          );
        })}

        {series.map((s) => {
          const axis = s.axis ?? "left";
          const xy: Array<[number, number]> = points.map((p, i) => [
            X(i),
            Y(Number(p[s.key] ?? 0), axis),
          ]);
          const line = smoothPath(xy);
          return (
            <g key={s.key}>
              {n > 1 ? (
                <path
                  d={`${line} L${X(n - 1).toFixed(1)},${H - pb} L${X(0).toFixed(1)},${H - pb} Z`}
                  fill={`url(#${uid}-${s.key})`}
                />
              ) : null}
              <path
                d={line}
                fill="none"
                stroke={s.color}
                strokeWidth="2.4"
                strokeLinejoin="round"
                strokeLinecap="round"
              />
            </g>
          );
        })}

        {active != null ? (
          <line
            x1={X(active)}
            x2={X(active)}
            y1={pt}
            y2={H - pb}
            stroke="#b4b2c6"
            strokeDasharray="3 3"
            opacity={0.5}
          />
        ) : null}

        {series.map((s) =>
          points.map((p, i) => {
            const isActive = active === i;
            // only draw dots when hovered, or when the series is short
            if (!isActive && n > 31) return null;
            return (
              <circle
                key={`${s.key}-${p.date}`}
                cx={X(i)}
                cy={Y(Number(p[s.key] ?? 0), s.axis ?? "left")}
                r={isActive ? 5 : 2.6}
                fill={s.color}
                stroke="#15141e"
                strokeWidth={isActive ? 2 : 1}
                opacity={active == null || isActive ? 1 : 0.4}
              />
            );
          }),
        )}

        {tickIndexes(n, 7)
          .filter((i) => points[i])
          .map((i) => (
            <text
              key={i}
              x={X(i)}
              y={H - 8}
              textAnchor={
                i === 0 && n > 1 ? "start" : i === n - 1 && n > 1 ? "end" : "middle"
              }
              fill="#b4b2c6"
              fontSize="11"
            >
              {points[i].label}
            </text>
          ))}

        {points.map((p, i) => {
          const left = n > 1 ? X(Math.max(0, i - 0.5)) : pl;
          const right = n > 1 ? X(Math.min(n - 1, i + 0.5)) : W - pr;
          return (
            <rect
              key={`hit-${p.date}`}
              x={left}
              y={pt}
              width={Math.max(8, right - left)}
              height={H - pb - pt}
              fill="transparent"
              onMouseEnter={() => setHover(i)}
              onFocus={() => setHover(i)}
              style={{ cursor: "crosshair" }}
            />
          );
        })}
      </svg>

      {tip ? (
        <div
          className="pointer-events-none absolute top-2 z-10 min-w-[140px] rounded-lg border border-[#34324a] bg-[#1c1b27]/95 px-3 py-2 shadow-lg backdrop-blur-sm"
          style={{ left: `${tipLeftPct}%`, transform: "translateX(-50%)" }}
        >
          <p className="text-[11px] font-medium text-[#b4b2c6]">{tip.label}</p>
          {series.map((s) => (
            <p
              key={s.key}
              className="mt-1 flex items-center justify-between gap-4 text-[12.5px] tabular-nums text-[#f4f3fa]"
            >
              <span className="inline-flex items-center gap-1.5">
                <i
                  className="inline-block h-2 w-2 rounded-full"
                  style={{ background: s.color }}
                />
                {s.name}
              </span>
              <strong>
                {(s.format ?? fmtNum)(Number(tip[s.key] ?? 0))}
              </strong>
            </p>
          ))}
        </div>
      ) : null}

      {!hasSignal ? (
        <p className="pointer-events-none absolute inset-0 flex items-center justify-center text-[13px] text-[#8e8ca3]">
          {emptyText}
        </p>
      ) : null}
    </div>
  );
}

/** Legend row matching the chart colours. */
export function ChartLegend({
  items,
}: {
  items: Array<{ name: string; color: string }>;
}) {
  return (
    <span className="flex flex-wrap gap-3 text-[12px] font-normal text-[#b4b2c6]">
      {items.map((it) => (
        <span key={it.name} className="inline-flex items-center gap-1.5">
          <b
            className="inline-block h-2 w-2 rounded-full"
            style={{ background: it.color }}
          />
          {it.name}
        </span>
      ))}
    </span>
  );
}

/* ───────────────────────── horizontal bars ───────────────────────── */

export function AdminBarList({
  rows,
  format = (v) => String(v),
  color = "#6664a8",
}: {
  rows: Array<[string, number]>;
  format?: (v: number) => string;
  color?: string;
}) {
  const max = Math.max(...rows.map((r) => r[1]), 1);
  if (rows.length === 0) {
    return <p className="text-[13px] text-[#8e8ca3]">No data in this range.</p>;
  }
  return (
    <div className="flex flex-col gap-3">
      {rows.map(([label, value]) => (
        <div key={label} className="flex items-center gap-3">
          <span
            className="w-24 shrink-0 truncate text-[13px] text-[#b4b2c6]"
            title={label}
          >
            {label}
          </span>
          <span className="h-2.5 flex-1 overflow-hidden rounded-full bg-[#232231]">
            <i
              className="block h-full rounded-full"
              style={{
                width: `${Math.max(1.5, (value / max) * 100)}%`,
                background: `linear-gradient(90deg, ${color}, #aeabe8)`,
              }}
            />
          </span>
          <span className="w-[76px] shrink-0 text-right text-[12.5px] tabular-nums text-[#f4f3fa]">
            {format(value)}
          </span>
        </div>
      ))}
    </div>
  );
}

/* ───────────────────────── stacked share bar ───────────────────────── */

export function AdminStackBar({
  parts,
}: {
  parts: Array<{ label: string; value: number; color: string }>;
}) {
  const total = Math.max(
    1,
    parts.reduce((s, p) => s + p.value, 0),
  );
  return (
    <>
      <div className="mb-3 flex h-3 gap-0.5 overflow-hidden rounded-full bg-[#232231]">
        {parts.map((p) => (
          <i
            key={p.label}
            className="block min-w-[2px]"
            style={{ width: `${(p.value / total) * 100}%`, background: p.color }}
            title={`${p.label} ${p.value}`}
          />
        ))}
      </div>
      <div className="flex flex-wrap gap-x-4 gap-y-1.5 text-[12.5px] text-[#b4b2c6]">
        {parts.map((p) => (
          <span key={p.label} className="inline-flex items-center gap-1.5">
            <b
              className="inline-block h-2 w-2 rounded-full"
              style={{ background: p.color }}
            />
            {p.label}
          </span>
        ))}
      </div>
    </>
  );
}

/* ───────────────────────── gauge ───────────────────────── */

export function AdminGauge({
  value,
  label,
  color = CONV_COLOR,
}: {
  value: number;
  label: string;
  color?: string;
}) {
  const pct = Math.max(0, Math.min(100, Number(value) || 0));
  return (
    <svg viewBox="0 0 200 116" className="mx-auto w-full max-w-[280px]" aria-hidden>
      {Array.from({ length: 31 }, (_, i) => (
        <line
          key={i}
          x1="8"
          y1="100"
          x2="32"
          y2="100"
          strokeWidth="3"
          strokeLinecap="round"
          stroke={(i / 30) * 100 <= pct ? color : "#2a2839"}
          transform={`rotate(${i * 6} 100 100)`}
        />
      ))}
      <text
        x="100"
        y="88"
        textAnchor="middle"
        fontSize="30"
        fontWeight="600"
        fill="#f4f3fa"
      >
        {pct}
      </text>
      <text x="100" y="106" textAnchor="middle" fontSize="11" fill="#b4b2c6">
        {label}
      </text>
    </svg>
  );
}

/* ───────────────────────── sparkline (KPI cards) ───────────────────────── */

/** Tiny version of AdminLineChart for stat cards: same smooth line + gradient. */
export function AdminSparkline({
  values,
  color = CLICK_COLOR,
  height = 44,
}: {
  values: number[];
  color?: string;
  height?: number;
}) {
  const uid = useId().replace(/:/g, "");
  const W = 200;
  const H = 44;
  const pad = 3;
  const n = values.length;
  const max = Math.max(1, ...values);
  const X = (i: number) => (n > 1 ? (i / (n - 1)) * W : W / 2);
  const Y = (v: number) => H - pad - (v / max) * (H - pad * 2);
  const xy: Array<[number, number]> = values.map((v, i) => [X(i), Y(v)]);
  const line = smoothPath(xy);
  const flat = n === 0 || values.every((v) => v === 0);
  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      preserveAspectRatio="none"
      className="block w-full"
      style={{ height }}
      aria-hidden
    >
      <defs>
        <linearGradient id={`${uid}-sp`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.32" />
          <stop offset="100%" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      {flat ? (
        <line
          x1="0"
          x2={W}
          y1={H - pad}
          y2={H - pad}
          stroke={color}
          strokeOpacity="0.35"
          strokeWidth="1.5"
          strokeDasharray="3 4"
          vectorEffect="non-scaling-stroke"
        />
      ) : (
        <>
          <path d={`${line} L${W},${H} L0,${H} Z`} fill={`url(#${uid}-sp)`} />
          <path
            d={line}
            fill="none"
            stroke={color}
            strokeWidth="2"
            strokeLinejoin="round"
            strokeLinecap="round"
            vectorEffect="non-scaling-stroke"
          />
        </>
      )}
    </svg>
  );
}
