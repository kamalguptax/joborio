"use client";

import AdminPublisherDetail from "@/components/admin/AdminPublisherDetail";
import UserClickCountries from "@/components/admin/UserClickCountries";
import DisableAccountModal from "@/components/admin/DisableAccountModal";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { TransactionHistory, type TransactionRow } from "@/components/payouts/TransactionHistory";
import {
  adminActivity,
  adminGetUser,
  adminPayoutTransactions,
  adminUpdateUser,
  type AdminPayoutTxSummary,
} from "@/lib/api/admin";
import AdminExportButtons from "@/components/admin/AdminExportButtons";
import type { ExportColumn } from "@/lib/admin/tableExport";
import {
  exportRowsToCsv,
  exportRowsToExcel,
} from "@/lib/admin/tableExport";
import { useResolvedParam } from "@/lib/hooks/useResolvedParam";
import { creatorProfilePath, STATIC_EXPORT_PLACEHOLDER } from "@/lib/staticExport";
import { SITE_URL } from "@/lib/site";
import { formatMoney } from "@/lib/money";
import { PageSkeleton } from "@/components/ui/Skeleton";
import { toast } from "@/components/ui/Toast";
import { ApiClientError } from "@/lib/api/client";
import UserDataModal, { periodRange, type UserDataSpec } from "@/components/admin/UserDataModal";

type UserJobRow = Record<string, unknown>;

const USER_JOB_EXPORT_COLUMNS: ExportColumn<UserJobRow>[] = [
  {
    key: "job",
    label: "Job",
    value: (r) => String(r.job_title ?? "Job"),
  },
  {
    key: "company",
    label: "Company",
    value: (r) => String(r.company_name ?? ""),
  },
  {
    key: "campaign",
    label: "Campaign",
    value: (r) => String(r.campaign_title ?? "Organic / XML"),
  },
  {
    key: "clicks",
    label: "Clicks",
    value: (r) => Number(r.clicks ?? 0),
  },
  {
    key: "counted",
    label: "Counted",
    value: (r) => Number(r.counted_clicks ?? 0),
  },
  {
    key: "earnings",
    label: "Earnings USD",
    value: (r) => Number(r.earned_usd ?? 0),
  },
  {
    key: "last_click",
    label: "Last click",
    value: (r) => String(r.last_click_at ?? ""),
  },
];

const USER_CLICK_EXPORT_COLUMNS: ExportColumn<Record<string, unknown>>[] = [
  {
    key: "job",
    label: "Job",
    value: (r) =>
      String(
        (r.listing as { title?: string } | undefined)?.title ||
          (r.meta as { title?: string } | undefined)?.title ||
          "Job",
      ),
  },
  {
    key: "time",
    label: "Time",
    value: (r) =>
      String(
        (r.meta as { clicked_at?: string } | undefined)?.clicked_at ||
          r.created_at ||
          "",
      ),
  },
  {
    key: "ip",
    label: "IP",
    value: (r) => String(r.ip_address ?? ""),
  },
  {
    key: "event",
    label: "Event",
    value: (r) => String(r.event_type ?? ""),
  },
  {
    key: "status",
    label: "Status",
    value: (r) =>
      r.is_counted ? "counted" : String(r.fraud_status ?? "not counted"),
  },
  {
    key: "earning",
    label: "Earning USD",
    value: (r) => {
      const meta = r.meta as { earning_net_usd?: number } | undefined;
      const earning =
        meta?.earning_net_usd ??
        (r.earning as { net_usd?: number } | undefined)?.net_usd;
      return earning != null ? Number(earning) : "";
    },
  },
];

function splitList(value: string): string[] {
  return value
    .split(",")
    .map((v) => v.trim())
    .filter(Boolean);
}

function formatClickTime(value?: string): string {
  if (!value) return "time unknown";
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;
  return parsed.toLocaleString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

function StatCard({
  label,
  value,
  onClick,
}: {
  label: string;
  value: string | number;
  /** When set, the card is a button that opens the data behind this number. */
  onClick?: () => void;
}) {
  const body = (
    <>
      <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">{label}</p>
      <p className="mt-1 text-xl font-bold tabular-nums text-zinc-50">{value}</p>
      {onClick ? <p className="mt-1 text-[10px] font-semibold text-[#8785d6]">View data →</p> : null}
    </>
  );
  if (!onClick) {
    return <div className="rounded-xl border border-white/10 bg-zinc-950/50 px-4 py-3">{body}</div>;
  }
  return (
    <button
      type="button"
      onClick={onClick}
      className="w-full rounded-xl border border-white/10 bg-zinc-950/50 px-4 py-3 text-left transition hover:border-[#6664a8]/60 hover:bg-[#1c1b27]"
    >
      {body}
    </button>
  );
}

type Tab = "activity" | "campaigns" | "countries" | "earnings" | "payouts" | "profile";

export default function AdminUserDetailClient() {
  const pathId = useResolvedParam("id", /^\/admin\/users\/([^/]+)/);
  const [queryId, setQueryId] = useState("");
  const idParam =
    pathId && pathId !== STATIC_EXPORT_PLACEHOLDER ? pathId : queryId;
  const id = Number(idParam);
  const [payload, setPayload] = useState<Awaited<ReturnType<typeof adminGetUser>> | null>(null);
  const [tab, setTab] = useState<Tab>("activity");
  const [activityType, setActivityType] = useState<"clicks" | "signups">("clicks");
  const [campaignKey, setCampaignKey] = useState<string>("all");
  const [jobs, setJobs] = useState<UserJobRow[]>([]);
  const [jobPage, setJobPage] = useState(1);
  const [jobLastPage, setJobLastPage] = useState(1);
  const [jobTotal, setJobTotal] = useState(0);
  const [exportBusy, setExportBusy] = useState(false);
  const [selectedJob, setSelectedJob] = useState<{
    key: string;
    title: string;
  } | null>(null);
  const [clicks, setClicks] = useState<Array<Record<string, unknown>>>([]);
  const [clickPage, setClickPage] = useState(1);
  const [clickLastPage, setClickLastPage] = useState(1);
  const [clickTotal, setClickTotal] = useState(0);
  const [tx, setTx] = useState<TransactionRow[]>([]);
  const [txPage, setTxPage] = useState(1);
  const [txLastPage, setTxLastPage] = useState(1);
  const [txTotal, setTxTotal] = useState(0);
  const [txSummary, setTxSummary] = useState<AdminPayoutTxSummary | null>(null);
  const [txKind, setTxKind] = useState<"all" | "credit" | "debit">("all");
  const [txStatus, setTxStatus] = useState<string>("all");
  const [txDateFrom, setTxDateFrom] = useState("");
  const [txDateTo, setTxDateTo] = useState("");
  const [txSearch, setTxSearch] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [dataSpec, setDataSpec] = useState<UserDataSpec | null>(null);
  const openEarnings = (
    title: string,
    extra: Partial<Extract<UserDataSpec, { kind: "earnings" }>> = {},
  ) => setDataSpec({ kind: "earnings", title, ...extra });
  const [profileBusy, setProfileBusy] = useState(false);
  const [profileForm, setProfileForm] = useState({
    name: "",
    handle: "",
    bio: "",
    trust_tier: "",
    accent_color: "",
    audience_size_estimate: "",
    instagram: "",
    youtube: "",
    telegram: "",
    linkedin: "",
    twitter: "",
    website: "",
    location: "",
    location_country_code: "",
    goals: "",
    audience_countries: "",
    prefer_remote: false,
  });

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    setQueryId(params.get("id")?.trim() ?? "");
    const t = params.get("tab");
    if (
      t === "activity" ||
      t === "campaigns" ||
      t === "countries" ||
      t === "earnings" ||
      t === "payouts" ||
      t === "profile"
    ) {
      setTab(t);
    }
  }, []);

  const load = () => {
    if (!Number.isFinite(id) || id <= 0) return;
    adminGetUser(id)
      .then((data) => {
        setPayload(data);
        const c = data.user.creator as
          | {
              handle?: string;
              bio?: string | null;
              trust_tier?: string | null;
              accent_color?: string | null;
              audience_size_estimate?: number | null;
              social_links?: Record<string, string> | null;
              location?: string | null;
              location_country_code?: string | null;
              goals?: string[] | null;
              audience_countries?: string[] | null;
              prefer_remote?: boolean | null;
            }
          | null
          | undefined;
        const links = c?.social_links ?? {};
        setProfileForm({
          name: String(data.user.name ?? ""),
          handle: String(c?.handle ?? ""),
          bio: String(c?.bio ?? ""),
          trust_tier: String(c?.trust_tier ?? ""),
          accent_color: String(c?.accent_color ?? ""),
          audience_size_estimate:
            c?.audience_size_estimate != null
              ? String(c.audience_size_estimate)
              : "",
          instagram: String(links.instagram ?? ""),
          youtube: String(links.youtube ?? ""),
          telegram: String(links.telegram ?? ""),
          linkedin: String(links.linkedin ?? ""),
          twitter: String(links.twitter ?? links.x ?? ""),
          website: String(links.website ?? ""),
          location: String(c?.location ?? ""),
          location_country_code: String(c?.location_country_code ?? ""),
          goals: Array.isArray(c?.goals) ? c.goals.join(", ") : "",
          audience_countries: Array.isArray(c?.audience_countries)
            ? c.audience_countries.join(", ")
            : "",
          prefer_remote: Boolean(c?.prefer_remote),
        });
      })
      .catch(() => setMsg("User not found"));
  };

  useEffect(() => {
    load();
  }, [id]);

  const activityProgramId =
    campaignKey === "all"
      ? undefined
      : campaignKey === "organic"
        ? ("organic" as const)
        : Number(campaignKey);

  const exportUserJobs = async (format: "csv" | "excel") => {
    if (!Number.isFinite(id) || id <= 0) return;
    setExportBusy(true);
    try {
      const { data } = await adminActivity({
        type: "clicks",
        view: "jobs",
        user_id: id,
        page: 1,
        per_page: 2000,
        program_id: activityProgramId,
      });
      const rows = (data ?? []) as UserJobRow[];
      if (rows.length === 0) {
        toast.error("Nothing to export.");
        return;
      }
      const handle =
        (
          payload?.user?.creator as { handle?: string } | null | undefined
        )?.handle ||
        String(payload?.user?.name || `user-${id}`)
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "-")
          .replace(/^-|-$/g, "") ||
        `user-${id}`;
      const filename = `user-${handle}-jobs`;
      if (format === "csv") {
        exportRowsToCsv(filename, USER_JOB_EXPORT_COLUMNS, rows);
      } else {
        exportRowsToExcel(filename, USER_JOB_EXPORT_COLUMNS, rows);
      }
      toast.success(
        format === "csv" ? "CSV download started." : "Excel download started.",
      );
    } catch {
      toast.error("Could not export jobs.");
    } finally {
      setExportBusy(false);
    }
  };

  useEffect(() => {
    if (!Number.isFinite(id) || tab !== "activity") return;

    if (activityType === "signups") {
      adminActivity({
        type: "signups",
        user_id: id,
        page: clickPage,
        program_id: activityProgramId,
      })
        .then(({ data, meta }) => {
          setClicks(data);
          setClickLastPage(Number(meta.last_page ?? 1));
          setClickTotal(Number(meta.total ?? 0));
        })
        .catch(() => {
          setClicks([]);
          setClickTotal(0);
        });
      return;
    }

    if (selectedJob) {
      adminActivity({
        type: "clicks",
        user_id: id,
        page: clickPage,
        job_key: selectedJob.key,
        program_id: activityProgramId,
      })
        .then(({ data, meta }) => {
          setClicks(data);
          setClickLastPage(Number(meta.last_page ?? 1));
          setClickTotal(Number(meta.total ?? 0));
        })
        .catch(() => {
          setClicks([]);
          setClickTotal(0);
        });
      return;
    }

    adminActivity({
      type: "clicks",
      view: "jobs",
      user_id: id,
      page: jobPage,
      program_id: activityProgramId,
    })
      .then(({ data, meta }) => {
        setJobs(data);
        setJobLastPage(Number(meta.last_page ?? 1));
        setJobTotal(Number(meta.total ?? 0));
      })
      .catch(() => {
        setJobs([]);
        setJobTotal(0);
      });
  }, [
    id,
    tab,
    activityType,
    campaignKey,
    activityProgramId,
    selectedJob,
    clickPage,
    jobPage,
  ]);

  useEffect(() => {
    if (!Number.isFinite(id) || tab !== "payouts") return;
    adminPayoutTransactions({
      user_id: id,
      page: txPage,
      kind: txKind,
      status: txStatus,
      date_from: txDateFrom || undefined,
      date_to: txDateTo || undefined,
      search: txSearch.trim() || undefined,
    })
      .then(({ data, meta }) => {
        setTx(data as TransactionRow[]);
        setTxLastPage(Number(meta.last_page ?? 1));
        setTxTotal(Number(meta.total ?? 0));
        const summary = (meta as { summary?: AdminPayoutTxSummary }).summary;
        setTxSummary(summary ?? null);
      })
      .catch(() => {
        setTx([]);
        setTxSummary(null);
        setTxTotal(0);
      });
  }, [id, txPage, tab, txKind, txStatus, txDateFrom, txDateTo, txSearch]);

  // Must stay above early returns — payload load used to crash Full page
  // with "Rendered more hooks than during the previous render".
  const publicProfileUrl = useMemo(() => {
    const handleFromPayload = (
      payload?.user?.creator as { handle?: string } | null | undefined
    )?.handle;
    const handle = (profileForm.handle || handleFromPayload || "").trim();
    if (!handle) return null;
    return `${SITE_URL}${creatorProfilePath(handle)}`;
  }, [profileForm.handle, payload]);

  const setTabAndUrl = (next: Tab) => {
    setTab(next);
    const url = new URL(window.location.href);
    url.searchParams.set("tab", next);
    window.history.replaceState({}, "", `${url.pathname}?${url.searchParams.toString()}`);
  };

  const [disableOpen, setDisableOpen] = useState(false);

  const toggleActive = async () => {
    if (!payload?.user) return;
    // Disabling goes through the final-warning dialog; enabling is direct.
    if (payload.user.is_active) {
      setDisableOpen(true);
      return;
    }
    try {
      const next = !payload.user.is_active;
      await adminUpdateUser(id, { is_active: next });
      load();
      toast.success(next ? "Account enabled." : "Account disabled.");
    } catch {
      toast.error("Could not update account status.");
    }
  };

  if (!payload && !msg) {
    return <PageSkeleton />;
  }

  if (!payload) {
    return <p className="text-sm text-rose-300">{msg}</p>;
  }

  // Publishers get the same flow as creators, built from the publisher tables.
  if (payload.publisher) {
    return <AdminPublisherDetail payload={payload} id={id} onReload={load} />;
  }

  const u = payload.user;
  const activity = payload.activity_summary;
  const earnings = payload.earnings_summary;
  const byType = payload.earnings_by_type ?? {};
  const byCampaign = payload.earnings_by_campaign ?? [];
  const recentEarnings = payload.recent_earnings ?? [];
  const duplicateClicks = payload.duplicate_clicks ?? [];
  const pprRegistrations = payload.ppr_registrations ?? [];
  const creator = u.creator as
    | {
        handle?: string;
        bio?: string | null;
        trust_tier?: string | null;
        accent_color?: string | null;
        audience_size_estimate?: number | null;
        approval_status?: string;
        social_links?: Record<string, string>;
        niches?: Array<{ id: number; name: string }>;
      }
    | null
    | undefined;
  const employer = u.employer as { company_name?: string } | null | undefined;

  type CampaignUrlRow = {
    listing_id?: number | null;
    title?: string;
    url?: string;
    clicks?: number;
    counted_clicks?: number;
    net_usd?: number;
    campaign?: string;
  };

  const campaignOptions = byCampaign.map((row) => ({
    key: String(row.key ?? (row.id != null ? row.id : "organic")),
    title: String(row.title ?? "Campaign"),
    net_usd: Number(row.net_usd ?? 0),
    clicks_total: Number(row.clicks_total ?? 0),
    clicks_counted: Number(row.clicks_counted ?? 0),
    urls: (Array.isArray(row.urls) ? row.urls : []) as CampaignUrlRow[],
  }));

  const selectedCampaign =
    campaignKey === "all"
      ? null
      : (campaignOptions.find((row) => row.key === campaignKey) ?? null);

  const displayNet =
    campaignKey === "all"
      ? Number(earnings?.net_usd ?? 0)
      : (selectedCampaign?.net_usd ?? 0);
  const displayClicks =
    campaignKey === "all"
      ? Number(activity?.clicks_total ?? 0)
      : (selectedCampaign?.clicks_total ?? 0);
  const displayCounted =
    campaignKey === "all"
      ? Number(activity?.clicks_counted ?? 0)
      : (selectedCampaign?.clicks_counted ?? 0);

  const campaignUrls: CampaignUrlRow[] =
    campaignKey === "all"
      ? campaignOptions.flatMap((row) =>
          row.urls.map((url) => ({ ...url, campaign: row.title })),
        )
      : (selectedCampaign?.urls ?? []).map((url) => ({
          ...url,
          campaign: selectedCampaign?.title,
        }));

  const onCampaignChange = (next: string) => {
    setCampaignKey(next);
    setClickPage(1);
    setJobPage(1);
    setSelectedJob(null);
  };

  const shareCreatorProfile = async () => {
    if (!publicProfileUrl) {
      toast.error("Set a creator handle before sharing.");
      return;
    }
    const title = `${profileForm.name || u.name || "Creator"} on Upclift`;
    const text = `Check out @${profileForm.handle || creator?.handle} on Upclift`;
    try {
      if (typeof navigator !== "undefined" && navigator.share) {
        await navigator.share({ title, text, url: publicProfileUrl });
        toast.success("Share sheet opened.");
        return;
      }
      await navigator.clipboard.writeText(publicProfileUrl);
      toast.success("Profile link copied.");
    } catch {
      try {
        await navigator.clipboard.writeText(publicProfileUrl);
        toast.success("Profile link copied.");
      } catch {
        toast.error("Could not share or copy the profile link.");
      }
    }
  };

  const saveCreatorProfile = async () => {
    if (!creator) return;
    const handle = profileForm.handle.trim().replace(/^@/, "");
    if (!handle) {
      toast.error("Handle is required.");
      return;
    }
    setProfileBusy(true);
    try {
      await adminUpdateUser(id, {
        name: profileForm.name.trim() || undefined,
        creator: {
          handle,
          bio: profileForm.bio.trim() || null,
          trust_tier: profileForm.trust_tier.trim() || null,
          accent_color: profileForm.accent_color.trim() || null,
          audience_size_estimate: profileForm.audience_size_estimate
            ? Number(profileForm.audience_size_estimate)
            : null,
          location: profileForm.location.trim() || null,
          location_country_code: profileForm.location_country_code.trim().toUpperCase() || null,
          goals: splitList(profileForm.goals),
          audience_countries: splitList(profileForm.audience_countries).map((c) => c.toUpperCase()),
          prefer_remote: profileForm.prefer_remote,
          social_links: {
            instagram: profileForm.instagram.trim() || null,
            youtube: profileForm.youtube.trim() || null,
            telegram: profileForm.telegram.trim() || null,
            linkedin: profileForm.linkedin.trim() || null,
            twitter: profileForm.twitter.trim() || null,
            website: profileForm.website.trim() || null,
          },
        },
      });
      toast.success("Creator profile saved.");
      load();
    } catch (err) {
      toast.error(
        err instanceof ApiClientError ? err.message : "Could not save profile.",
      );
    } finally {
      setProfileBusy(false);
    }
  };

  const rawCreator = (u.creator ?? null) as {
    referral_code?: string | null;
    onboarding_completed_at?: string | null;
    payout_method?: string | null;
    payout_currency?: string | null;
  } | null;
  const accountRows: Array<[string, string]> = [
    ["Email", String(u.email ?? "—")],
    ["Link id", String(u.public_code ?? "—")],
    [
      "Roles",
      Array.isArray(u.roles)
        ? (u.roles as Array<{ name: string }>).map((r) => r.name).join(", ") || "—"
        : "—",
    ],
    ["Account status", u.is_active ? "Enabled" : "Disabled"],
    ["Email verified", u.email_verified_at ? String(u.email_verified_at).slice(0, 10) : "Not verified"],
    ["Joined", String(u.created_at ?? "").slice(0, 10) || "—"],
    ...(creator
      ? ([
          ["Approval", String(creator.approval_status ?? "pending")],
          ["Trust tier", String(creator.trust_tier ?? "—")],
          ["Referral code", String(rawCreator?.referral_code ?? "—")],
          [
            "Onboarding done",
            rawCreator?.onboarding_completed_at ? String(rawCreator.onboarding_completed_at).slice(0, 10) : "No",
          ],
          [
            "Payout method",
            [rawCreator?.payout_method, rawCreator?.payout_currency].filter(Boolean).join(" · ") || "Not set",
          ],
        ] as Array<[string, string]>)
      : []),
  ];

  const tabs: Array<{ id: Tab; label: string }> = [
    { id: "activity", label: "Activity" },
    ...(creator ? [{ id: "campaigns" as Tab, label: "Campaign URLs" }] : []),
    ...(creator ? [{ id: "countries" as Tab, label: "Click countries" }] : []),
    { id: "earnings", label: "Earnings" },
    { id: "payouts", label: "Payouts" },
    { id: "profile", label: "Profile" },
  ];

  const creatorsListHref = "/admin/users/?role=creator";

  return (
    <>
      <UserDataModal
        spec={dataSpec}
        userId={Number.isFinite(id) && id > 0 ? id : null}
        onClose={() => setDataSpec(null)}
      />
      {disableOpen ? (
        <DisableAccountModal
          target={{
            id: u.id,
            name: u.name,
            email: u.email,
            final_warning_sent_at: u.final_warning_sent_at,
          }}
          onClose={() => setDisableOpen(false)}
          onDone={load}
        />
      ) : null}
      <Link
        href={creator ? creatorsListHref : "/admin/users"}
        className="text-sm text-[#aeabe8] hover:underline"
      >
        ← {creator ? "Creators" : "Users"}
      </Link>
      <div className="mt-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            {creator ? "Creator dashboard" : "User detail"}
          </p>
          <h1 className="mt-1 text-2xl font-bold text-zinc-50">{u.name}</h1>
          <p className="text-slate-400">{u.email}</p>
          {u.public_code ? (
            <p className="mt-1 text-sm text-amber-200">
              Link id {String(u.public_code)}
            </p>
          ) : null}
        </div>
        <div className="flex flex-wrap gap-2">
          {creator ? (
            <button
              type="button"
              onClick={() => {
                setTabAndUrl("profile");
                setTimeout(
                  () => document.getElementById("user-tabs")?.scrollIntoView({ behavior: "smooth", block: "start" }),
                  50,
                );
              }}
              className="rounded-lg border border-[#6664a8]/40 bg-[#2b2940] px-3 py-1.5 text-sm font-semibold text-[#aeabe8]"
            >
              Edit profile
            </button>
          ) : null}
          <button
            type="button"
            onClick={toggleActive}
            className="rounded-lg border border-white/20 px-3 py-1.5 text-sm"
          >
            {u.is_active ? "Disable account" : "Enable account"}
          </button>
        </div>
      </div>
      <div className="mt-4 flex flex-wrap gap-2 text-sm">
        <span className="rounded-full bg-white/10 px-3 py-1">
          Roles:{" "}
          {(u.roles as Array<{ name: string }> | undefined)?.map((r) => r.name).join(", ") ||
            "none"}
        </span>
        <span className="rounded-full bg-white/10 px-3 py-1">
          {u.is_active ? "Enabled" : "Disabled"}
        </span>
        {creator ? (
          <span className="rounded-full bg-amber-500/15 px-3 py-1 text-amber-200">
            @{creator.handle ?? "creator"} · {creator.approval_status ?? "pending"}
          </span>
        ) : null}
        {employer ? (
          <span className="rounded-full bg-sky-500/15 px-3 py-1 text-sky-200">
            Employer · {employer.company_name ?? "company"}
          </span>
        ) : null}
      </div>
      {msg ? <p className="mt-2 text-sm text-amber-300">{msg}</p> : null}

      {creator ? (
        <div className="mt-6 flex flex-wrap items-end gap-3">
          <label className="min-w-[220px] flex-1 text-sm">
            <span className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Campaign
            </span>
            <select
              value={campaignKey}
              onChange={(e) => onCampaignChange(e.target.value)}
              className="w-full rounded-lg border border-white/15 bg-zinc-950 px-3 py-2 text-sm text-zinc-100"
            >
              <option value="all">All campaigns</option>
              {campaignOptions.map((row) => (
                <option key={row.key} value={row.key}>
                  {row.title}
                </option>
              ))}
            </select>
          </label>
          <p className="pb-2 text-xs text-slate-500">
            {campaignKey === "all"
              ? "Totals across every campaign"
              : `Showing ${selectedCampaign?.title ?? "selected campaign"}`}
          </p>
        </div>
      ) : null}

      <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-8">
        <StatCard
          label={campaignKey === "all" ? "Earnings" : "Campaign earnings"}
          onClick={() => openEarnings("Earnings — all time")}
          value={earnings || selectedCampaign ? formatMoney(displayNet) : "—"}
        />
        <StatCard
          label="This month"
          onClick={() => openEarnings("Earnings — this month", periodRange("month"))}
          value={
            campaignKey === "all" && earnings
              ? formatMoney(Number(earnings.month_usd ?? 0))
              : "—"
          }
        />
        <StatCard
          label="This week"
          onClick={() => openEarnings("Earnings — this week", periodRange("week"))}
          value={
            campaignKey === "all" && earnings
              ? formatMoney(Number(earnings.week_usd ?? 0))
              : "—"
          }
        />
        <StatCard
          label="Today"
          onClick={() => openEarnings("Earnings — today", periodRange("today"))}
          value={
            campaignKey === "all" && earnings
              ? formatMoney(Number(earnings.today_usd ?? 0))
              : "—"
          }
        />
        <StatCard
          label="Yesterday"
          onClick={() => openEarnings("Earnings — yesterday", periodRange("yesterday"))}
          value={
            campaignKey === "all" && earnings
              ? formatMoney(Number(earnings.yesterday_usd ?? 0))
              : "—"
          }
        />
        <StatCard
          label={campaignKey === "all" ? "Clicks" : "Campaign clicks"}
          onClick={() =>
            setDataSpec({ kind: "clicks", title: "All clicks", programId: activityProgramId })
          }
          value={displayClicks}
        />
        <StatCard
          label="Counted clicks"
          value={displayCounted}
          onClick={() =>
            setDataSpec({
              kind: "clicks",
              title: "Counted clicks",
              countedOnly: true,
              programId: activityProgramId,
            })
          }
        />
        {(
          [
            ["ppc", "PPC", "Pay Per Click"],
            ["ppr", "PPR", "Pay Per Registration"],
            ["ppl", "PPL", "Pay Per Lead"],
            ["ppa", "PPA", "Pay Per Action"],
            ["ppe", "PPE", "Pay Per Engagement"],
          ] as const
        ).map(([key, short, full]) => {
          const m = payload.models_summary?.[key];
          return (
            <StatCard
              key={key}
              label={`${short} · ${full}`}
              onClick={() => setDataSpec({ kind: "model", model: key, title: `${short} — ${full}` })}
              value={
                campaignKey === "all"
                  ? `${(m?.records ?? 0).toLocaleString()} · ${formatMoney(m?.net_usd ?? 0)}`
                  : "—"
              }
            />
          );
        })}
      </div>

      <div id="user-tabs" className="mt-6 flex flex-wrap gap-2 border-b border-white/10 pb-3">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTabAndUrl(t.id)}
            className={`rounded-full px-4 py-1.5 text-sm font-semibold transition ${
              tab === t.id
                ? "bg-amber-500 text-zinc-950"
                : "border border-white/15 bg-white/5 text-slate-300 hover:border-amber-400/40"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {creator && tab === "campaigns" ? (
        <section className="mt-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-lg font-bold">Campaign URLs</h2>
              <p className="mt-1 text-sm text-slate-400">
                {campaignUrls.length} destination
                {campaignUrls.length === 1 ? "" : "s"}
                {campaignKey === "all" ? " across all campaigns" : ""} · clicks and
                earnings per URL
              </p>
            </div>
          </div>
          <div className="mt-3 overflow-x-auto rounded-xl border border-white/10">
            <table className="w-full min-w-[720px] text-left text-sm">
              <thead className="bg-white/5 text-[11px] uppercase text-slate-500">
                <tr>
                  {campaignKey === "all" ? (
                    <th className="px-3 py-2">Campaign</th>
                  ) : null}
                  <th className="px-3 py-2">Job / title</th>
                  <th className="px-3 py-2">URL</th>
                  <th className="px-3 py-2 text-right">Clicks</th>
                  <th className="px-3 py-2 text-right">Counted</th>
                  <th className="px-3 py-2 text-right">Earnings</th>
                </tr>
              </thead>
              <tbody>
                {campaignUrls.length === 0 ? (
                  <tr>
                    <td
                      colSpan={campaignKey === "all" ? 6 : 5}
                      className="px-3 py-6 text-center text-slate-500"
                    >
                      No campaign URLs yet.
                    </td>
                  </tr>
                ) : (
                  campaignUrls.map((row, idx) => (
                    <tr
                      key={`${row.listing_id ?? "x"}-${row.url ?? ""}-${idx}`}
                      className="border-t border-white/5"
                    >
                      {campaignKey === "all" ? (
                        <td className="px-3 py-2 text-slate-300">
                          {row.campaign ?? "—"}
                        </td>
                      ) : null}
                      <td className="px-3 py-2 font-medium">
                        {row.title || "Job"}
                      </td>
                      <td className="max-w-[280px] px-3 py-2">
                        {row.url ? (
                          <a
                            href={row.url}
                            target="_blank"
                            rel="noreferrer"
                            className="block truncate text-[#aeabe8] hover:underline"
                            title={row.url}
                          >
                            {row.url}
                          </a>
                        ) : (
                          <span className="text-slate-500">—</span>
                        )}
                      </td>
                      <td className="px-3 py-2 text-right tabular-nums">
                        {Number(row.clicks ?? 0).toLocaleString()}
                      </td>
                      <td className="px-3 py-2 text-right tabular-nums">
                        {Number(row.counted_clicks ?? 0).toLocaleString()}
                      </td>
                      <td className="px-3 py-2 text-right tabular-nums font-semibold text-emerald-300">
                        {formatMoney(Number(row.net_usd ?? 0))}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}

      {creator && tab === "countries" ? (
        <section className="mt-6">
          <UserClickCountries userId={id} />
        </section>
      ) : null}

      {tab === "activity" ? (
        <section className="mt-6">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-lg font-bold">User activity</h2>
            <div className="ml-auto flex gap-2">
              {(["clicks", "signups"] as const).map((type) => (
                <button
                  key={type}
                  type="button"
                  onClick={() => {
                    setActivityType(type);
                    setClickPage(1);
                    setJobPage(1);
                    setSelectedJob(null);
                  }}
                  className={`rounded-lg px-3 py-1 text-xs font-semibold ${
                    activityType === type
                      ? "bg-emerald-500 text-zinc-950"
                      : "border border-white/20 text-slate-300"
                  }`}
                >
                  {type}
                </button>
              ))}
            </div>
          </div>

          {activityType === "clicks" && selectedJob ? (
            <>
              <div className="mt-3 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedJob(null);
                    setClickPage(1);
                  }}
                  className="text-sm text-[#aeabe8] hover:underline"
                >
                  ← All jobs
                </button>
                <div className="ml-auto">
                  <AdminExportButtons
                    filename={`user-${id}-job-${selectedJob.key.replace(/[^a-zA-Z0-9_-]+/g, "-")}-clicks`}
                    columns={USER_CLICK_EXPORT_COLUMNS}
                    rows={clicks}
                    disabled={clicks.length === 0}
                    label="Click activity"
                  />
                </div>
              </div>
              <p className="mt-2 text-sm text-slate-400">
                {clickTotal} clicks on{" "}
                <span className="font-semibold text-zinc-100">{selectedJob.title}</span>
                {campaignKey === "all"
                  ? ""
                  : ` · ${selectedCampaign?.title ?? "campaign"}`}
              </p>
              <ul className="mt-3 space-y-2 text-sm">
                {clicks.length === 0 ? (
                  <li className="text-slate-500">No click details for this job.</li>
                ) : (
                  clicks.map((ev) => {
                    const meta = ev.meta as
                      | {
                          title?: string;
                          clicked_at?: string;
                          earning_net_usd?: number;
                        }
                      | undefined;
                    const when = meta?.clicked_at || String(ev.created_at ?? "");
                    const earning =
                      meta?.earning_net_usd ??
                      (ev.earning as { net_usd?: number } | undefined)?.net_usd;
                    return (
                      <li
                        key={String(ev.id)}
                        className="rounded-lg border border-white/10 px-3 py-2"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <span className="font-medium">
                            {String(
                              (ev.listing as { title?: string })?.title ||
                                meta?.title ||
                                selectedJob.title ||
                                "Job / event",
                            )}
                          </span>
                          {earning != null ? (
                            <span className="text-xs font-semibold text-emerald-300">
                              {formatMoney(Number(earning))}
                            </span>
                          ) : null}
                        </div>
                        <span className="block text-xs text-slate-400">
                          {formatClickTime(when)} · IP{" "}
                          {String(ev.ip_address ?? "unknown")} ·{" "}
                          {String(ev.event_type)} ·{" "}
                          {ev.is_counted
                            ? "counted"
                            : String(ev.fraud_status ?? "not counted")}
                        </span>
                      </li>
                    );
                  })
                )}
              </ul>
              {clickLastPage > 1 ? (
                <div className="mt-3 flex gap-2 text-sm">
                  <button
                    type="button"
                    disabled={clickPage <= 1}
                    onClick={() => setClickPage((p) => p - 1)}
                    className="rounded border border-white/20 px-3 py-1 disabled:opacity-40"
                  >
                    Prev
                  </button>
                  <span className="text-slate-400">
                    Page {clickPage} / {clickLastPage}
                  </span>
                  <button
                    type="button"
                    disabled={clickPage >= clickLastPage}
                    onClick={() => setClickPage((p) => p + 1)}
                    className="rounded border border-white/20 px-3 py-1 disabled:opacity-40"
                  >
                    Next
                  </button>
                </div>
              ) : null}
            </>
          ) : activityType === "clicks" ? (
            <>
              <div className="mt-1 flex flex-wrap items-start justify-between gap-3">
                <p className="text-sm text-slate-400">
                  {jobTotal} jobs · clicks and earnings per job
                  {campaignKey === "all"
                    ? ""
                    : ` · ${selectedCampaign?.title ?? "campaign"}`}
                  . Click a job for full click activity.
                </p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={exportBusy || jobTotal === 0}
                    onClick={() => void exportUserJobs("csv")}
                    className="rounded-lg border border-white/20 px-3 py-2 text-sm font-semibold text-slate-200 disabled:opacity-40"
                  >
                    {exportBusy ? "Preparing…" : "Download CSV"}
                  </button>
                  <button
                    type="button"
                    disabled={exportBusy || jobTotal === 0}
                    onClick={() => void exportUserJobs("excel")}
                    className="rounded-lg border border-emerald-400/40 bg-emerald-500/10 px-3 py-2 text-sm font-semibold text-emerald-300 disabled:opacity-40"
                  >
                    {exportBusy ? "Preparing…" : "Download Excel"}
                  </button>
                </div>
              </div>
              <div className="mt-3 overflow-x-auto rounded-xl border border-white/10">
                <table className="w-full min-w-[640px] text-left text-sm">
                  <thead className="bg-white/5 text-[11px] uppercase text-slate-500">
                    <tr>
                      <th className="px-3 py-2">Job</th>
                      <th className="px-3 py-2">Campaign</th>
                      <th className="px-3 py-2 text-right">Clicks</th>
                      <th className="px-3 py-2 text-right">Counted</th>
                      <th className="px-3 py-2 text-right">Earnings</th>
                      <th className="px-3 py-2">Last click</th>
                    </tr>
                  </thead>
                  <tbody>
                    {jobs.length === 0 ? (
                      <tr>
                        <td
                          colSpan={6}
                          className="px-3 py-6 text-center text-slate-500"
                        >
                          No jobs yet.
                        </td>
                      </tr>
                    ) : (
                      jobs.map((row) => {
                        const jobKey = String(row.job_key ?? "");
                        const title = String(row.job_title ?? "Job");
                        return (
                          <tr
                            key={jobKey || title}
                            className="cursor-pointer border-t border-white/5 hover:bg-white/5"
                            onClick={() => {
                              if (!jobKey) return;
                              setSelectedJob({ key: jobKey, title });
                              setClickPage(1);
                            }}
                          >
                            <td className="px-3 py-2">
                              <div className="font-medium text-[#aeabe8]">
                                {title}
                              </div>
                              <div className="text-xs text-slate-500">
                                {String(row.company_name ?? "—")}
                              </div>
                            </td>
                            <td className="px-3 py-2 text-xs text-slate-400">
                              {String(row.campaign_title ?? "Organic / XML")}
                            </td>
                            <td className="px-3 py-2 text-right tabular-nums font-semibold">
                              {Number(row.clicks ?? 0).toLocaleString()}
                            </td>
                            <td className="px-3 py-2 text-right tabular-nums text-slate-300">
                              {Number(row.counted_clicks ?? 0).toLocaleString()}
                            </td>
                            <td className="px-3 py-2 text-right tabular-nums font-semibold text-emerald-300">
                              {formatMoney(Number(row.earned_usd ?? 0))}
                            </td>
                            <td className="px-3 py-2 text-xs text-slate-400">
                              {formatClickTime(
                                row.last_click_at
                                  ? String(row.last_click_at)
                                  : undefined,
                              )}
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
              {jobLastPage > 1 ? (
                <div className="mt-3 flex gap-2 text-sm">
                  <button
                    type="button"
                    disabled={jobPage <= 1}
                    onClick={() => setJobPage((p) => p - 1)}
                    className="rounded border border-white/20 px-3 py-1 disabled:opacity-40"
                  >
                    Prev
                  </button>
                  <span className="text-slate-400">
                    Page {jobPage} / {jobLastPage}
                  </span>
                  <button
                    type="button"
                    disabled={jobPage >= jobLastPage}
                    onClick={() => setJobPage((p) => p + 1)}
                    className="rounded border border-white/20 px-3 py-1 disabled:opacity-40"
                  >
                    Next
                  </button>
                </div>
              ) : null}
            </>
          ) : (
            <>
              <p className="mt-1 text-sm text-slate-400">
                {clickTotal} signups
                {campaignKey === "all"
                  ? " · every tracked signup for this user"
                  : ` · filtered to ${selectedCampaign?.title ?? "campaign"}`}
              </p>
              <ul className="mt-3 space-y-2 text-sm">
                {clicks.length === 0 ? (
                  <li className="text-slate-500">No signups yet.</li>
                ) : (
                  clicks.map((ev) => {
                    const meta = ev.meta as
                      | { title?: string; clicked_at?: string }
                      | undefined;
                    const when = meta?.clicked_at || String(ev.created_at ?? "");
                    return (
                      <li
                        key={String(ev.id)}
                        className="rounded-lg border border-white/10 px-3 py-2"
                      >
                        <span className="font-medium">
                          {String(
                            (ev.listing as { title?: string })?.title ||
                              meta?.title ||
                              ev.email ||
                              "Signup",
                          )}
                        </span>
                        <span className="block text-xs text-slate-400">
                          {formatClickTime(when)} ·{" "}
                          {String(ev.status ?? ev.event_type ?? "signup")}
                        </span>
                      </li>
                    );
                  })
                )}
              </ul>
              {clickLastPage > 1 ? (
                <div className="mt-3 flex gap-2 text-sm">
                  <button
                    type="button"
                    disabled={clickPage <= 1}
                    onClick={() => setClickPage((p) => p - 1)}
                    className="rounded border border-white/20 px-3 py-1 disabled:opacity-40"
                  >
                    Prev
                  </button>
                  <span className="text-slate-400">
                    Page {clickPage} / {clickLastPage}
                  </span>
                  <button
                    type="button"
                    disabled={clickPage >= clickLastPage}
                    onClick={() => setClickPage((p) => p + 1)}
                    className="rounded border border-white/20 px-3 py-1 disabled:opacity-40"
                  >
                    Next
                  </button>
                </div>
              ) : null}
            </>
          )}

          <div className="mt-8">
            <h3 className="font-bold">PPR registrations</h3>
            <ul className="mt-3 space-y-2 text-sm">
              {pprRegistrations.length === 0 ? (
                <li className="text-slate-500">None</li>
              ) : (
                pprRegistrations.map((r) => (
                  <li key={String(r.id)} className="rounded-lg border border-white/10 px-3 py-2">
                    {String(r.email)} · {String(r.status)}
                    <span className="block text-xs text-slate-400">{String(r.created_at)}</span>
                  </li>
                ))
              )}
            </ul>
          </div>
        </section>
      ) : null}

      {tab === "earnings" ? (
        <section className="mt-6 space-y-6">
          {!creator ? (
            <p className="text-sm text-slate-500">
              This account has no creator profile, so there are no creator earnings.
            </p>
          ) : (
            <>
              <div>
                <h2 className="text-lg font-bold">Earnings overview</h2>
                <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  <StatCard
                    label="Pending"
                    value={formatMoney(earnings?.pending_usd ?? 0)}
                    onClick={() => openEarnings("Earnings — pending", { status: "pending" })}
                  />
                  <StatCard
                    label="Approved"
                    value={formatMoney(earnings?.approved_usd ?? 0)}
                    onClick={() => openEarnings("Earnings — approved", { status: "approved" })}
                  />
                  <StatCard
                    label="Payable"
                    value={formatMoney(earnings?.payable_usd ?? 0)}
                    onClick={() => openEarnings("Earnings — payable", { status: "payable" })}
                  />
                  <StatCard
                    label="Paid"
                    value={formatMoney(earnings?.paid_usd ?? 0)}
                    onClick={() => openEarnings("Earnings — paid", { status: "paid" })}
                  />
                </div>
                <div className="mt-3 grid gap-3 sm:grid-cols-3">
                  <StatCard
                    label="Gross"
                    value={formatMoney(earnings?.gross_usd ?? 0)}
                    onClick={() => openEarnings("Earnings — all ledger rows")}
                  />
                  <StatCard
                    label="Net"
                    value={formatMoney(earnings?.net_usd ?? 0)}
                    onClick={() => openEarnings("Earnings — all ledger rows")}
                  />
                  <StatCard
                    label="Ledger rows"
                    value={earnings?.ledger_count ?? 0}
                    onClick={() => openEarnings("Earnings — all ledger rows")}
                  />
                </div>
              </div>

              <div>
                <h3 className="font-bold">By earning type</h3>
                <div className="mt-3 overflow-x-auto rounded-xl border border-white/10">
                  <table className="w-full min-w-[560px] text-left text-sm">
                    <thead className="bg-white/5 text-[11px] uppercase text-slate-500">
                      <tr>
                        <th className="px-3 py-2">Type</th>
                        <th className="px-3 py-2 text-right">Count</th>
                        <th className="px-3 py-2 text-right">Pending</th>
                        <th className="px-3 py-2 text-right">Paid</th>
                        <th className="px-3 py-2 text-right">Net</th>
                      </tr>
                    </thead>
                    <tbody>
                      {Object.entries(byType).map(([type, row]) => (
                        <tr key={type} className="border-t border-white/5">
                          <td className="px-3 py-2 uppercase">{type}</td>
                          <td className="px-3 py-2 text-right tabular-nums">{row.count}</td>
                          <td className="px-3 py-2 text-right tabular-nums">
                            {formatMoney(row.pending_usd)}
                          </td>
                          <td className="px-3 py-2 text-right tabular-nums">
                            {formatMoney(row.paid_usd)}
                          </td>
                          <td className="px-3 py-2 text-right tabular-nums font-semibold">
                            {formatMoney(row.net_usd)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div>
                <h3 className="font-bold">By campaign</h3>
                <p className="mt-1 text-xs text-slate-500">
                  Click a row to filter the page to that campaign.
                </p>
                <div className="mt-3 overflow-x-auto rounded-xl border border-white/10">
                  <table className="w-full min-w-[720px] text-left text-sm">
                    <thead className="bg-white/5 text-[11px] uppercase text-slate-500">
                      <tr>
                        <th className="px-3 py-2">Campaign</th>
                        <th className="px-3 py-2">Model</th>
                        <th className="px-3 py-2 text-right">Clicks</th>
                        <th className="px-3 py-2 text-right">Events</th>
                        <th className="px-3 py-2 text-right">Net</th>
                        <th className="px-3 py-2 text-right">Paid</th>
                      </tr>
                    </thead>
                    <tbody>
                      {byCampaign.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="px-3 py-6 text-center text-slate-500">
                            No campaign earnings yet.
                          </td>
                        </tr>
                      ) : (
                        byCampaign.map((row) => {
                          const key = String(
                            row.key ?? (row.id != null ? row.id : "organic"),
                          );
                          const active = campaignKey === key;
                          return (
                            <tr
                              key={key}
                              className={`cursor-pointer border-t border-white/5 hover:bg-white/5 ${
                                active ? "bg-amber-500/10" : ""
                              }`}
                              onClick={() => onCampaignChange(key)}
                            >
                              <td className="px-3 py-2">{String(row.title)}</td>
                              <td className="px-3 py-2 uppercase text-slate-400">
                                {String(row.pricing_model ?? "—")}
                              </td>
                              <td className="px-3 py-2 text-right tabular-nums">
                                {Number(row.clicks_total ?? 0).toLocaleString()}
                              </td>
                              <td className="px-3 py-2 text-right tabular-nums">
                                {Number(row.earning_count ?? 0)}
                              </td>
                              <td className="px-3 py-2 text-right tabular-nums font-semibold">
                                {formatMoney(Number(row.net_usd ?? 0))}
                              </td>
                              <td className="px-3 py-2 text-right tabular-nums">
                                {formatMoney(Number(row.paid_usd ?? 0))}
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              <div>
                <h3 className="font-bold">Recent ledger</h3>
                <ul className="mt-3 space-y-2 text-sm">
                  {recentEarnings.length === 0 ? (
                    <li className="text-slate-500">No earnings yet.</li>
                  ) : (
                    recentEarnings.map((row) => (
                      <li
                        key={String(row.id)}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-white/10 px-3 py-2"
                      >
                        <span>
                          <span className="uppercase text-amber-200">{String(row.earning_type)}</span>
                          {" · "}
                          <span className="text-slate-400">{String(row.state)}</span>
                        </span>
                        <span className="font-semibold text-emerald-300">
                          {formatMoney(Number(row.net_usd ?? 0))}
                        </span>
                      </li>
                    ))
                  )}
                </ul>
              </div>
            </>
          )}
        </section>
      ) : null}

      {tab === "payouts" ? (
        <section className="mt-6">
          <h2 className="text-lg font-bold">Payout history</h2>
          <p className="mt-1 mb-3 text-sm text-slate-400">
            Kitna click hua, kitna payout bana, aur duplicate clicks — totals
            below. Ledger filters apply to the table.
          </p>

          <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <StatCard
              label="Clicks huye"
              onClick={() => setDataSpec({ kind: "clicks", title: "All clicks" })}
              value={(activity?.clicks_total ?? 0).toLocaleString()}
            />
            <StatCard
              label="Counted clicks"
              onClick={() => setDataSpec({ kind: "clicks", title: "Counted clicks", countedOnly: true })}
              value={(activity?.clicks_counted ?? 0).toLocaleString()}
            />
            <StatCard
              label="Duplicate clicks"
              value={(activity?.clicks_duplicate ?? duplicateClicks.length).toLocaleString()}
            />
            <StatCard
              label="Payout bana (earnings)"
              onClick={() => openEarnings("Earnings credited", { txKind: "credit" })}
              value={formatMoney(
                txSummary?.credits_usd ?? earnings?.net_usd ?? 0,
              )}
            />
            <StatCard
              label="Payouts sent"
              onClick={() => openEarnings("Payouts sent", { txKind: "debit" })}
              value={formatMoney(txSummary?.debits_usd ?? 0)}
            />
          </div>

          <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard
              label="On hold"
              onClick={() => openEarnings("On hold", { status: "pending" })}
              value={formatMoney(
                txSummary?.by_status?.pending ?? earnings?.pending_usd ?? 0,
              )}
            />
            <StatCard
              label="Approved"
              onClick={() => openEarnings("Approved", { status: "approved" })}
              value={formatMoney(
                txSummary?.by_status?.approved ?? earnings?.approved_usd ?? 0,
              )}
            />
            <StatCard
              label="Ready to pay"
              onClick={() => openEarnings("Ready to pay", { status: "payable" })}
              value={formatMoney(
                txSummary?.by_status?.payable ?? earnings?.payable_usd ?? 0,
              )}
            />
            <StatCard
              label="Paid credits"
              onClick={() => openEarnings("Paid credits", { status: "paid" })}
              value={formatMoney(
                txSummary?.by_status?.paid ?? earnings?.paid_usd ?? 0,
              )}
            />
          </div>

          <div className="mb-4 flex flex-wrap items-end gap-2 rounded-xl border border-white/10 bg-zinc-950/40 p-3">
            <label className="flex flex-col gap-1 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              Type
              <select
                value={txKind}
                onChange={(e) => {
                  setTxPage(1);
                  setTxKind(e.target.value as "all" | "credit" | "debit");
                }}
                className="min-w-[140px] rounded-lg border border-white/15 bg-[#1c1b27] px-2.5 py-2 text-sm font-medium normal-case text-zinc-100"
              >
                <option value="all">All</option>
                <option value="credit">Earnings only</option>
                <option value="debit">Payouts only</option>
              </select>
            </label>
            <label className="flex flex-col gap-1 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              Status
              <select
                value={txStatus}
                onChange={(e) => {
                  setTxPage(1);
                  setTxStatus(e.target.value);
                }}
                className="min-w-[150px] rounded-lg border border-white/15 bg-[#1c1b27] px-2.5 py-2 text-sm font-medium normal-case text-zinc-100"
              >
                <option value="all">All statuses</option>
                <option value="pending">On hold</option>
                <option value="approved">Approved</option>
                <option value="payable">Ready to pay</option>
                <option value="paid">Paid</option>
              </select>
            </label>
            <label className="flex flex-col gap-1 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              From
              <input
                type="date"
                value={txDateFrom}
                onChange={(e) => {
                  setTxPage(1);
                  setTxDateFrom(e.target.value);
                }}
                className="rounded-lg border border-white/15 bg-[#1c1b27] px-2.5 py-2 text-sm font-medium normal-case text-zinc-100"
              />
            </label>
            <label className="flex flex-col gap-1 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              To
              <input
                type="date"
                value={txDateTo}
                onChange={(e) => {
                  setTxPage(1);
                  setTxDateTo(e.target.value);
                }}
                className="rounded-lg border border-white/15 bg-[#1c1b27] px-2.5 py-2 text-sm font-medium normal-case text-zinc-100"
              />
            </label>
            <label className="flex min-w-[180px] flex-1 flex-col gap-1 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              Search
              <input
                type="search"
                value={txSearch}
                placeholder="Job, title, code…"
                onChange={(e) => {
                  setTxPage(1);
                  setTxSearch(e.target.value);
                }}
                className="rounded-lg border border-white/15 bg-[#1c1b27] px-2.5 py-2 text-sm font-medium normal-case text-zinc-100 placeholder:text-slate-500"
              />
            </label>
            <button
              type="button"
              onClick={() => {
                setTxPage(1);
                setTxKind("all");
                setTxStatus("all");
                setTxDateFrom("");
                setTxDateTo("");
                setTxSearch("");
              }}
              className="rounded-lg border border-white/20 px-3 py-2 text-sm font-semibold text-slate-300 hover:border-white/40 hover:text-white"
            >
              Clear
            </button>
          </div>

          <TransactionHistory rows={tx} tone="dark" empty="No payout activity yet." />
          {txLastPage > 1 ? (
            <div className="mt-3 flex gap-2 text-sm">
              <button
                type="button"
                disabled={txPage <= 1}
                onClick={() => setTxPage((p) => p - 1)}
                className="rounded border border-white/20 px-3 py-1 disabled:opacity-40"
              >
                Prev
              </button>
              <span className="text-slate-400">
                Page {txPage} / {txLastPage} · {txTotal} rows
              </span>
              <button
                type="button"
                disabled={txPage >= txLastPage}
                onClick={() => setTxPage((p) => p + 1)}
                className="rounded border border-white/20 px-3 py-1 disabled:opacity-40"
              >
                Next
              </button>
            </div>
          ) : null}

          <div className="mt-8">
            <div className="mb-2 flex flex-wrap items-end justify-between gap-2">
              <div>
                <h3 className="text-base font-bold text-zinc-50">
                  Duplicate clicks
                </h3>
                <p className="text-sm text-slate-400">
                  Same click / IP marked as dedup — not counted for payout.
                </p>
              </div>
              <Link
                href={`/admin/activity/?panel=creator_clicks&user_id=${id}&fraud=dedup`}
                className="text-sm font-semibold text-purple-300 hover:underline"
              >
                Open all duplicates →
              </Link>
            </div>
            {duplicateClicks.length === 0 ? (
              <p className="rounded-xl border border-dashed border-white/15 px-4 py-6 text-sm text-slate-500">
                No duplicate clicks for this user.
              </p>
            ) : (
              <div className="overflow-x-auto rounded-xl border border-white/10">
                <table className="w-full min-w-[640px] text-left text-sm">
                  <thead className="bg-white/5 text-xs uppercase text-slate-400">
                    <tr>
                      <th className="px-4 py-3">Date</th>
                      <th className="px-4 py-3">Job / click</th>
                      <th className="px-4 py-3">IP</th>
                      <th className="px-4 py-3 text-right">Earning if any</th>
                    </tr>
                  </thead>
                  <tbody>
                    {duplicateClicks.map((row) => (
                      <tr
                        key={row.id}
                        className="border-t border-white/10 align-top"
                      >
                        <td className="px-4 py-3 text-slate-300">
                          {formatClickTime(row.created_at ?? undefined)}
                        </td>
                        <td className="px-4 py-3">
                          <span className="font-semibold text-zinc-100">
                            {row.job_title || "Job"}
                          </span>
                          <span className="mt-0.5 block text-xs text-slate-400">
                            Event #{row.id}
                            {row.reference_id ? ` · ${row.reference_id}` : ""}
                            {row.company_name ? ` · ${row.company_name}` : ""}
                          </span>
                          <span className="mt-1 inline-block rounded-full bg-rose-500/15 px-2 py-0.5 text-[10px] font-semibold uppercase text-rose-300">
                            duplicate
                          </span>
                        </td>
                        <td className="px-4 py-3 font-mono text-xs text-slate-400">
                          {row.ip_address || "—"}
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums">
                          {row.earning_net_usd != null ? (
                            <>
                              <span className="font-semibold text-amber-200">
                                {formatMoney(row.earning_net_usd)}
                              </span>
                              <span className="mt-0.5 block text-[11px] text-slate-500">
                                {row.earning_state || "—"}
                              </span>
                            </>
                          ) : (
                            <span className="text-slate-500">—</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </section>
      ) : null}

      {tab === "profile" ? (
        <section className="mt-6 space-y-6">
          {creator ? (
            <div className="rounded-xl border border-white/10 bg-white/5 p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-bold">Creator profile</h2>
                  <p className="mt-1 text-sm text-slate-400">
                    Approval{" "}
                    <strong
                      className={
                        creator.approval_status === "incomplete"
                          ? "text-slate-300"
                          : "text-amber-200"
                      }
                    >
                      {creator.approval_status === "incomplete"
                        ? "incomplete profile"
                        : (creator.approval_status ?? "pending")}
                    </strong>
                    {creator.approval_status === "incomplete"
                      ? " · Waiting for bio, social link, and niche"
                      : ""}
                    {creator.niches?.length
                      ? ` · Niches: ${creator.niches.map((n) => n.name).join(", ")}`
                      : ""}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => void shareCreatorProfile()}
                    className="rounded-lg border border-[#6664a8]/40 bg-[#2b2940] px-3 py-1.5 text-sm font-semibold text-[#aeabe8]"
                  >
                    Share profile
                  </button>
                  {publicProfileUrl ? (
                    <a
                      href={publicProfileUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="rounded-lg border border-white/20 px-3 py-1.5 text-sm font-semibold text-slate-200"
                    >
                      Open public page
                    </a>
                  ) : null}
                  {creator.approval_status === "pending" ||
                  creator.approval_status === "rejected" ? (
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          await adminUpdateUser(id, {
                            creator_approval_status: "approved",
                          });
                          load();
                          toast.success("Creator approved.");
                        } catch {
                          toast.error("Could not approve the creator.");
                        }
                      }}
                      className="rounded-lg bg-emerald-600 px-3 py-1.5 text-sm font-semibold"
                    >
                      Approve
                    </button>
                  ) : null}
                  {creator.approval_status === "pending" ? (
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          await adminUpdateUser(id, {
                            creator_approval_status: "rejected",
                          });
                          load();
                          toast.success("Creator rejected.");
                        } catch {
                          toast.error("Could not reject the creator.");
                        }
                      }}
                      className="rounded-lg border border-red-400/40 px-3 py-1.5 text-sm text-red-300"
                    >
                      Reject
                    </button>
                  ) : null}
                </div>
              </div>

              {publicProfileUrl ? (
                <div className="mt-3 flex flex-wrap items-center gap-2 rounded-lg border border-white/10 bg-zinc-950/40 px-3 py-2 text-sm">
                  <span className="text-slate-500">Public URL</span>
                  <code className="min-w-0 flex-1 truncate font-mono text-xs text-amber-200">
                    {publicProfileUrl}
                  </code>
                  <button
                    type="button"
                    className="rounded border border-white/20 px-2 py-1 text-xs font-semibold text-slate-200"
                    onClick={async () => {
                      try {
                        await navigator.clipboard.writeText(publicProfileUrl);
                        toast.success("Link copied.");
                      } catch {
                        toast.error("Could not copy link.");
                      }
                    }}
                  >
                    Copy
                  </button>
                </div>
              ) : null}

              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                <label className="block text-xs font-semibold uppercase text-slate-500">
                  Display name
                  <input
                    value={profileForm.name}
                    onChange={(e) =>
                      setProfileForm((p) => ({ ...p, name: e.target.value }))
                    }
                    className="mt-1 w-full rounded-lg border border-white/15 bg-[#1c1b27] px-3 py-2 text-sm font-normal normal-case text-zinc-100"
                  />
                </label>
                <label className="block text-xs font-semibold uppercase text-slate-500">
                  Handle
                  <input
                    value={profileForm.handle}
                    onChange={(e) =>
                      setProfileForm((p) => ({ ...p, handle: e.target.value }))
                    }
                    className="mt-1 w-full rounded-lg border border-white/15 bg-[#1c1b27] px-3 py-2 text-sm font-normal normal-case text-zinc-100"
                    placeholder="creatorhandle"
                  />
                </label>
                <label className="block text-xs font-semibold uppercase text-slate-500 sm:col-span-2">
                  Bio
                  <textarea
                    value={profileForm.bio}
                    onChange={(e) =>
                      setProfileForm((p) => ({ ...p, bio: e.target.value }))
                    }
                    rows={3}
                    className="mt-1 w-full rounded-lg border border-white/15 bg-[#1c1b27] px-3 py-2 text-sm font-normal normal-case text-zinc-100"
                  />
                </label>
                <label className="block text-xs font-semibold uppercase text-slate-500">
                  Trust tier
                  <input
                    value={profileForm.trust_tier}
                    onChange={(e) =>
                      setProfileForm((p) => ({
                        ...p,
                        trust_tier: e.target.value,
                      }))
                    }
                    className="mt-1 w-full rounded-lg border border-white/15 bg-[#1c1b27] px-3 py-2 text-sm font-normal normal-case text-zinc-100"
                    placeholder="standard / trusted"
                  />
                </label>
                <label className="block text-xs font-semibold uppercase text-slate-500">
                  Audience size
                  <input
                    type="number"
                    min={0}
                    value={profileForm.audience_size_estimate}
                    onChange={(e) =>
                      setProfileForm((p) => ({
                        ...p,
                        audience_size_estimate: e.target.value,
                      }))
                    }
                    className="mt-1 w-full rounded-lg border border-white/15 bg-[#1c1b27] px-3 py-2 text-sm font-normal normal-case text-zinc-100"
                  />
                </label>
                <label className="block text-xs font-semibold uppercase text-slate-500">
                  Accent color
                  <input
                    value={profileForm.accent_color}
                    onChange={(e) =>
                      setProfileForm((p) => ({
                        ...p,
                        accent_color: e.target.value,
                      }))
                    }
                    className="mt-1 w-full rounded-lg border border-white/15 bg-[#1c1b27] px-3 py-2 text-sm font-normal normal-case text-zinc-100"
                    placeholder="#6664a8"
                  />
                </label>
                <label className="block text-xs font-semibold uppercase text-slate-500">
                  Location
                  <input
                    value={profileForm.location}
                    onChange={(e) => setProfileForm((p) => ({ ...p, location: e.target.value }))}
                    className="mt-1 w-full rounded-lg border border-white/15 bg-[#1c1b27] px-3 py-2 text-sm font-normal normal-case text-zinc-100"
                    placeholder="Lucknow, India"
                  />
                </label>
                <label className="block text-xs font-semibold uppercase text-slate-500">
                  Country code
                  <input
                    maxLength={2}
                    value={profileForm.location_country_code}
                    onChange={(e) =>
                      setProfileForm((p) => ({ ...p, location_country_code: e.target.value }))
                    }
                    className="mt-1 w-full rounded-lg border border-white/15 bg-[#1c1b27] px-3 py-2 text-sm font-normal normal-case text-zinc-100"
                    placeholder="IN"
                  />
                </label>
                <label className="block text-xs font-semibold uppercase text-slate-500">
                  Audience countries (comma separated)
                  <input
                    value={profileForm.audience_countries}
                    onChange={(e) =>
                      setProfileForm((p) => ({ ...p, audience_countries: e.target.value }))
                    }
                    className="mt-1 w-full rounded-lg border border-white/15 bg-[#1c1b27] px-3 py-2 text-sm font-normal normal-case text-zinc-100"
                    placeholder="IN, US, AE"
                  />
                </label>
                <label className="block text-xs font-semibold uppercase text-slate-500">
                  Goals (comma separated)
                  <input
                    value={profileForm.goals}
                    onChange={(e) => setProfileForm((p) => ({ ...p, goals: e.target.value }))}
                    className="mt-1 w-full rounded-lg border border-white/15 bg-[#1c1b27] px-3 py-2 text-sm font-normal normal-case text-zinc-100"
                  />
                </label>
                <label className="flex items-center gap-2 text-sm text-slate-300 sm:col-span-2">
                  <input
                    type="checkbox"
                    checked={profileForm.prefer_remote}
                    onChange={(e) =>
                      setProfileForm((p) => ({ ...p, prefer_remote: e.target.checked }))
                    }
                  />
                  Prefers remote jobs
                </label>
              </div>

              <h3 className="mt-5 text-sm font-bold text-zinc-100">
                Social links
              </h3>
              <div className="mt-2 grid gap-3 sm:grid-cols-2">
                {(
                  [
                    ["instagram", "Instagram"],
                    ["youtube", "YouTube"],
                    ["telegram", "Telegram"],
                    ["linkedin", "LinkedIn"],
                    ["twitter", "X / Twitter"],
                    ["website", "Website"],
                  ] as const
                ).map(([key, label]) => (
                  <label
                    key={key}
                    className="block text-xs font-semibold uppercase text-slate-500"
                  >
                    {label}
                    <input
                      value={profileForm[key]}
                      onChange={(e) =>
                        setProfileForm((p) => ({ ...p, [key]: e.target.value }))
                      }
                      className="mt-1 w-full rounded-lg border border-white/15 bg-[#1c1b27] px-3 py-2 text-sm font-normal normal-case text-zinc-100"
                      placeholder="https://"
                    />
                  </label>
                ))}
              </div>

              <div className="mt-5 flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={profileBusy}
                  onClick={() => void saveCreatorProfile()}
                  className="rounded-lg bg-[#6664a8] px-4 py-2 text-sm font-bold text-white disabled:opacity-60"
                >
                  {profileBusy ? "Saving…" : "Save profile"}
                </button>
                <button
                  type="button"
                  onClick={() => void shareCreatorProfile()}
                  className="rounded-lg border border-white/20 px-4 py-2 text-sm font-semibold text-slate-200"
                >
                  Share profile
                </button>
              </div>
            </div>
          ) : (
            <p className="text-sm text-slate-500">
              No creator profile on this account.
            </p>
          )}

          <div className="rounded-xl border border-white/10 bg-white/5 p-4">
            <h2 className="font-bold">Account settings</h2>
            <dl className="mt-3 grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-3">
              {accountRows.map(([label, value]) => (
                <div key={label}>
                  <dt className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">{label}</dt>
                  <dd className="mt-0.5 break-all text-zinc-100">{value}</dd>
                </div>
              ))}
            </dl>
            <div className="mt-4 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={toggleActive}
                className="rounded-lg border border-white/20 px-3 py-1.5 text-sm font-semibold"
              >
                {u.is_active ? "Disable account" : "Enable account"}
              </button>
              {creator ? (
                <select
                  value={String(creator.approval_status ?? "pending")}
                  onChange={async (e) => {
                    try {
                      await adminUpdateUser(id, {
                        creator_approval_status: e.target.value as "incomplete" | "pending" | "approved" | "rejected",
                      });
                      load();
                      toast.success("Approval status updated.");
                    } catch {
                      toast.error("Could not update approval status.");
                    }
                  }}
                  className="rounded-lg border border-white/15 bg-[#1c1b27] px-3 py-1.5 text-sm text-zinc-100"
                >
                  <option value="incomplete">Approval: incomplete</option>
                  <option value="pending">Approval: pending</option>
                  <option value="approved">Approval: approved</option>
                  <option value="rejected">Approval: rejected</option>
                </select>
              ) : null}
            </div>
          </div>
          {employer ? (
            <div className="rounded-xl border border-white/10 bg-white/5 p-4">
              <h2 className="font-bold">Employer profile</h2>
              <p className="mt-2 text-sm text-slate-300">
                Company: <strong>{employer.company_name ?? "—"}</strong>
              </p>
            </div>
          ) : null}
        </section>
      ) : null}
    </>
  );
}
