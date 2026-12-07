"use client";

import { useId } from "react";

export type CoverTheme = {
  id: string;
  label: string;
  bg: string;
  blob: string;
  dot: string;
  dotOpacity: number;
  text: string;
  sub: string;
  pill: string;
  pillText: string;
};

/** Colour themes of the default cover. ids must match the API (CoverPresets.php). */
export const COVER_THEMES: CoverTheme[] = [
  { id: "sky", label: "Sky", bg: "#f8ede0", blob: "#b2d1de", dot: "#ffffff", dotOpacity: 0.95, text: "#111827", sub: "#1f2937", pill: "#ffffff", pillText: "#111827" },
  { id: "blush", label: "Blush", bg: "#fdeff0", blob: "#f5b5c2", dot: "#ffffff", dotOpacity: 0.95, text: "#0a1f3b", sub: "#17345b", pill: "#ffffff", pillText: "#0a1f3b" },
  { id: "mint", label: "Mint", bg: "#eaf6ee", blob: "#a9dbc0", dot: "#ffffff", dotOpacity: 0.95, text: "#052e1c", sub: "#14532d", pill: "#ffffff", pillText: "#052e1c" },
  { id: "lavender", label: "Lavender", bg: "#ecf2fb", blob: "#b2ccee", dot: "#ffffff", dotOpacity: 0.95, text: "#041b55", sub: "#1d5195", pill: "#ffffff", pillText: "#041b55" },
  { id: "peach", label: "Peach", bg: "#fff1e2", blob: "#f7c59b", dot: "#ffffff", dotOpacity: 0.95, text: "#3a1a05", sub: "#5c2e0c", pill: "#ffffff", pillText: "#3a1a05" },
  { id: "midnight", label: "Midnight", bg: "#152335", blob: "#315a90", dot: "#ffffff", dotOpacity: 0.16, text: "#ffffff", sub: "#d3e0f0", pill: "#ffffff", pillText: "#152335" },
];

export const DEFAULT_COVER_THEME = "sky";

/** The theme id inside a saved cover URL (".../media/covers/<id>/..."), or null for a custom upload. */
export function coverThemeFromUrl(url: string | null | undefined): string | null {
  const m = url?.match(/\/media\/covers\/([a-z0-9_-]+)/i);
  return m ? m[1].toLowerCase() : null;
}

/** The default cover: the user's own name and @handle on a coloured background. Fills its parent. */
export default function CoverBanner({
  themeId,
  name,
  handle,
  className = "absolute inset-0 h-full w-full",
}: {
  themeId: string;
  name: string;
  handle?: string;
  className?: string;
}) {
  const uid = useId().replace(/:/g, "");
  const t = COVER_THEMES.find((x) => x.id === themeId) ?? COVER_THEMES[0];

  let shown = name.trim() || "Your Name Here";
  if (shown.length > 28) shown = `${shown.slice(0, 27)}…`;
  const size = Math.round(Math.max(36, Math.min(72, (72 * 14) / Math.max(shown.length, 14))));
  const cleanHandle = (handle ?? "").trim().replace(/^@/, "");
  const label = cleanHandle ? `@${cleanHandle.length > 24 ? `${cleanHandle.slice(0, 23)}…` : cleanHandle}` : "";
  const pillW = Math.max(150, 56 + label.length * 16);

  return (
    <svg
      viewBox="0 0 1500 400"
      preserveAspectRatio="xMidYMid slice"
      className={className}
      fontFamily="'DM Sans','Inter','Segoe UI',Arial,sans-serif"
      role="img"
      aria-label={`${shown} cover`}
    >
      <defs>
        <pattern id={`dots-${uid}`} width="22" height="22" patternUnits="userSpaceOnUse">
          <circle cx="4" cy="4" r="2.3" fill={t.dot} fillOpacity={t.dotOpacity} />
        </pattern>
      </defs>
      <rect width="1500" height="400" fill={t.bg} />
      <rect x="0" y="0" width="560" height="270" fill={`url(#dots-${uid})`} />
      <circle cx="14" cy="8" r="112" fill={t.blob} />
      <g fill={t.blob} stroke={t.blob} strokeLinecap="round" strokeLinejoin="round">
        <circle cx="395" cy="150" r="42" stroke="none" />
        <circle cx="345" cy="305" r="112" stroke="none" />
        <circle cx="545" cy="262" r="40" stroke="none" />
        <path d="M395 150 L350 250" strokeWidth="40" fill="none" />
        <path d="M395 300 L545 262" strokeWidth="44" fill="none" />
      </g>
      <ellipse cx="960" cy="390" rx="340" ry="380" fill={t.blob} />
      <path d="M1230 250 C 1300 215, 1340 200, 1400 205" stroke={t.blob} strokeWidth="80" strokeLinecap="round" fill="none" />
      <circle cx="1480" cy="190" r="125" fill={t.blob} />
      <text x="960" y="185" textAnchor="middle" fontSize={size} fontWeight="700" fill={t.text}>
        {shown}
      </text>
      <text x="960" y="232" textAnchor="middle" fontSize="30" fontWeight="600" fill={t.sub}>
        Creator
      </text>
      {label ? (
        <>
          <rect x={960 - pillW / 2} y="276" width={pillW} height="56" rx="28" fill={t.pill} />
          <text x="960" y="312" textAnchor="middle" fontSize="26" fontWeight="600" fill={t.pillText}>
            {label}
          </text>
        </>
      ) : null}
    </svg>
  );
}
