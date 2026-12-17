"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { resolveMediaUrl } from "@/lib/mediaUrl";

const ACCEPT = "image/jpeg,image/png,image/webp";

function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  return (parts[0][0] + (parts[1]?.[0] ?? "")).toUpperCase();
}

/** Brand logo with an initials fallback, used on campaign cards everywhere. */
export function BrandLogo({
  src,
  name,
  size = 44,
  tone = "dark",
  className = "",
}: {
  src?: string | null;
  name: string;
  size?: number;
  /** dark = admin panel, light = creator / publisher panels */
  tone?: "dark" | "light";
  className?: string;
}) {
  const url = resolveMediaUrl(src);
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const box = { width: size, height: size };

  if (url && failedUrl !== url) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={url}
        alt={`${name} logo`}
        style={box}
        onError={() => setFailedUrl(url)}
        className={`shrink-0 rounded-xl border border-zinc-500/25 bg-white object-contain p-1 ${className}`}
      />
    );
  }
  return (
    <span
      style={{ ...box, fontSize: Math.max(11, Math.round(size * 0.36)) }}
      aria-hidden
      className={`flex shrink-0 items-center justify-center rounded-xl border font-semibold ${
        tone === "light"
          ? "border-slate-200 bg-slate-100 text-[#2a4570]"
          : "border-[#34324a] bg-[#1c1b27] text-[#aeabe8]"
      } ${className}`}
    >
      {initials(name)}
    </span>
  );
}

/** Campaign creative (banner / ad image) shown on top of a card. Renders nothing without an image. */
export function CampaignCreative({
  src,
  alt,
  className = "",
}: {
  src?: string | null;
  alt: string;
  className?: string;
}) {
  const url = resolveMediaUrl(src);
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  if (!url || failedUrl === url) return null;
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={url}
      alt={alt}
      loading="lazy"
      onError={() => setFailedUrl(url)}
      className={`w-full rounded-lg border border-zinc-500/25 bg-zinc-500/10 object-cover ${className}`}
    />
  );
}

/**
 * Image picker with preview. `value` is the saved image URL, `file` a newly chosen one that is
 * not uploaded yet. The parent decides when to upload.
 */
export function ImagePickerField({
  label,
  hint,
  value,
  file,
  onPick,
  onRemove,
  disabled,
  busy,
  maxMb = 2,
  shape = "square",
}: {
  label: string;
  hint?: string;
  value?: string | null;
  file?: File | null;
  onPick: (file: File) => void;
  onRemove: () => void;
  disabled?: boolean;
  busy?: boolean;
  maxMb?: number;
  shape?: "square" | "wide";
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);
  const preview = useMemo(
    () => (file ? URL.createObjectURL(file) : null),
    [file],
  );

  useEffect(() => {
    return () => {
      if (preview) URL.revokeObjectURL(preview);
    };
  }, [preview]);

  const shown = preview ?? resolveMediaUrl(value);
  const frame = shape === "wide" ? "h-24 w-40" : "h-20 w-20";

  const choose = (f: File | undefined) => {
    if (!f) return;
    if (!/^image\/(jpeg|png|webp)$/.test(f.type)) {
      setError("Choose a JPG, PNG or WebP image.");
      return;
    }
    if (f.size > maxMb * 1024 * 1024) {
      setError(`Image must be ${maxMb} MB or smaller.`);
      return;
    }
    setError(null);
    onPick(f);
  };

  return (
    <div className="sm:col-span-2">
      <p className="mb-1.5 text-[12.5px] font-medium text-zinc-300">{label}</p>
      <div className="flex flex-wrap items-center gap-4 rounded-xl border border-zinc-800 bg-[#0f0e16] p-3">
        <div
          className={`${frame} flex shrink-0 items-center justify-center overflow-hidden rounded-lg border border-dashed border-[#34324a] bg-[#15141e]`}
        >
          {shown ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={shown}
              alt={label}
              className={`h-full w-full ${shape === "wide" ? "object-cover" : "object-contain p-1"}`}
            />
          ) : (
            <span className="px-2 text-center text-[11px] text-zinc-500">
              No image
            </span>
          )}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={disabled || busy}
              onClick={() => inputRef.current?.click()}
              className="rounded-[10px] border border-[#34324a] bg-[#1c1b27] px-3.5 py-2 text-[12.5px] font-semibold text-zinc-100 transition hover:border-[#4a4870] hover:bg-[#262535] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {busy ? "Uploading…" : shown ? "Change image" : "Choose image"}
            </button>
            {shown ? (
              <button
                type="button"
                disabled={disabled || busy}
                onClick={onRemove}
                className="rounded-[10px] px-3 py-2 text-[12.5px] font-semibold text-zinc-400 transition hover:bg-zinc-800 hover:text-zinc-100 disabled:opacity-50"
              >
                Remove
              </button>
            ) : null}
          </div>
          <p className="mt-2 text-[11.5px] text-zinc-500">
            {hint ?? `JPG, PNG or WebP · up to ${maxMb} MB`}
          </p>
          {error ? <p className="mt-1 text-[11.5px] text-red-400">{error}</p> : null}
        </div>
        <input
          ref={inputRef}
          type="file"
          accept={ACCEPT}
          className="hidden"
          onChange={(e) => {
            choose(e.target.files?.[0]);
            e.target.value = "";
          }}
        />
      </div>
    </div>
  );
}

/** Pulls the brand logo / creative out of a campaign row from the creator / publisher API. */
export function programMedia(program: Record<string, unknown>): {
  brandName: string;
  logoUrl: string | null;
  creativeUrl: string | null;
} {
  const employer = (program.employer ?? {}) as Record<string, unknown>;
  const listing = (program.listing ?? {}) as Record<string, unknown>;
  const text = (v: unknown) => (typeof v === "string" ? v.trim() : "");
  return {
    brandName:
      text(program.brand_name) ||
      text(employer.trading_name) ||
      text(employer.company_name) ||
      text(listing.company_name),
    logoUrl:
      text(program.brand_logo_url) ||
      text(employer.logo_url) ||
      null,
    creativeUrl: text(program.creative_url) || null,
  };
}
