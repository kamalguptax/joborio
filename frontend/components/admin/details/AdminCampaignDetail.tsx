"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import { SkeletonText } from "@/components/ui/Skeleton";
import {
  adminActivateProgram,
  adminExportProgramLeads,
  adminGetProgram,
  adminPauseProgram,
  type AdminProgramStats,
} from "@/lib/api/admin";
import { fetchNiches } from "@/lib/api/creator";
import type { Niche } from "@/lib/api/types";
import { formatMoney } from "@/lib/money";
import { resolveMediaUrl } from "@/lib/mediaUrl";
import { toast } from "@/components/ui/Toast";
import { adminPath } from "@/lib/adminNav";
import {
  AdminDrawerActions,
  AdminDrawerKpis,
  AdminPill,
} from "@/components/admin/AdminDetailDrawer";
import { AdminButton } from "@/components/admin/admin-ui";
import {
  BrandLogo,
  CampaignCreative,
} from "@/components/campaigns/CampaignMedia";

type Rec = Record<string, unknown>;

function money(n?: number | null, digits = 2) {
  return formatMoney(Number(n) || 0, null, digits);
}

function rec(v: unknown): Rec {
  return v && typeof v === "object" && !Array.isArray(v) ? (v as Rec) : {};
}

function text(v: unknown): string {
  if (v === null || v === undefined) return "";
  if (typeof v === "string") return v.trim();
  if (typeof v === "number" || typeof v === "boolean") return String(v);
  return "";
}

function pretty(key: string) {
  const t = key.replace(/[_-]+/g, " ").trim();
  return t.charAt(0).toUpperCase() + t.slice(1);
}

function fmtDate(v: unknown, withTime = false): string {
  const raw = text(v);
  if (!raw) return "";
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return raw;
  return d.toLocaleString(undefined, {
    day: "2-digit",
    month: "short",
    year: "numeric",
    ...(withTime ? { hour: "2-digit", minute: "2-digit" } : {}),
  });
}

function countryName(code: string): string {
  const c = code.trim().toUpperCase();
  if (!c) return "";
  try {
    const name = new Intl.DisplayNames(["en"], { type: "region" }).of(c);
    return name && name !== c ? `${name} (${c})` : c;
  } catch {
    return c;
  }
}

const PRICING: Record<string, { name: string; unit: string; counts: string }> = {
  ppc: {
    name: "Pay per click",
    unit: "click",
    counts: "every valid (counted) click on a creator's tracking link",
  },
  ppr: {
    name: "Pay per registration",
    unit: "registration",
    counts: "every verified signup coming from a creator's link",
  },
  ppa: {
    name: "Pay per application",
    unit: "application",
    counts: "every application the brand confirms",
  },
  ppe: {
    name: "Pay per engagement",
    unit: "engagement",
    counts: "every approved like / comment / repost on the brand's post",
  },
};

const EVENT_LABELS: Record<string, { label: string; hint: string }> = {
  job_view: { label: "Job views", hint: "Someone opened the job page" },
  click: { label: "Link clicks", hint: "Someone clicked a creator's tracking link" },
  job_apply: { label: "Apply clicks", hint: "Someone pressed Apply" },
};

const TYPE_LABELS: Record<string, string> = {
  job: "Jobs",
  course: "Courses",
  tool: "Tools",
  branding: "Branding promotion",
  post_promote: "Post promote (like / comment / repost)",
  other: "Other",
};

function Block({
  step,
  title,
  hint,
  children,
}: {
  step: number;
  title: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <section className="mt-4 rounded-xl border border-[#2a2839] bg-[#1c1b27]/60 p-3.5">
      <div className="mb-2.5 flex items-start gap-2.5">
        <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#2b2940] text-[11px] font-semibold text-[#aeabe8]">
          {step}
        </span>
        <div className="min-w-0">
          <h3 className="font-[family-name:var(--font-admin-display)] text-[14px] font-semibold text-[#f4f3fa]">
            {title}
          </h3>
          {hint ? (
            <p className="mt-0.5 text-[12px] leading-snug text-[#8e8ca3]">{hint}</p>
          ) : null}
        </div>
      </div>
      {children}
    </section>
  );
}

function Facts({
  rows,
}: {
  rows: Array<{ label: string; value: ReactNode; hint?: string; mono?: boolean }>;
}) {
  const shown = rows.filter(
    (r) => r.value !== null && r.value !== undefined && r.value !== "",
  );
  if (shown.length === 0) {
    return <p className="text-[12.5px] text-[#8e8ca3]">Nothing set.</p>;
  }
  return (
    <dl className="grid grid-cols-[120px_minmax(0,1fr)] gap-x-3 gap-y-2.5 sm:grid-cols-[150px_minmax(0,1fr)]">
      {shown.map((row) => (
        <div key={row.label} className="contents">
          <dt className="text-[12.5px] text-[#b4b2c6]">
            {row.label}
            {row.hint ? (
              <span className="mt-0.5 block text-[11px] leading-snug text-[#6f6d85]">
                {row.hint}
              </span>
            ) : null}
          </dt>
          <dd
            className={`m-0 min-w-0 break-words text-[13px] text-[#f4f3fa] ${
              row.mono ? "font-mono text-[12px]" : ""
            }`}
          >
            {row.value}
          </dd>
        </div>
      ))}
    </dl>
  );
}

function Chips({ items }: { items: string[] }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {items.map((t) => (
        <span
          key={t}
          className="rounded-md border border-[#34324a] bg-[#15141e] px-2 py-0.5 text-[12px] text-[#f4f3fa]"
        >
          {t}
        </span>
      ))}
    </div>
  );
}

function CountTable({
  title,
  counts,
  emptyText,
}: {
  title: string;
  counts: Record<string, number>;
  emptyText: string;
}) {
  const entries = Object.entries(counts).filter(([, n]) => n > 0);
  const total = entries.reduce((sum, [, n]) => sum + n, 0);
  return (
    <div className="mt-3 first:mt-0">
      <p className="mb-1 text-[12.5px] font-semibold text-[#f4f3fa]">
        {title}
        {total > 0 ? (
          <span className="ml-1.5 font-normal text-[#8e8ca3]">· {total} total</span>
        ) : null}
      </p>
      {entries.length === 0 ? (
        <p className="text-[12px] text-[#8e8ca3]">{emptyText}</p>
      ) : (
        <ul>
          {entries.map(([status, n]) => (
            <li
              key={status}
              className="flex items-center justify-between gap-3 border-t border-[#2a2839] py-1.5 text-[13px] first:border-t-0"
            >
              <AdminPill status={pretty(status)} />
              <span className="tabular-nums text-[#f4f3fa]">{n}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** Walks the brand wizard payload and returns readable label/value pairs. */
function flatten(obj: Rec, prefix = "", depth = 0): Array<[string, string]> {
  const out: Array<[string, string]> = [];
  for (const [key, value] of Object.entries(obj)) {
    const label = prefix ? `${prefix} · ${pretty(key)}` : pretty(key);
    if (Array.isArray(value)) {
      const items = value.map((v) => text(v)).filter(Boolean);
      if (items.length) out.push([label, items.join(", ")]);
    } else if (value && typeof value === "object") {
      if (depth < 2) out.push(...flatten(value as Rec, label, depth + 1));
    } else {
      const t = text(value);
      if (t) out.push([label, t]);
    }
  }
  return out;
}

function scheduleState(startsAt: unknown, endsAt: unknown): string {
  const now = Date.now();
  const s = text(startsAt) ? new Date(text(startsAt)).getTime() : NaN;
  const e = text(endsAt) ? new Date(text(endsAt)).getTime() : NaN;
  const days = (ms: number) => Math.max(1, Math.round(Math.abs(ms) / 86_400_000));
  if (!Number.isNaN(s) && now < s) return `Not started yet · starts in ${days(s - now)} day(s)`;
  if (!Number.isNaN(e) && now > e) return `Ended ${days(now - e)} day(s) ago`;
  if (!Number.isNaN(e)) return `Running now · ends in ${days(e - now)} day(s)`;
  return "Running now · no end date";
}

export default function AdminCampaignDetail({
  programId,
  onOpenBrand,
  onChanged,
  onEdit,
}: {
  programId: number;
  onOpenBrand?: (userId: number) => void;
  onChanged?: () => void;
  /** When given, "Edit campaign" opens the edit form directly (no navigation). */
  onEdit?: (program: Record<string, unknown>) => void;
}) {
  const [program, setProgram] = useState<Rec | null>(null);
  const [stats, setStats] = useState<AdminProgramStats | null>(null);
  const [niches, setNiches] = useState<Niche[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = () => {
    setError(null);
    adminGetProgram(programId)
      .then((res) => {
        setProgram(res.program);
        setStats(res.stats ?? null);
      })
      .catch(() => setError("Could not load campaign."));
  };

  useEffect(() => {
    setProgram(null);
    setStats(null);
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [programId]);

  useEffect(() => {
    fetchNiches()
      .then(setNiches)
      .catch(() => setNiches([]));
  }, []);

  const view = useMemo(() => {
    if (!program) return null;
    const listing = rec(program.listing);
    const employer = rec(program.employer);
    const wizard = rec(program.wizard_payload);
    const nicheIds = Array.isArray(program.target_niche_ids)
      ? (program.target_niche_ids as unknown[]).map(Number)
      : [];
    const countries = (
      Array.isArray(program.target_countries)
        ? (program.target_countries as unknown[]).map((c) => text(c))
        : []
    ).filter(Boolean);
    if (!countries.length && text(listing.country_code)) {
      countries.push(text(listing.country_code));
    }
    return {
      listing,
      employer,
      wizardPairs: flatten(wizard),
      nicheNames: nicheIds
        .map((id) => niches.find((n) => n.id === id)?.name)
        .filter((n): n is string => Boolean(n)),
      countries,
    };
  }, [program, niches]);

  if (error) return <p className="text-sm text-[#e5484d]">{error}</p>;
  if (!program || !view) return <SkeletonText lines={8} />;

  const { listing, employer, wizardPairs, nicheNames, countries } = view;

  const title = text(program.title) || "Campaign";
  const status = text(program.status) || "—";
  const modelKey = text(program.pricing_model).toLowerCase();
  const pricing = PRICING[modelKey];
  const promo = text(program.promotion_type) || "job";
  const rate = Number(program.rate_usd ?? 0);
  const budget = Number(program.budget_total_usd ?? 0);
  const spent = Number(program.budget_spent_usd ?? 0);
  const remaining = Math.max(0, budget - spent);
  const pct = budget > 0 ? Math.min(100, (spent / budget) * 100) : 0;
  const trial = Boolean(program.trial_without_ip);
  const isPpe = promo === "post_promote" || modelKey === "ppe";

  const brandName =
    text(employer.company_name) ||
    text(employer.trading_name) ||
    text(listing.company_name) ||
    "—";
  const displayCompany = text(listing.company_name);
  const logoUrl = text(employer.logo_url) || null;
  const creativeUrl = text(program.creative_url) || null;
  const employerUserId = Number(employer.user_id ?? 0);
  const destination = text(listing.destination_url);
  const postUrl = text(program.post_url);
  const requiredFields = Array.isArray(program.required_fields)
    ? (program.required_fields as unknown[]).map((f) => text(f)).filter(Boolean)
    : [];
  const actions = Array.isArray(program.engagement_actions)
    ? (program.engagement_actions as unknown[]).map((f) => text(f)).filter(Boolean)
    : [];

  const events = stats?.events ?? [];
  const evOf = (t: string) => events.find((e) => e.type === t);
  const countedClicks =
    (evOf("click")?.counted ?? 0) + (evOf("job_apply")?.counted ?? 0);
  const regTotal = Object.values(stats?.registrations ?? {}).reduce((a, b) => a + b, 0);
  const appTotal = Object.values(stats?.applications ?? {}).reduce((a, b) => a + b, 0);
  const ppeTotal = Object.values(stats?.post_promote ?? {}).reduce((a, b) => a + b, 0);
  const earnings = stats?.earnings ?? null;

  const canActivate =
    status === "pending_review" ||
    status === "paused" ||
    status === "budget_exhausted";
  const canPause = status === "active" || status === "running";

  const setStatus = async (next: "activate" | "pause") => {
    setBusy(true);
    try {
      if (next === "activate") await adminActivateProgram(programId);
      else await adminPauseProgram(programId);
      toast.success(next === "activate" ? "Campaign activated." : "Campaign paused.");
      load();
      onChanged?.();
    } catch {
      toast.error("Could not update campaign.");
    } finally {
      setBusy(false);
    }
  };

  const summary = [
    `${brandName} runs this ${(TYPE_LABELS[promo] ?? promo).toLowerCase()} campaign`,
    countries.length ? ` for ${countries.map(countryName).join(", ")}` : "",
    pricing
      ? `. Creators earn ${money(rate, rate < 1 ? 4 : 2)} per ${pricing.unit}.`
      : ".",
    trial
      ? " It is a trial post: no IP is stored and nothing is paid."
      : ` ${money(spent)} of ${money(budget)} budget is used.`,
  ].join("");

  const creativeHref = resolveMediaUrl(creativeUrl);

  return (
    <>
      {/* Header */}
      <div className="flex items-start gap-3">
        <BrandLogo src={logoUrl} name={brandName} size={52} />
        <div className="min-w-0 flex-1">
          <h2 className="flex flex-wrap items-center gap-2 font-[family-name:var(--font-admin-display)] text-[21px] font-semibold leading-tight tracking-tight text-[#f4f3fa]">
            <span className="break-words">{title}</span>
            <AdminPill status={status.replace(/_/g, " ")} />
            {trial ? <AdminPill status="trial" /> : null}
          </h2>
          <p className="mt-1 text-[13px] text-[#b4b2c6]">
            {brandName} · <span className="font-mono">CP-{programId}</span>
            {text(program.created_at) ? ` · created ${fmtDate(program.created_at)}` : ""}
          </p>
        </div>
      </div>

      <p className="mt-3 rounded-lg border border-[#2a2839] bg-[#15141e] px-3 py-2 text-[12.5px] leading-relaxed text-[#b4b2c6]">
        {summary}
      </p>

      {creativeHref ? (
        <a
          href={creativeHref}
          target="_blank"
          rel="noreferrer"
          className="mt-3 block"
          title="Open creative in a new tab"
        >
          <CampaignCreative
            src={creativeUrl}
            alt={`${title} creative`}
            className="max-h-[260px]"
          />
        </a>
      ) : null}

      <AdminDrawerActions>
        {canActivate ? (
          <AdminButton
            variant="primary"
            disabled={busy}
            onClick={() => void setStatus("activate")}
          >
            {status === "pending_review" ? "Approve campaign" : "Activate"}
          </AdminButton>
        ) : null}
        {canPause ? (
          <AdminButton
            variant="secondary"
            disabled={busy}
            onClick={() => void setStatus("pause")}
          >
            Pause
          </AdminButton>
        ) : null}
        {onEdit ? (
          <button
            type="button"
            onClick={() => onEdit(program)}
            className="inline-flex items-center rounded-lg border border-[#6664a8]/50 bg-[#2b2940] px-3.5 py-2 text-sm font-semibold text-[#f4f3fa] hover:border-[#6664a8]"
          >
            Edit campaign
          </button>
        ) : (
          <Link
            href={adminPath(`/admin/campaigns?edit=${programId}`)}
            className="inline-flex items-center rounded-lg border border-[#6664a8]/50 bg-[#2b2940] px-3.5 py-2 text-sm font-semibold text-[#f4f3fa] hover:border-[#6664a8]"
          >
            Edit campaign
          </Link>
        )}
        <AdminButton
          variant="secondary"
          onClick={async () => {
            try {
              await adminExportProgramLeads(programId, "csv");
              toast.success("Leads CSV downloaded.");
            } catch {
              toast.error("Could not export leads.");
            }
          }}
        >
          Export leads CSV
        </AdminButton>
        <Link
          href={adminPath("/admin/distribution")}
          className="inline-flex items-center rounded-lg border border-[#34324a] bg-[#232231] px-3.5 py-2 text-sm font-semibold text-[#aeabe8] hover:border-[#4a4870]"
        >
          Open distribution
        </Link>
      </AdminDrawerActions>

      {/* At a glance */}
      <div className="mt-4">
        <AdminDrawerKpis
          items={[
            { label: "Budget spent", value: money(spent), hint: `of ${money(budget)}` },
            { label: "Budget left", value: money(remaining) },
            {
              label: "Counted clicks",
              value: countedClicks.toLocaleString(),
              hint: "valid, non-fraud",
            },
            {
              label: "Results",
              value: (regTotal + appTotal + ppeTotal).toLocaleString(),
              hint: "signups / applications / posts",
            },
            { label: "Creators joined", value: stats?.creators_joined ?? 0 },
            {
              label: "Publishers",
              value: stats?.publishers_assigned ?? 0,
              hint: `${stats?.communities_assigned ?? 0} communities`,
            },
            {
              label: "Creator earnings",
              value: money(earnings?.net_usd ?? 0),
              hint: "net, all states",
            },
            { label: "Paid out", value: money(earnings?.paid_usd ?? 0) },
          ]}
        />
      </div>

      {/* 1 Campaign */}
      <Block
        step={1}
        title="Campaign basics"
        hint="What this campaign is and how creators are paid."
      >
        <Facts
          rows={[
            { label: "Type", value: TYPE_LABELS[promo] ?? pretty(promo) },
            {
              label: "Category",
              value: text(program.brand_category) || text(listing.category),
              hint: "Label shown with the listing",
            },
            {
              label: "Pricing model",
              value: pricing
                ? `${modelKey.toUpperCase()} · ${pricing.name}`
                : modelKey.toUpperCase() || "—",
              hint: pricing ? `Pays for ${pricing.counts}.` : undefined,
            },
            {
              label: "Rate",
              value: `${money(rate, rate < 1 ? 4 : 2)} per ${pricing?.unit ?? "result"}`,
              hint: "Brand's rate. Platform fee is taken from this.",
            },
            {
              label: "Mode",
              value: trial ? (
                <span>Trial post (no IP) · not paid</span>
              ) : (
                "Paid campaign"
              ),
            },
            {
              label: "Auto-pause",
              value: program.auto_pause_on_budget === false ? "Off" : "On",
              hint: "Pauses itself when the budget is finished.",
            },
            {
              label: "Schedule",
              value:
                text(program.starts_at) || text(program.ends_at)
                  ? `${fmtDate(program.starts_at, true) || "—"} → ${fmtDate(program.ends_at, true) || "—"}`
                  : "",
              hint: scheduleState(program.starts_at, program.ends_at),
            },
            {
              label: "Daily budget",
              value: Number(program.daily_budget_usd ?? 0) > 0
                ? money(Number(program.daily_budget_usd))
                : "",
            },
          ]}
        />
        {text(program.description) ? (
          <div className="mt-3 border-t border-[#2a2839] pt-3">
            <p className="mb-1 text-[12.5px] text-[#b4b2c6]">Description</p>
            <p className="whitespace-pre-wrap break-words text-[13px] leading-relaxed text-[#f4f3fa]">
              {text(program.description)}
            </p>
          </div>
        ) : null}
      </Block>

      {/* 2 Budget */}
      <Block
        step={2}
        title="Budget"
        hint="How much the brand set aside and how much is already used."
      >
        <div className="mb-1 flex justify-between text-[12px] text-[#b4b2c6]">
          <span>
            Spent {money(spent)} / {money(budget)}
          </span>
          <span>{pct.toFixed(1)}% used</span>
        </div>
        <div className="h-2.5 overflow-hidden rounded-full bg-[#2a2839]">
          <div
            className={`h-full rounded-full ${
              pct >= 100 ? "bg-red-500" : pct >= 80 ? "bg-amber-500" : "bg-emerald-500"
            }`}
            style={{ width: `${pct}%` }}
          />
        </div>
        <p className="mt-2 text-[12px] text-[#8e8ca3]">
          {money(remaining)} left
          {remaining <= 0 && budget > 0 ? " · budget is finished" : ""}
        </p>
      </Block>

      {/* 3 Where it goes */}
      <Block
        step={3}
        title="Where traffic goes"
        hint="The link creators send people to, and what they have to do."
      >
        <Facts
          rows={[
            {
              label: isPpe ? "Landing URL" : "Destination URL",
              value: destination ? (
                <a
                  href={destination}
                  target="_blank"
                  rel="noreferrer"
                  className="text-[#aeabe8] hover:underline"
                >
                  {destination}
                </a>
              ) : (
                ""
              ),
              mono: true,
            },
            {
              label: "Social post",
              value: postUrl ? (
                <a
                  href={postUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="text-[#aeabe8] hover:underline"
                >
                  {postUrl}
                </a>
              ) : (
                ""
              ),
              mono: true,
              hint: "Post creators must engage with (PPE).",
            },
            {
              label: "Engagement actions",
              value: actions.length ? <Chips items={actions.map(pretty)} /> : "",
            },
            { label: "Creator brief", value: text(program.engage_brief) },
          ]}
        />
      </Block>

      {/* 4 Targeting */}
      <Block
        step={4}
        title="Who can see it"
        hint="Only creators who match these filters get this campaign."
      >
        <Facts
          rows={[
            {
              label: "Countries",
              value: countries.length ? (
                <Chips items={countries.map(countryName)} />
              ) : (
                "All countries"
              ),
            },
            {
              label: "Creator categories",
              value: nicheNames.length ? (
                <Chips items={nicheNames} />
              ) : (
                "All categories (everyone)"
              ),
            },
            { label: "Location", value: text(listing.location_label) || (listing.is_remote ? "Remote" : "") },
            {
              label: "Min trust tier",
              value: text(program.min_trust_tier),
            },
          ]}
        />
      </Block>

      {/* 5 Lead requirements */}
      <Block
        step={5}
        title="Lead requirements"
        hint="What is collected for each lead and who qualifies."
      >
        <Facts
          rows={[
            { label: "Lead type", value: text(program.lead_type) ? pretty(text(program.lead_type)) : "" },
            {
              label: "Required fields",
              value: requiredFields.length ? (
                <Chips items={requiredFields.map(pretty)} />
              ) : (
                ""
              ),
            },
            {
              label: "Qualification rules",
              value: text(program.qualification_rules),
            },
          ]}
        />
      </Block>

      {/* 6 Brand */}
      <Block
        step={6}
        title="Brand"
        hint="The brand that owns and pays for this campaign."
      >
        <div className="mb-3 flex items-center gap-3">
          <BrandLogo src={logoUrl} name={brandName} size={44} />
          <div className="min-w-0">
            <p className="truncate text-[14px] font-semibold text-[#f4f3fa]">
              {brandName}
            </p>
            {employerUserId > 0 && onOpenBrand ? (
              <button
                type="button"
                className="text-[12px] text-[#aeabe8] hover:underline"
                onClick={() => onOpenBrand(employerUserId)}
              >
                Open brand details →
              </button>
            ) : null}
          </div>
        </div>
        <Facts
          rows={[
            {
              label: "Shown as",
              value: displayCompany && displayCompany !== brandName ? displayCompany : "",
              hint: "Display company name on the listing",
            },
            { label: "Trading name", value: text(employer.trading_name) },
            { label: "Email", value: text(employer.business_email) },
            { label: "Phone", value: text(employer.phone) },
            { label: "Website", value: text(employer.website) },
            { label: "Country", value: countryName(text(employer.country_code)) },
            {
              label: "Wallet balance",
              value:
                employer.prepaid_balance_usd !== undefined
                  ? money(Number(employer.prepaid_balance_usd))
                  : "",
              hint: "Prepaid funds this brand still has.",
            },
          ]}
        />
      </Block>

      {/* 7 Traffic */}
      <Block
        step={7}
        title="Traffic"
        hint="Every visit on this campaign's job page and links. Flagged = blocked by fraud checks."
      >
        {events.length === 0 ? (
          <p className="text-[12.5px] text-[#8e8ca3]">
            No traffic recorded yet.
            {trial ? " Trial posts do not store tracking data." : ""}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-[13px]">
              <thead>
                <tr className="text-[11.5px] text-[#8e8ca3]">
                  <th className="pb-1.5 font-medium">Event</th>
                  <th className="pb-1.5 text-right font-medium">Total</th>
                  <th className="pb-1.5 text-right font-medium">Counted</th>
                  <th className="pb-1.5 text-right font-medium">Flagged</th>
                </tr>
              </thead>
              <tbody>
                {events.map((e) => {
                  const meta = EVENT_LABELS[e.type];
                  return (
                    <tr key={e.type} className="border-t border-[#2a2839]">
                      <td className="py-1.5 pr-2">
                        <span className="text-[#f4f3fa]">{meta?.label ?? pretty(e.type)}</span>
                        {meta ? (
                          <span className="block text-[11px] text-[#6f6d85]">{meta.hint}</span>
                        ) : null}
                      </td>
                      <td className="py-1.5 text-right tabular-nums text-[#f4f3fa]">{e.total}</td>
                      <td className="py-1.5 text-right tabular-nums text-[#3ee08f]">{e.counted}</td>
                      <td className="py-1.5 text-right tabular-nums text-[#f2c94c]">{e.flagged}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Block>

      {/* 8 Results */}
      <Block
        step={8}
        title="Results"
        hint="What the traffic turned into, grouped by status."
      >
        {modelKey === "ppr" || regTotal > 0 ? (
          <CountTable
            title="Registrations (signups)"
            counts={stats?.registrations ?? {}}
            emptyText="No registrations yet."
          />
        ) : null}
        {modelKey === "ppa" || appTotal > 0 ? (
          <CountTable
            title="Applications"
            counts={stats?.applications ?? {}}
            emptyText="No applications yet."
          />
        ) : null}
        {isPpe || ppeTotal > 0 ? (
          <CountTable
            title="Post promote submissions"
            counts={stats?.post_promote ?? {}}
            emptyText="No submissions yet."
          />
        ) : null}
        {modelKey === "ppc" && regTotal + appTotal + ppeTotal === 0 ? (
          <p className="text-[12.5px] text-[#8e8ca3]">
            This is a pay-per-click campaign, so results are the counted clicks above (
            {countedClicks.toLocaleString()}).
          </p>
        ) : null}
      </Block>

      {/* 9 Earnings */}
      <Block
        step={9}
        title="Money & earnings"
        hint="What creators earned on this campaign and where that money stands."
      >
        {earnings && earnings.count > 0 ? (
          <Facts
            rows={[
              {
                label: "Gross",
                value: money(earnings.gross_usd, 4),
                hint: "Total charged to the brand for results.",
              },
              { label: "Platform fee", value: money(earnings.platform_fee_usd, 4) },
              { label: "Creators' net", value: money(earnings.net_usd, 4) },
              {
                label: "Pending",
                value: money(earnings.pending_usd, 4),
                hint: "Still in the hold / review window.",
              },
              { label: "Approved", value: money(earnings.approved_usd, 4) },
              {
                label: "Payable",
                value: money(earnings.payable_usd, 4),
                hint: "Ready to be withdrawn.",
              },
              { label: "Paid", value: money(earnings.paid_usd, 4) },
              { label: "Earning entries", value: earnings.count.toLocaleString() },
            ]}
          />
        ) : (
          <p className="text-[12.5px] text-[#8e8ca3]">No earnings recorded yet.</p>
        )}
      </Block>

      {/* 10 Top creators */}
      <Block
        step={10}
        title="Top creators"
        hint="Creators who earned the most on this campaign."
      >
        {stats && stats.top_creators.length > 0 ? (
          <ul>
            {stats.top_creators.map((c, i) => (
              <li
                key={c.creator_id}
                className="flex items-center gap-2.5 border-t border-[#2a2839] py-1.5 text-[13px] first:border-t-0"
              >
                <span className="w-4 text-[#6f6d85]">{i + 1}</span>
                <span className="min-w-0 flex-1 truncate text-[#f4f3fa]">@{c.handle}</span>
                <span className="text-[12px] text-[#8e8ca3]">{c.results} results</span>
                <span className="w-20 text-right tabular-nums text-[#f4f3fa]">
                  {money(c.net_usd, 4)}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-[12.5px] text-[#8e8ca3]">No creator has earned on this campaign yet.</p>
        )}
      </Block>

      {/* 11 Extra */}
      {wizardPairs.length > 0 ? (
        <Block
          step={11}
          title="More settings from the brand"
          hint="Extra details the brand filled in while launching."
        >
          <details>
            <summary className="cursor-pointer text-[12.5px] font-semibold text-[#aeabe8]">
              Show {wizardPairs.length} settings
            </summary>
            <div className="mt-3">
              <Facts
                rows={wizardPairs.map(([label, value]) => ({ label, value }))}
              />
            </div>
          </details>
        </Block>
      ) : null}
    </>
  );
}
