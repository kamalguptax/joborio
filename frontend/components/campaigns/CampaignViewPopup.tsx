"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { BrandLogo, CampaignCreative } from "@/components/campaigns/CampaignMedia";

export type CampaignViewData = {
  id: number;
  title: string;
  status?: string | null;
  brandName: string;
  brandLogoUrl?: string | null;
  creativeUrl?: string | null;
  pricingModel?: string | null;
  promotionType?: string | null;
  /** @deprecated Not shown in the popup; kept for callers that still pass it. */
  nicheLabel?: string | null;
  /** Shown under the tags (same slot as admin campaign cards). */
  description?: string | null;
  countries?: string[] | null;
  budgetSpentUsd?: number | null;
  budgetTotalUsd?: number | null;
  rateUsd?: number | null;
  rateUnit?: string | null;
  /** Creator audience size. Shown only when a number is set. */
  audienceSize?: number | null;
};

export type CampaignViewAction = {
  label: string;
  onClick: () => void;
  variant?: "primary" | "secondary";
  disabled?: boolean;
};

function countryName(code: string): string {
  if (code === "ALL") return "Worldwide";
  try {
    const regionNames = new Intl.DisplayNames(["en"], { type: "region" });
    return regionNames.of(code) ?? code;
  } catch {
    return code;
  }
}

function countryFlag(code: string): string {
  if (code === "ALL") return "🌍";
  if (!/^[A-Z]{2}$/.test(code)) return "🌍";
  return String.fromCodePoint(
    ...[...code].map((ch) => 0x1f1e6 + ch.charCodeAt(0) - 65),
  );
}

function statusTone(status: string): string {
  const s = status.toLowerCase();
  if (s === "active" || s === "running") {
    return "bg-emerald-500/15 text-emerald-300 ring-emerald-500/30";
  }
  if (s === "paused" || s === "pending_review" || s === "pending") {
    return "bg-amber-500/15 text-amber-300 ring-amber-500/30";
  }
  return "bg-zinc-700/40 text-zinc-300 ring-zinc-600/40";
}

/**
 * Campaign view pop-up for creator / publisher — same layout as the admin
 * campaign card (creative, brand, tags, targets, budget bar, actions).
 */
export default function CampaignViewPopup({
  campaign,
  actions = [],
  onClose,
}: {
  campaign: CampaignViewData;
  actions?: CampaignViewAction[];
  onClose: () => void;
}) {
  const [shown, setShown] = useState(false);
  const closeRef = useRef<HTMLButtonElement>(null);
  const titleId = "campaign-view-title";

  useEffect(() => {
    const raf = requestAnimationFrame(() => setShown(true));
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      cancelAnimationFrame(raf);
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [onClose]);

  const status = String(campaign.status ?? "active");
  const spent = Number(campaign.budgetSpentUsd ?? 0);
  const total = Number(campaign.budgetTotalUsd ?? 0);
  const remaining = Math.max(0, total - spent);
  const pct = total > 0 ? Math.min(100, (spent / total) * 100) : 0;
  const countries =
    campaign.countries && campaign.countries.length > 0
      ? campaign.countries.map((c) => String(c).trim().toUpperCase()).filter(Boolean)
      : ["ALL"];
  const chips = [
    `#${campaign.id}`,
    String(campaign.pricingModel ?? "").toUpperCase(),
    String(campaign.promotionType ?? "").replace(/_/g, " "),
  ].filter(Boolean);
  const description = (campaign.description || "").trim();
  const rate = Number(campaign.rateUsd ?? 0);
  const audienceSize = Number(campaign.audienceSize ?? 0);

  const body = (
    <div
      className="fixed inset-0 z-[100] flex items-end justify-center sm:items-center sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
    >
      <button
        type="button"
        aria-label="Close"
        tabIndex={-1}
        onClick={onClose}
        className={`absolute inset-0 cursor-default bg-black/70 backdrop-blur-sm transition-opacity duration-200 ${
          shown ? "opacity-100" : "opacity-0"
        }`}
      />

      <div
        className={`relative flex max-h-[92dvh] w-full max-w-md flex-col overflow-hidden rounded-t-[22px] border border-zinc-800 bg-[#0f1117] shadow-2xl transition duration-200 sm:max-h-[88dvh] sm:rounded-[22px] ${
          shown ? "translate-y-0 opacity-100" : "translate-y-4 opacity-0"
        }`}
      >
        <button
          ref={closeRef}
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="absolute right-3 top-3 z-10 flex h-8 w-8 items-center justify-center rounded-full bg-black/50 text-white transition hover:bg-black/70"
        >
          <X size={16} aria-hidden="true" />
        </button>

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain p-4">
          <CampaignCreative
            src={campaign.creativeUrl}
            alt={`${campaign.title} creative`}
            className="aspect-[16/9] border-zinc-700/60"
          />

          <div className="flex items-start gap-3">
            <BrandLogo
              src={campaign.brandLogoUrl}
              name={campaign.brandName || "Brand"}
              size={44}
              tone="dark"
            />
            <div className="min-w-0 flex-1">
              <div className="flex items-start justify-between gap-2">
                <h2
                  id={titleId}
                  className="break-words font-semibold text-[#aeabe8]"
                >
                  {campaign.title}
                </h2>
                <span
                  className={`shrink-0 rounded-full px-2 py-0.5 text-[10.5px] font-semibold capitalize ring-1 ${statusTone(status)}`}
                >
                  {status.replace(/_/g, " ") || "—"}
                </span>
              </div>
              <p className="truncate text-xs text-zinc-400">
                {campaign.brandName || "Brand"}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {chips.map((chip, i) => (
              <span
                key={`${chip}-${i}`}
                className="rounded-md border border-zinc-800 bg-zinc-950/60 px-2 py-0.5 text-[11px] text-zinc-400"
              >
                {chip}
              </span>
            ))}
          </div>

          {description ? (
            <p className="whitespace-pre-wrap break-words rounded-xl border border-zinc-800 bg-zinc-950/50 px-3 py-2.5 text-[12px] leading-relaxed text-zinc-400">
              {description}
            </p>
          ) : null}

          {rate > 0 ? (
            <p className="text-[12.5px] font-semibold text-[#aeabe8]">
              Earn ${rate.toFixed(rate < 1 ? 4 : 2)}
              {campaign.rateUnit ? ` / ${campaign.rateUnit}` : ""}
            </p>
          ) : null}

          {audienceSize > 0 ? (
            <p className="text-[12.5px] text-zinc-300">
              <span className="text-zinc-500">Audience size</span>{" "}
              <span className="font-semibold tabular-nums">
                {audienceSize.toLocaleString("en-US")}
              </span>
            </p>
          ) : null}

          <p className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-[11.5px] text-zinc-400">
            <span className="text-zinc-500">
              {status === "active" || status === "running"
                ? "Running in:"
                : "Targets:"}
            </span>
            {countries.map((code) => (
              <span
                key={code}
                className="inline-flex items-center gap-1 rounded-md border border-zinc-800 bg-zinc-950/60 px-1.5 py-0.5 text-zinc-300"
              >
                <span aria-hidden="true">{countryFlag(code)}</span>
                {code === "ALL" ? "Worldwide" : countryName(code)}
              </span>
            ))}
          </p>

          <div>
            <div className="mb-1 flex justify-between text-[11px] text-zinc-400">
              <span>
                Budget ${spent.toFixed(2)} / ${total.toFixed(2)}
              </span>
              <span>Left ${remaining.toFixed(2)}</span>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-zinc-800">
              <div
                className={`h-full rounded-full ${
                  pct >= 100
                    ? "bg-red-500"
                    : pct >= 80
                      ? "bg-amber-500"
                      : "bg-emerald-500"
                }`}
                style={{ width: `${pct || 0}%` }}
              />
            </div>
          </div>
        </div>

        {actions.length > 0 ? (
          <div className="flex flex-wrap gap-2 border-t border-zinc-800 bg-[#0c0e13] px-4 py-3">
            {actions.map((action) => (
              <ActionButton key={action.label} action={action} />
            ))}
          </div>
        ) : null}
      </div>
    </div>
  );

  return typeof document === "undefined"
    ? null
    : createPortal(body, document.body);
}

function ActionButton({ action }: { action: CampaignViewAction }) {
  const primary = action.variant === "primary";
  return (
    <button
      type="button"
      disabled={action.disabled}
      onClick={action.onClick}
      className={`rounded-[10px] px-3.5 py-2 text-[12.5px] font-semibold transition disabled:cursor-not-allowed disabled:opacity-50 ${
        primary
          ? "bg-[#5b57d4] text-white hover:bg-[#6c68e0]"
          : "border border-[#34324a] bg-[#1c1b27] text-zinc-100 hover:border-[#4a4870] hover:bg-[#262535]"
      }`}
    >
      {action.label}
    </button>
  );
}

/** Build country list from a program-like record. */
export function campaignTargetCountries(
  program: Record<string, unknown>,
): string[] {
  const list = Array.isArray(program.target_countries)
    ? (program.target_countries as unknown[])
        .map((c) => String(c ?? "").trim().toUpperCase())
        .filter(Boolean)
    : [];
  return list.length > 0 ? Array.from(new Set(list)) : ["ALL"];
}

export function campaignNicheLabel(
  program: Record<string, unknown>,
  nicheNames?: string[],
): string {
  if (nicheNames && nicheNames.length > 0) return nicheNames.join(", ");
  const listing = (program.listing ?? {}) as Record<string, unknown>;
  const brandCat = String(program.brand_category ?? "").trim();
  const listingCat = String(listing.category ?? "").trim();
  return brandCat || listingCat;
}
