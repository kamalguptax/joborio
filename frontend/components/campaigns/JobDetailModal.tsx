"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import {
  Briefcase,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  ExternalLink,
  Info,
  Link2,
  ListChecks,
  Megaphone,
  MapPin,
  ShieldAlert,
  Target,
  Wallet,
  X,
} from "lucide-react";
import ShareLinkButton from "@/components/share/ShareLinkButton";
import JobDescription from "@/components/jobs/JobDescription";

export type DetailSectionTone = "default" | "info" | "warn";

export type DetailSection = {
  title: string;
  /** Picks the icon + colour of the card. */
  kind?: "highlights" | "promote" | "audience" | "rules" | "avoid" | "notes";
  tone?: DetailSectionTone;
  /** Short bullet points. */
  items?: string[];
  /** Label / value rows. */
  pairs?: Array<{ label: string; value: string }>;
  /** Free text (line breaks are kept). */
  text?: string;
  link?: { label: string; url: string };
};

export type JobDetail = {
  title: string;
  /** Small pills at the top (e.g. "Job", "Full-time", "PPC"). */
  badges: string[];
  company?: string;
  location?: string;
  posted?: string;
  /** e.g. "$0.01" and "per click". */
  rate: string;
  rateUnit: string;
  /** Extra facts shown as tiles (salary, experience…). Empty values are skipped. */
  facts?: Array<{ label: string; value?: string | null }>;
  description?: string;
  /** Rich version of the description (preferred when present). */
  descriptionHtml?: string;
  /** Extra cards under the description (guidelines, audience, rules…). */
  sections?: DetailSection[];
  /** The link the creator shares. Empty while it is still being prepared. */
  shareUrl: string;
  /** Called when the creator copies or shares the link. */
  onShare?: () => void;
};

type Props = {
  detail: JobDetail;
  onClose: () => void;
};

const SECTION_STYLE: Record<
  NonNullable<DetailSection["kind"]>,
  { icon: ReactNode; chip: string }
> = {
  highlights: {
    icon: <CheckCircle2 size={16} aria-hidden="true" />,
    chip: "bg-emerald-50 text-emerald-600",
  },
  promote: {
    icon: <Megaphone size={16} aria-hidden="true" />,
    chip: "bg-violet-50 text-violet-600",
  },
  audience: {
    icon: <Target size={16} aria-hidden="true" />,
    chip: "bg-sky-50 text-sky-600",
  },
  rules: {
    icon: <ListChecks size={16} aria-hidden="true" />,
    chip: "bg-amber-50 text-amber-600",
  },
  avoid: {
    icon: <ShieldAlert size={16} aria-hidden="true" />,
    chip: "bg-rose-50 text-rose-600",
  },
  notes: {
    icon: <Info size={16} aria-hidden="true" />,
    chip: "bg-slate-100 text-slate-600",
  },
};

/** Pop-up with the full details of a job / campaign and its share link. */
export default function JobDetailModal({ detail, onClose }: Props) {
  const [shown, setShown] = useState(false);
  const [copied, setCopied] = useState(false);
  const closeRef = useRef<HTMLButtonElement>(null);
  const titleId = "job-detail-title";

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

  const copyLink = async () => {
    if (!detail.shareUrl) return;
    detail.onShare?.();
    try {
      await navigator.clipboard.writeText(detail.shareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      /* clipboard blocked */
    }
  };

  const facts = (detail.facts ?? []).filter((f) => f.value && String(f.value).trim());
  const description = (detail.description ?? "").trim();
  const descriptionHtml = (detail.descriptionHtml ?? "").trim();
  const sections = (detail.sections ?? []).filter(
    (s) =>
      (s.items && s.items.length > 0) ||
      (s.pairs && s.pairs.length > 0) ||
      (s.text && s.text.trim()) ||
      s.link,
  );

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
        className={`absolute inset-0 cursor-default bg-slate-900/55 backdrop-blur-sm transition-opacity duration-200 ${
          shown ? "opacity-100" : "opacity-0"
        }`}
      />

      <div
        className={`relative flex max-h-[92dvh] w-full max-w-2xl flex-col overflow-hidden rounded-t-[28px] bg-white shadow-2xl ring-1 ring-black/5 transition duration-200 sm:max-h-[88dvh] sm:rounded-[28px] ${
          shown ? "translate-y-0 opacity-100" : "translate-y-4 opacity-0"
        }`}
      >
        {/* Header */}
        <div className="relative shrink-0 bg-gradient-to-br from-violet-800 via-violet-600 to-sky-500 px-5 pb-6 pt-5 text-white sm:px-7 sm:pt-6">
          <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-white/40 sm:hidden" aria-hidden="true" />
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="absolute right-4 top-4 flex h-9 w-9 items-center justify-center rounded-full bg-white/15 text-white transition hover:bg-white/25 sm:right-5 sm:top-5"
          >
            <X size={18} aria-hidden="true" />
          </button>

          {detail.badges.length > 0 ? (
            <div className="flex flex-wrap gap-2 pr-12">
              {detail.badges.map((b) => (
                <span
                  key={b}
                  className="rounded-full bg-white/15 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-white ring-1 ring-white/25"
                >
                  {b}
                </span>
              ))}
            </div>
          ) : null}

          <h2
            id={titleId}
            className="mt-3 break-words pr-12 text-xl font-bold leading-snug sm:text-2xl"
          >
            {detail.title}
          </h2>

          {detail.company || detail.location ? (
            <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5 text-sm text-white/85">
              {detail.company ? (
                <span className="inline-flex items-center gap-1.5">
                  <Briefcase size={14} aria-hidden="true" className="text-white/60" />
                  {detail.company}
                </span>
              ) : null}
              {detail.location ? (
                <span className="inline-flex items-center gap-1.5">
                  <MapPin size={14} aria-hidden="true" className="text-white/60" />
                  {detail.location}
                </span>
              ) : null}
            </div>
          ) : null}

          <div className="mt-5 inline-flex items-center gap-3 rounded-2xl bg-white px-4 py-2.5 text-slate-900 shadow-lg shadow-violet-900/20">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-violet-50 text-violet-600">
              <Wallet size={18} aria-hidden="true" />
            </span>
            <span className="leading-tight">
              <span className="block text-[10px] font-bold uppercase tracking-wide text-slate-400">
                You earn
              </span>
              <span className="text-lg font-extrabold text-violet-700">{detail.rate}</span>
              <span className="ml-1 text-xs font-semibold text-slate-500">{detail.rateUnit}</span>
            </span>
          </div>
        </div>

        {/* Scrollable body */}
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain bg-slate-50/70 px-5 py-5 sm:px-7">
          {detail.posted || facts.length > 0 ? (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {detail.posted ? (
                <Tile icon={<Clock size={13} aria-hidden="true" />} label="Posted">
                  {detail.posted}
                </Tile>
              ) : null}
              {facts.map((f) => (
                <Tile key={f.label} label={f.label}>
                  {f.value}
                </Tile>
              ))}
            </div>
          ) : null}

          <Card title="About this opportunity" chip="bg-violet-50 text-violet-600" icon={<Info size={16} aria-hidden="true" />}>
            {description || descriptionHtml ? (
              <JobDescription html={descriptionHtml} text={description} hideLabel flat />
            ) : (
              <p className="text-sm text-slate-400">No description added for this one.</p>
            )}
          </Card>

          {sections.map((s) => {
            const style = SECTION_STYLE[s.kind ?? "notes"];
            return (
              <Card
                key={s.title}
                title={s.title}
                chip={style.chip}
                icon={style.icon}
                tone={s.tone}
              >
                {s.text && s.text.trim() ? (
                  <p className="whitespace-pre-line break-words text-sm leading-relaxed text-slate-600">
                    {s.text.trim()}
                  </p>
                ) : null}
                {s.items && s.items.length > 0 ? (
                  <ul className="space-y-2">
                    {s.items.map((item, i) => (
                      <li
                        key={`${i}-${item}`}
                        className="flex gap-2.5 break-words text-sm leading-relaxed text-slate-600"
                      >
                        <span
                          className={`mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full ${
                            s.tone === "warn" ? "bg-rose-400" : "bg-violet-400"
                          }`}
                          aria-hidden="true"
                        />
                        <span className="min-w-0">{item}</span>
                      </li>
                    ))}
                  </ul>
                ) : null}
                {s.pairs && s.pairs.length > 0 ? (
                  <dl className="grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-2">
                    {s.pairs.map((p) => (
                      <div key={p.label} className="min-w-0">
                        <dt className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                          {p.label}
                        </dt>
                        <dd className="mt-0.5 break-words text-sm font-medium text-slate-700">
                          {p.value}
                        </dd>
                      </div>
                    ))}
                  </dl>
                ) : null}
                {s.link ? (
                  <a
                    href={s.link.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-violet-50 px-3 py-1.5 text-xs font-bold text-violet-700 transition hover:bg-violet-100"
                  >
                    <ExternalLink size={13} aria-hidden="true" />
                    {s.link.label}
                  </a>
                ) : null}
              </Card>
            );
          })}
        </div>

        {/* Share footer */}
        <div className="shrink-0 border-t border-slate-200 bg-white px-5 py-4 sm:px-7">
          <p className="flex items-center gap-1.5 text-xs font-semibold text-slate-500">
            <Link2 size={13} aria-hidden="true" />
            Your share link
          </p>
          <div className="mt-2 flex min-w-0 items-center gap-2 overflow-hidden rounded-xl border border-slate-200 bg-slate-50 py-1.5 pl-3 pr-1.5">
            <span className="min-w-0 flex-1 truncate text-xs text-slate-600">
              {detail.shareUrl || "Preparing your link…"}
            </span>
            <button
              type="button"
              onClick={() => void copyLink()}
              disabled={!detail.shareUrl}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-[#2a4570] px-3 py-1.5 text-xs font-bold text-white transition hover:bg-[#1f3556] disabled:opacity-50"
            >
              {copied ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
              {copied ? "Copied" : "Copy"}
            </button>
          </div>
          <div className="mt-3 flex gap-2">
            {detail.shareUrl ? (
              <ShareLinkButton
                url={detail.shareUrl}
                title={detail.title}
                urlOnly
                placement="top"
                wrapperClassName="flex-1"
                onShare={detail.onShare}
                className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-violet-600 px-4 text-sm font-semibold text-white shadow-sm transition hover:bg-violet-700"
              />
            ) : null}
            <button
              type="button"
              onClick={onClose}
              className="inline-flex h-10 items-center justify-center rounded-xl border border-slate-200 bg-white px-5 text-sm font-semibold text-slate-700 transition hover:border-violet-200 hover:text-violet-700"
            >
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  );

  // Portal so the pop-up is never clipped by the dashboard layout.
  return typeof document === "undefined" ? null : createPortal(body, document.body);
}

function Card({
  title,
  icon,
  chip,
  tone,
  children,
}: {
  title: string;
  icon: ReactNode;
  chip: string;
  tone?: DetailSectionTone;
  children: ReactNode;
}) {
  const border =
    tone === "warn"
      ? "border-rose-100 bg-rose-50/40"
      : tone === "info"
        ? "border-sky-100 bg-sky-50/40"
        : "border-slate-200/80 bg-white";
  return (
    <section className={`rounded-2xl border p-4 shadow-sm sm:p-5 ${border}`}>
      <h3 className="mb-3 flex items-center gap-2.5 text-sm font-bold text-[#041b55]">
        <span className={`flex h-7 w-7 items-center justify-center rounded-lg ${chip}`}>{icon}</span>
        {title}
      </h3>
      {children}
    </section>
  );
}

function Tile({
  icon,
  label,
  children,
}: {
  icon?: ReactNode;
  label: string;
  children: ReactNode;
}) {
  return (
    <div className="rounded-2xl border border-slate-200/80 bg-white px-4 py-3 shadow-sm">
      <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
        {icon}
        {label}
      </p>
      <p className="mt-1 break-words text-sm font-semibold text-[#041b55]">{children}</p>
    </div>
  );
}
