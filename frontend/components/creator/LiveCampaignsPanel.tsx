"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { Check, Copy } from "lucide-react";
import {
  BrandLogo,
  CampaignCreative,
  programMedia,
} from "@/components/campaigns/CampaignMedia";
import CampaignViewPopup, {
  campaignTargetCountries,
} from "@/components/campaigns/CampaignViewPopup";
import ShareLinkButton from "@/components/share/ShareLinkButton";
import {
  fetchCreatorCampaigns,
  fetchTrackLink,
  type CreatorCampaignRow,
} from "@/lib/api/creator";
import { formatMoney } from "@/lib/money";
import { CardGridSkeleton } from "@/components/ui/Skeleton";
import { toast } from "@/components/ui/Toast";

type TabId = "all" | "ppc" | "ppr" | "course" | "ppa" | "ppe" | "branding";

const TABS: Array<{ id: TabId; label: string }> = [
  { id: "all", label: "All" },
  { id: "ppc", label: "PPC" },
  { id: "ppr", label: "PPR" },
  { id: "course", label: "Courses" },
  { id: "ppa", label: "PPA" },
  { id: "ppe", label: "PPE" },
  { id: "branding", label: "Branding" },
];

function campaignTab(row: CreatorCampaignRow): TabId[] {
  const p = row.program;
  const pricing = String(p.pricing_model ?? "").toLowerCase();
  const promo = String(p.promotion_type ?? "").toLowerCase();
  const tabs: TabId[] = ["all"];
  if (pricing === "ppc" || pricing === "ppr" || pricing === "ppa" || pricing === "ppe") {
    tabs.push(pricing);
  }
  if (promo === "course") tabs.push("course");
  if (promo === "branding") tabs.push("branding");
  if (promo === "post_promote") tabs.push("ppe");
  return [...new Set(tabs)];
}

function rateUnit(model: string): string {
  if (model === "ppc") return "click";
  if (model === "ppr") return "registration";
  if (model === "ppe") return "engagement";
  return "application";
}

function campaignListingId(program: CreatorCampaignRow["program"]): number {
  const nested = Number(program.listing?.id ?? 0);
  if (nested > 0) return nested;
  return Number((program as { listing_id?: number }).listing_id ?? 0);
}

/** Prefer program rate; fall back to listing rates when program rate is unset. */
function campaignRateUsd(program: CreatorCampaignRow["program"]): number {
  const fromProgram = Number(program.rate_usd ?? 0);
  if (fromProgram > 0) return fromProgram;
  const listing = program.listing as
    | {
        ppc_rate_usd?: string | number | null;
        ppr_rate_usd?: string | number | null;
        ppa_rate_usd?: string | number | null;
      }
    | undefined;
  if (!listing) return fromProgram;
  const model = String(program.pricing_model ?? "ppc").toLowerCase();
  if (model === "ppr") return Number(listing.ppr_rate_usd ?? 0);
  if (model === "ppa") return Number(listing.ppa_rate_usd ?? 0);
  if (model === "ppe") return Number(listing.ppc_rate_usd ?? 0);
  return Number(listing.ppc_rate_usd ?? listing.ppr_rate_usd ?? listing.ppa_rate_usd ?? 0);
}

export default function LiveCampaignsPanel({
  currency = "USD",
  initialTab = "all",
  previewLimit = 6,
  audienceSize = null,
}: {
  currency?: string;
  initialTab?: TabId;
  previewLimit?: number;
  /** Creator audience size. Shown on a campaign only when a number is set. */
  audienceSize?: number | null;
}) {
  const [rows, setRows] = useState<CreatorCampaignRow[]>([]);
  const [tab, setTab] = useState<TabId>(initialTab);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [expanded, setExpanded] = useState(false);
  const [trackUrls, setTrackUrls] = useState<Record<number, string>>({});
  const [copiedId, setCopiedId] = useState<number | null>(null);
  const [viewRow, setViewRow] = useState<CreatorCampaignRow | null>(null);

  useEffect(() => {
    setLoading(true);
    // Dashboard: only campaigns this creator is promoting (opted in).
    fetchCreatorCampaigns()
      .then((data) => {
        setRows(data.filter((row) => row.joined));
        setError(null);
      })
      .catch(() => {
        setRows([]);
        setError("Could not load your campaigns.");
      })
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    setTab(initialTab);
    setExpanded(false);
  }, [initialTab]);

  useEffect(() => {
    let cancelled = false;
    const pairs = rows
      .map((row) => ({
        programId: row.program.id,
        listingId: campaignListingId(row.program),
      }))
      .filter((p) => p.listingId > 0);

    if (pairs.length === 0) {
      setTrackUrls({});
      return;
    }

    Promise.all(
      pairs.map(async ({ programId, listingId }) => {
        try {
          const res = await fetchTrackLink(listingId);
          return [programId, res.tracked_url] as const;
        } catch {
          return null;
        }
      }),
    ).then((results) => {
      if (cancelled) return;
      const next: Record<number, string> = {};
      for (const item of results) {
        if (item) next[item[0]] = item[1];
      }
      setTrackUrls(next);
    });

    return () => {
      cancelled = true;
    };
  }, [rows]);

  const filtered = useMemo(
    () => rows.filter((row) => campaignTab(row).includes(tab)),
    [rows, tab],
  );

  const visible = expanded ? filtered : filtered.slice(0, previewLimit);

  return (
    <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
      {viewRow
        ? (() => {
            const media = programMedia(viewRow.program);
            const prog = viewRow.program as unknown as Record<string, unknown>;
            return (
              <CampaignViewPopup
                campaign={{
                  id: viewRow.program.id,
                  title: viewRow.program.title,
                  status: String(
                    (viewRow.program as { status?: string }).status ?? "active",
                  ),
                  brandName: media.brandName || "Brand",
                  brandLogoUrl: media.logoUrl,
                  creativeUrl: media.creativeUrl,
                  pricingModel: viewRow.program.pricing_model,
                  promotionType: viewRow.program.promotion_type,
                  description: String(prog.description ?? "").trim() || null,
                  countries: campaignTargetCountries(prog),
                  budgetSpentUsd: Number(prog.budget_spent_usd ?? 0),
                  budgetTotalUsd: Number(viewRow.program.budget_total_usd ?? 0),
                  rateUsd: campaignRateUsd(viewRow.program),
                  rateUnit: rateUnit(String(viewRow.program.pricing_model)),
                  audienceSize,
                }}
                onClose={() => setViewRow(null)}
                actions={[
                  {
                    label: "Browse campaigns",
                    onClick: () => {
                      setViewRow(null);
                      window.location.href = "/creator/campaigns";
                    },
                  },
                  {
                    label: "Copy link",
                    variant: "primary",
                    disabled: !trackUrls[viewRow.program.id],
                    onClick: () => {
                      const url = trackUrls[viewRow.program.id] ?? "";
                      if (!url) return;
                      void navigator.clipboard.writeText(url);
                      toast.success("Share link copied.");
                    },
                  },
                ]}
              />
            );
          })()
        : null}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-bold">Your campaigns</h2>
          <p className="mt-1 text-xs text-slate-500">
            Campaigns you are promoting — share links and earn. Browse more under
            Campaigns.
          </p>
        </div>
        <Link
          href="/creator/campaigns"
          className="text-sm font-semibold text-purple-600"
        >
          Browse campaigns →
        </Link>
      </div>

      <div className="mt-4 flex flex-wrap gap-2">
        {TABS.map((item) => {
          const count =
            item.id === "all"
              ? rows.length
              : rows.filter((row) => campaignTab(row).includes(item.id)).length;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setTab(item.id);
                setExpanded(false);
              }}
              className={`rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
                active
                  ? "bg-blue-600 text-white shadow-sm"
                  : "border border-slate-200 bg-slate-50 text-slate-600 hover:border-purple-200"
              }`}
            >
              {item.label}
              <span className={`ml-1.5 ${active ? "text-white/80" : "text-slate-400"}`}>
                {count}
              </span>
            </button>
          );
        })}
      </div>

      {loading ? (
        <CardGridSkeleton count={3} className="mt-6 sm:grid-cols-2 xl:grid-cols-3" />
      ) : error ? (
        <p className="mt-6 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          {error}
        </p>
      ) : filtered.length === 0 ? (
        <p className="mt-6 rounded-xl border border-dashed border-slate-200 px-4 py-8 text-center text-sm text-slate-500">
          {tab === "all"
            ? "You are not promoting any campaigns yet. "
            : `No ${TABS.find((t) => t.id === tab)?.label} campaigns you are promoting. `}
          <Link href="/creator/campaigns" className="font-semibold text-purple-600">
            Open Campaigns to join &amp; promote
          </Link>
        </p>
      ) : (
        <>
          <ul className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {visible.map((row) => {
              const p = row.program;
              const model = String(p.pricing_model).toUpperCase();
              const shareUrl = trackUrls[p.id] ?? "";
              const media = programMedia(p);
              return (
                <li
                  key={p.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => setViewRow(row)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      setViewRow(row);
                    }
                  }}
                  className="flex h-full cursor-pointer flex-col rounded-2xl border border-slate-200 bg-slate-50/80 p-4 transition hover:border-violet-200"
                >
                  <CampaignCreative
                    src={media.creativeUrl}
                    alt={`${p.title} creative`}
                    className="mb-3 aspect-[16/9]"
                  />
                  {media.brandName || media.logoUrl ? (
                    <div className="mb-2 flex items-center gap-2.5">
                      <BrandLogo
                        src={media.logoUrl}
                        name={media.brandName || "Brand"}
                        size={32}
                        tone="light"
                      />
                      <span className="truncate text-xs font-semibold text-slate-500">
                        {media.brandName}
                      </span>
                    </div>
                  ) : null}
                  <h3 className="line-clamp-2 font-bold text-[#2a4570]">{p.title}</h3>
                  <p className="mt-2 text-sm text-slate-500">
                    {model} {formatMoney(campaignRateUsd(p), currency)} /{" "}
                    {rateUnit(String(p.pricing_model))}
                    <span className="ml-1 text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                      offer rate
                    </span>
                  </p>
                  {Number(audienceSize) > 0 ? (
                    <p className="mt-1 text-xs font-semibold text-slate-500">
                      Audience size {Number(audienceSize).toLocaleString("en-US")}
                    </p>
                  ) : null}
                  <div
                    className="mt-auto flex flex-wrap items-center gap-2 pt-4"
                    onClick={(e) => e.stopPropagation()}
                    onKeyDown={(e) => e.stopPropagation()}
                  >
                    <button
                      type="button"
                      onClick={() => setViewRow(row)}
                      className="inline-flex h-8 items-center justify-center rounded-full border border-slate-200 bg-white px-3 text-xs font-bold leading-none text-[#2a4570]"
                    >
                      View more
                    </button>
                    {shareUrl ? (
                      <ShareLinkButton
                        url={shareUrl}
                        title={p.title}
                        className="inline-flex h-8 items-center justify-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 text-xs font-bold leading-none text-[#2a4570]"
                      />
                    ) : null}
                    <button
                      type="button"
                      disabled={!shareUrl}
                      onClick={() => {
                        void navigator.clipboard.writeText(shareUrl);
                        setCopiedId(p.id);
                        setTimeout(() => setCopiedId(null), 2000);
                      }}
                      className="inline-flex h-8 items-center justify-center gap-1 rounded-full bg-[#2a4570] px-3 text-xs font-bold leading-none text-white disabled:opacity-50"
                    >
                      {copiedId === p.id ? (
                        <>
                          <Check size={14} /> Copied
                        </>
                      ) : (
                        <>
                          <Copy size={14} /> Copy link
                        </>
                      )}
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>

          {filtered.length > previewLimit ? (
            <div className="mt-5 flex justify-center">
              <button
                type="button"
                onClick={() => setExpanded((v) => !v)}
                className="rounded-full border border-purple-200 bg-purple-50 px-5 py-2 text-sm font-semibold text-purple-800"
              >
                {expanded
                  ? "Show less"
                  : `View more (${filtered.length - previewLimit} more)`}
              </button>
            </div>
          ) : null}
        </>
      )}
    </section>
  );
}
