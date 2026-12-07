import { useId } from "react";
import type { BlogCategory } from "@/lib/blog";

type Props = {
  category: BlogCategory;
  /** Real photo (from /public). When set it replaces the generated art. */
  image?: string;
  alt?: string;
  className?: string;
};

const PALETTE: Record<BlogCategory, { from: string; to: string; accent: string }> = {
  Creators: { from: "#041b55", to: "#0b5fd0", accent: "#8bb7ec" },
  Brands: { from: "#0b284f", to: "#2a7de1", accent: "#c8dffd" },
  Earnings: { from: "#01306f", to: "#0b5fd0", accent: "#c4dcfb" },
  Guides: { from: "#143a6b", to: "#2a7de1", accent: "#b6e0ff" },
  Platform: { from: "#041b55", to: "#079a92", accent: "#8bb7ec" },
};

/** Generated cover art in the brand colours, one motif per category. No image files needed. */
export default function PostCover({ category, image, alt = "", className = "" }: Props) {
  const uid = useId().replace(/:/g, "");
  const c = PALETTE[category];

  if (image) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={image}
        alt={alt}
        loading="lazy"
        className={`h-full w-full object-cover ${className}`}
      />
    );
  }

  return (
    <svg
      viewBox="0 0 640 360"
      preserveAspectRatio="xMidYMid slice"
      role="img"
      aria-label={alt || `${category} article cover`}
      className={`h-full w-full ${className}`}
    >
      <defs>
        <linearGradient id={`bg-${uid}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={c.from} />
          <stop offset="1" stopColor={c.to} />
        </linearGradient>
        <radialGradient id={`glow-${uid}`} cx="0.82" cy="0.1" r="0.7">
          <stop offset="0" stopColor={c.accent} stopOpacity="0.45" />
          <stop offset="1" stopColor={c.accent} stopOpacity="0" />
        </radialGradient>
        <pattern id={`dots-${uid}`} width="22" height="22" patternUnits="userSpaceOnUse">
          <circle cx="2" cy="2" r="1.2" fill="#fff" fillOpacity="0.16" />
        </pattern>
      </defs>

      <rect width="640" height="360" fill={`url(#bg-${uid})`} />
      <rect width="640" height="360" fill={`url(#dots-${uid})`} />
      <rect width="640" height="360" fill={`url(#glow-${uid})`} />

      {category === "Creators" && (
        <g fill="none" stroke={c.accent} strokeOpacity="0.55">
          <circle cx="470" cy="190" r="48" strokeWidth="2" />
          <circle cx="470" cy="190" r="96" strokeWidth="1.5" strokeOpacity="0.4" />
          <circle cx="470" cy="190" r="150" strokeWidth="1" strokeOpacity="0.25" />
          <circle cx="470" cy="190" r="14" fill="#fff" stroke="none" fillOpacity="0.95" />
          <circle cx="552" cy="120" r="9" fill={c.accent} stroke="none" />
          <circle cx="388" cy="262" r="7" fill="#fff" stroke="none" fillOpacity="0.8" />
          <circle cx="440" cy="82" r="6" fill={c.accent} stroke="none" fillOpacity="0.8" />
        </g>
      )}

      {category === "Brands" && (
        <g>
          {[
            [380, 210, 40],
            [430, 170, 80],
            [480, 130, 120],
            [530, 90, 160],
          ].map(([x, y, h], i) => (
            <rect
              key={i}
              x={x}
              y={y + (160 - h) / 2 + 30}
              width="34"
              height={h}
              rx="9"
              fill={i === 3 ? "#fff" : c.accent}
              fillOpacity={i === 3 ? 0.95 : 0.35 + i * 0.12}
            />
          ))}
        </g>
      )}

      {category === "Earnings" && (
        <g>
          <path
            d="M350 280 C410 270 430 220 470 210 C510 200 520 150 585 90"
            fill="none"
            stroke="#fff"
            strokeWidth="5"
            strokeLinecap="round"
            strokeOpacity="0.95"
          />
          <path
            d="M350 300 C410 292 440 258 480 250 C520 242 540 205 585 160"
            fill="none"
            stroke={c.accent}
            strokeWidth="3"
            strokeLinecap="round"
            strokeOpacity="0.6"
          />
          <circle cx="585" cy="90" r="12" fill="#fff" />
          <circle cx="585" cy="90" r="26" fill="none" stroke="#fff" strokeOpacity="0.4" />
        </g>
      )}

      {category === "Guides" && (
        <g fill="none" strokeLinecap="round" strokeLinejoin="round">
          <path
            d="M360 290 H430 V230 H500 V170 H570 V110"
            stroke="#fff"
            strokeWidth="5"
            strokeOpacity="0.95"
          />
          {[
            [360, 290],
            [430, 230],
            [500, 170],
            [570, 110],
          ].map(([x, y], i) => (
            <circle key={i} cx={x} cy={y} r="11" fill={c.from} stroke={c.accent} strokeWidth="4" />
          ))}
        </g>
      )}

      {category === "Platform" && (
        <g stroke={c.accent} strokeOpacity="0.6" strokeWidth="2">
          <line x1="440" y1="190" x2="540" y2="110" />
          <line x1="440" y1="190" x2="560" y2="250" />
          <line x1="440" y1="190" x2="360" y2="120" />
          <line x1="440" y1="190" x2="370" y2="275" />
          <line x1="540" y1="110" x2="590" y2="190" />
          <circle cx="440" cy="190" r="22" fill="#fff" stroke="none" fillOpacity="0.95" />
          {[
            [540, 110],
            [560, 250],
            [360, 120],
            [370, 275],
            [590, 190],
          ].map(([x, y], i) => (
            <circle key={i} cx={x} cy={y} r="11" fill={c.accent} stroke="none" />
          ))}
        </g>
      )}
    </svg>
  );
}
