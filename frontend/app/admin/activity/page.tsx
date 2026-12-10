"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  adminActivity,
  adminJobConversionDetail,
  CAMPAIGN_TYPES,
} from "@/lib/api/admin";
import { formatMoney } from "@/lib/money";
import { adminUserPath } from "@/lib/staticExport";
import AdminDetailDrawer from "@/components/admin/AdminDetailDrawer";
import AdminConversionDetail, {
  type ConversionDetailRow,
} from "@/components/admin/details/AdminConversionDetail";
import AdminJobConversionDetail, {
  type JobConversionDetail,
} from "@/components/admin/details/AdminJobConversionDetail";
import AdminPartnerDetail from "@/components/admin/details/AdminPartnerDetail";
import AdminCampaignDetail from "@/components/admin/details/AdminCampaignDetail";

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

type ClickRow = {
  id: number;
  event_type?: string;
  is_counted?: boolean;
  fraud_status?: string;
  is_duplicate?: boolean;
  ip_address?: string | null;
  created_at?: string;
  geo_country?: string | null;
  source?: string | null;
  partner_type?: "creator" | "publisher" | string;
  partner_name?: string | null;
  partner_email?: string | null;
  partner_handle?: string | null;
  partner_code?: string | null;
  record_kind?: string;
  campaign_title?: string | null;
  status?: string;
  destination?: string | null;
  publisher_id?: number;
  tracking_id?: string | null;
  meta?: {
    title?: string;
    clicked_at?: string;
    duplicate_of_event_id?: number;
    reference_id?: string;
    source?: string;
    category?: string;
    destination?: string;
  };
  creator_id?: number;
  user_id?: number;
  creator_name?: string;
  creator_email?: string;
  creator_handle?: string;
  public_code?: string;
  job_title?: string;
  company_name?: string | null;
  work_category?: string | null;
  running_campaign?: {
    id: number;
    title: string;
    status?: string;
    promotion_type?: string;
    pricing_model?: string;
  } | null;
  running_campaigns?: Array<{ id: number; title: string }>;
  earning?: {
    id: number;
    net_usd: number;
    gross_usd: number;
    state: string;
    earning_type: string;
  } | null;
  email?: string;
  listing?: { title?: string } | null;
  creator?: {
    handle?: string;
    user?: { id?: number; name?: string; email?: string; public_code?: string } | null;
  } | null;
  publisher?: {
    id: number;
    code?: string | null;
    display_name?: string | null;
    username?: string | null;
  } | null;
};

type JobClickRow = {
  job_key: string;
  listing_id?: number | null;
  program_id?: number | null;
  job_title: string;
  company_name?: string | null;
  campaign_title?: string | null;
  promotion_type?: string | null;
  pricing_model?: string | null;
  work_category?: string | null;
  clicks: number;
  counted_clicks: number;
  duplicate_clicks: number;
  conversions: number;
  conversion_rate: number;
  creators: number;
  earned_usd: number;
  gross_usd: number;
  last_click_at?: string | null;
};

type Panel =
  | "conversions"
  | "jobs"
  | "creator_clicks"
  | "publisher_clicks"
  | "signups";
type SortKey = "date_desc" | "date_asc" | "earning_desc" | "earning_asc";
type PartnerFilter = "all" | "creator" | "publisher";

export default function AdminActivityPage() {
  const [panel, setPanel] = useState<Panel>("conversions");
  const [partnerFilter, setPartnerFilter] = useState<PartnerFilter>("all");
  const [fraudFilter, setFraudFilter] = useState("");
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [creatorIdFilter, setCreatorIdFilter] = useState("");
  const [jobKeyFilter, setJobKeyFilter] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [earning, setEarning] = useState("");
  const [category, setCategory] = useState("");
  const [sort, setSort] = useState<SortKey>("date_desc");
  const [userId, setUserId] = useState<number | null>(null);
  const [userName, setUserName] = useState("");
  const [rows, setRows] = useState<Array<ClickRow | JobClickRow>>([]);
  const [page, setPage] = useState(1);
  const [lastPage, setLastPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);
  const [jobDetail, setJobDetail] = useState<JobConversionDetail | null>(null);
  const [jobDetailLoading, setJobDetailLoading] = useState(false);
  const [detail, setDetail] = useState<
    | { kind: "job"; jobKey: string }
    | { kind: "conv"; row: ConversionDetailRow }
    | { kind: "partner"; id: number }
    | { kind: "campaign"; id: number }
    | null
  >(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const panelParam = params.get("panel");
    const fraud = params.get("fraud");
    const partner = params.get("partner");
    if (
      panelParam === "jobs" ||
      panelParam === "conversions" ||
      panelParam === "creator_clicks" ||
      panelParam === "publisher_clicks" ||
      panelParam === "signups"
    ) {
      setPanel(panelParam);
    } else if (panelParam === "clicks") {
      setPanel("creator_clicks");
    } else if (panelParam === "users") {
      setPanel("creator_clicks");
    }
    if (partner === "creator" || partner === "publisher" || partner === "all") {
      setPartnerFilter(partner);
    }
    if (fraud === "dedup" || fraud === "clean" || fraud === "self_click" || fraud === "trial") {
      setFraudFilter(fraud);
      setPanel("creator_clicks");
    }
  }, []);

  useEffect(() => {
    if (detail?.kind !== "job") {
      setJobDetail(null);
      return;
    }
    let cancelled = false;
    setJobDetailLoading(true);
    adminJobConversionDetail({
      job_key: detail.jobKey,
      date_from: dateFrom || undefined,
      date_to: dateTo || undefined,
    })
      .then((res) => {
        if (!cancelled) setJobDetail(res);
      })
      .catch(() => {
        if (!cancelled) setJobDetail(null);
      })
      .finally(() => {
        if (!cancelled) setJobDetailLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [detail, dateFrom, dateTo]);

  useEffect(() => {
    const handle = window.setTimeout(() => {
      setQuery(search.trim());
      setPage(1);
    }, 350);
    return () => window.clearTimeout(handle);
  }, [search]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError("");
    const type = panel === "signups" ? "signups" : "clicks";
    const creatorIdNum = Number(creatorIdFilter);
    const clickLike =
      panel === "creator_clicks" || panel === "publisher_clicks";
    adminActivity({
      type,
      view:
        panel === "jobs"
          ? "jobs"
          : panel === "conversions"
            ? "conversions"
            : panel === "publisher_clicks"
              ? "publisher_clicks"
              : panel === "creator_clicks"
                ? "creator_clicks"
                : undefined,
      partner: panel === "conversions" ? partnerFilter : undefined,
      page,
      fraud_status:
        panel === "creator_clicks" || panel === "jobs"
          ? fraudFilter || undefined
          : undefined,
      user_id: panel === "creator_clicks" && userId ? userId : undefined,
      creator_id:
        panel === "creator_clicks" &&
        Number.isFinite(creatorIdNum) &&
        creatorIdNum > 0
          ? creatorIdNum
          : undefined,
      job_key:
        panel === "creator_clicks" && jobKeyFilter ? jobKeyFilter : undefined,
      search: query || undefined,
      date_from: dateFrom || undefined,
      date_to: dateTo || undefined,
      earning:
        panel === "creator_clicks" || panel === "conversions"
          ? earning || undefined
          : undefined,
      category:
        panel === "creator_clicks" ||
        panel === "jobs" ||
        panel === "conversions"
          ? category || undefined
          : undefined,
      sort:
        panel === "creator_clicks" || panel === "conversions"
          ? sort
          : undefined,
    })
      .then(({ data, meta }) => {
        if (cancelled) return;
        setRows(data as Array<ClickRow | JobClickRow>);
        setLastPage(Number(meta.last_page ?? 1));
        setTotal(Number(meta.total ?? 0));
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setRows([]);
        setTotal(0);
        setError(err instanceof Error ? err.message : "Could not load activity.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [
    panel,
    partnerFilter,
    page,
    fraudFilter,
    userId,
    query,
    creatorIdFilter,
    jobKeyFilter,
    dateFrom,
    dateTo,
    earning,
    category,
    sort,
    reloadKey,
  ]);

  const openUser = (id: number, name: string) => {
    setUserId(id);
    setUserName(name);
    setPanel("creator_clicks");
    setPage(1);
  };

  const applyFilters = (event: React.FormEvent) => {
    event.preventDefault();
    setQuery(search.trim());
    setPage(1);
    setReloadKey((k) => k + 1);
  };

  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Conversions</h1>
          <p className="mt-1 text-sm text-[#98a6b8]">
            Full conversion records first. Creator and publisher clicks are
            separate so you can see whose traffic each row belongs to.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setReloadKey((k) => k + 1)}
          className="rounded-lg border border-white/20 px-3 py-2 text-sm font-semibold"
        >
          Refresh
        </button>
      </div>

      <div className="mt-6 flex flex-wrap gap-2">
        {(
          [
            ["conversions", "Conversions"],
            ["jobs", "By job / campaign"],
            ["creator_clicks", "Creator clicks"],
            ["publisher_clicks", "Publisher clicks"],
            ["signups", "PPR signups"],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => {
              setPanel(id);
              setJobKeyFilter("");
              setUserId(null);
              setPage(1);
            }}
            className={`rounded-lg px-4 py-2 text-sm font-semibold ${
              panel === id ? "bg-purple-600" : "border border-white/20"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      <form
        onSubmit={applyFilters}
        className="mt-4 grid gap-3 rounded-xl border border-white/10 bg-white/5 p-4 sm:grid-cols-2 lg:grid-cols-4"
      >
        <label className="block text-xs text-slate-400 sm:col-span-2">
          Search name / VIG code / job / IP
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="kamal, VIG003, job title…"
            className="mt-1 w-full rounded-lg border border-white/15 bg-black/20 px-3 py-2 text-sm"
          />
        </label>
        {panel === "creator_clicks" ? (
          <label className="block text-xs text-slate-400">
            Creator ID
            <input
              value={creatorIdFilter}
              onChange={(e) => {
                setCreatorIdFilter(e.target.value.replace(/[^\d]/g, ""));
                setPage(1);
              }}
              placeholder="e.g. 12"
              inputMode="numeric"
              className="mt-1 w-full rounded-lg border border-white/15 bg-black/20 px-3 py-2 text-sm"
            />
          </label>
        ) : null}
        {panel === "conversions" ? (
          <label className="block text-xs text-slate-400">
            Partner
            <select
              value={partnerFilter}
              onChange={(e) => {
                setPartnerFilter(e.target.value as PartnerFilter);
                setPage(1);
              }}
              className="mt-1 w-full rounded-lg border border-white/15 bg-black/20 px-3 py-2 text-sm"
            >
              <option value="all">Creator conversions</option>
              <option value="publisher">Publisher conversions</option>
            </select>
          </label>
        ) : null}
        <label className="block text-xs text-slate-400">
          From date
          <input
            type="date"
            value={dateFrom}
            onChange={(e) => {
              setDateFrom(e.target.value);
              setPage(1);
            }}
            className="mt-1 w-full rounded-lg border border-white/15 bg-black/20 px-3 py-2 text-sm"
          />
        </label>
        <label className="block text-xs text-slate-400">
          To date
          <input
            type="date"
            value={dateTo}
            onChange={(e) => {
              setDateTo(e.target.value);
              setPage(1);
            }}
            className="mt-1 w-full rounded-lg border border-white/15 bg-black/20 px-3 py-2 text-sm"
          />
        </label>
        {panel === "creator_clicks" ||
        panel === "jobs" ||
        panel === "conversions" ? (
          <>
            {panel === "creator_clicks" || panel === "conversions" ? (
              <>
                <label className="block text-xs text-slate-400">
                  Earnings
                  <select
                    value={earning}
                    onChange={(e) => {
                      setEarning(e.target.value);
                      setPage(1);
                    }}
                    className="mt-1 w-full rounded-lg border border-white/15 bg-black/20 px-3 py-2 text-sm"
                  >
                    <option value="">All earnings</option>
                    <option value="with">With earning</option>
                    <option value="without">No earning</option>
                    <option value="pending">Pending</option>
                    <option value="approved">Approved</option>
                    <option value="payable">Payable</option>
                    <option value="paid">Paid</option>
                  </select>
                </label>
                <label className="block text-xs text-slate-400">
                  Sort
                  <select
                    value={sort}
                    onChange={(e) => {
                      setSort(e.target.value as SortKey);
                      setPage(1);
                    }}
                    className="mt-1 w-full rounded-lg border border-white/15 bg-black/20 px-3 py-2 text-sm"
                  >
                    <option value="date_desc">Newest first</option>
                    <option value="date_asc">Oldest first</option>
                    <option value="earning_desc">Highest earning</option>
                    <option value="earning_asc">Lowest earning</option>
                  </select>
                </label>
              </>
            ) : null}
            <label className="block text-xs text-slate-400">
              Work category
              <select
                value={category}
                onChange={(e) => {
                  setCategory(e.target.value);
                  setPage(1);
                }}
                className="mt-1 w-full rounded-lg border border-white/15 bg-black/20 px-3 py-2 text-sm"
              >
                <option value="">All categories</option>
                {CAMPAIGN_TYPES.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.label}
                  </option>
                ))}
              </select>
            </label>
            {panel === "creator_clicks" || panel === "jobs" ? (
              <div className="flex flex-wrap items-end gap-2 sm:col-span-2 lg:col-span-4">
                {[
                  { id: "", label: "All clicks" },
                  { id: "dedup", label: "Duplicates" },
                  { id: "clean", label: "Clean" },
                  { id: "self_click", label: "Self-click" },
                  { id: "trial", label: "Trial" },
                ].map((f) => (
                  <button
                    key={f.id || "all"}
                    type="button"
                    onClick={() => {
                      setFraudFilter(f.id);
                      setPage(1);
                    }}
                    className={`rounded-lg px-3 py-2 text-xs font-semibold ${
                      fraudFilter === f.id
                        ? "bg-amber-500 text-zinc-950"
                        : "border border-white/20 text-slate-300"
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            ) : null}
          </>
        ) : null}
        <div className="flex items-end gap-2 sm:col-span-2 lg:col-span-4">
          <button
            type="submit"
            className="rounded-lg bg-purple-600 px-4 py-2 text-sm font-semibold"
          >
            Search
          </button>
          <button
            type="button"
            className="rounded-lg border border-white/20 px-4 py-2 text-sm"
            onClick={() => {
              setSearch("");
              setQuery("");
              setCreatorIdFilter("");
              setDateFrom("");
              setDateTo("");
              setEarning("");
              setCategory("");
              setSort("date_desc");
              setFraudFilter("");
              setPartnerFilter("all");
              setUserId(null);
              setUserName("");
              setJobKeyFilter("");
              setPage(1);
            }}
          >
            Reset
          </button>
        </div>
      </form>

      {panel === "creator_clicks" && userId ? (
        <p className="mt-4 text-sm text-amber-200">
          Creator clicks for {userName || `user #${userId}`}
          <button
            type="button"
            className="ml-3 underline"
            onClick={() => {
              setUserId(null);
              setUserName("");
              setPage(1);
            }}
          >
            Show every creator
          </button>
        </p>
      ) : null}

      {panel === "creator_clicks" && jobKeyFilter ? (
        <p className="mt-4 text-sm text-amber-200">
          Raw clicks for job <span className="font-mono">{jobKeyFilter}</span>
          <button
            type="button"
            className="ml-3 underline"
            onClick={() => {
              setJobKeyFilter("");
              setPanel("jobs");
              setPage(1);
            }}
          >
            Back to jobs
          </button>
        </p>
      ) : null}

      <p className="mt-4 text-sm text-slate-400">
        {loading
          ? "Loading…"
          : `${total} ${
              panel === "jobs"
                ? "jobs / campaigns"
                : panel === "conversions"
                  ? "conversion records"
                  : panel === "publisher_clicks"
                    ? "publisher clicks"
                    : panel === "creator_clicks"
                      ? "creator clicks"
                      : "records"
            }`}
      </p>
      {error ? <p className="mt-2 text-sm text-rose-300">{error}</p> : null}

      {panel === "jobs" ? (
        <div className="mt-4 overflow-x-auto rounded-xl border border-white/10">
          <table className="w-full min-w-[1100px] text-left text-sm">
            <thead className="bg-white/5 text-xs uppercase text-slate-400">
              <tr>
                <th className="px-4 py-3">Job</th>
                <th className="px-4 py-3">Campaign</th>
                <th className="px-4 py-3 text-right">Clicks</th>
                <th className="px-4 py-3 text-right">Counted</th>
                <th className="px-4 py-3 text-right">Conversions</th>
                <th className="px-4 py-3 text-right">Conv. %</th>
                <th className="px-4 py-3 text-right">Earned</th>
                <th className="px-4 py-3 text-right">Creators</th>
                <th className="px-4 py-3">Last activity</th>
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-4 py-6 text-slate-500">
                    No job / campaign traffic yet.
                  </td>
                </tr>
              ) : (
                (rows as JobClickRow[]).map((row) => (
                  <tr
                    key={row.job_key}
                    className="cursor-pointer border-t border-white/10 align-top hover:bg-[#0b131d]"
                    onClick={() => setDetail({ kind: "job", jobKey: row.job_key })}
                  >
                    <td className="px-4 py-3">
                      <div className="font-semibold text-[#8bb7ec]">
                        {row.job_title}
                      </div>
                      <div className="text-xs text-slate-400">
                        {row.company_name || "—"}
                        {row.work_category ? ` · ${row.work_category}` : ""}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-xs">
                      <div className="font-semibold text-zinc-200">
                        {row.campaign_title || "Organic / XML"}
                      </div>
                      <div className="text-slate-400">
                        {[row.pricing_model, row.promotion_type]
                          .filter(Boolean)
                          .join(" · ") || "—"}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right font-semibold tabular-nums">
                      {row.clicks.toLocaleString()}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums text-slate-300">
                      {row.counted_clicks.toLocaleString()}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums">
                      {row.conversions.toLocaleString()}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums text-slate-300">
                      {row.conversion_rate}%
                    </td>
                    <td className="px-4 py-3 text-right font-semibold tabular-nums text-emerald-300">
                      {formatMoney(row.earned_usd, "USD")}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums">
                      {row.creators.toLocaleString()}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-400">
                      {formatClickTime(row.last_click_at || undefined)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      ) : panel === "conversions" ? (
        <div className="mt-4 overflow-x-auto rounded-xl border border-white/10">
          <table className="w-full min-w-[1100px] text-left text-sm">
            <thead className="bg-white/5 text-xs uppercase text-slate-400">
              <tr>
                <th className="px-4 py-3">Conversion</th>
                <th className="px-4 py-3">Campaign</th>
                <th className="px-4 py-3">Type</th>
                <th className="px-4 py-3">Status / earning</th>
                <th className="px-4 py-3">Partner</th>
                <th className="px-4 py-3">When / IP</th>
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-6 text-slate-500">
                    No conversion records yet. Applies, PPR/PPA, and publisher
                    conversions appear here — not raw click lists.
                  </td>
                </tr>
              ) : (
                (rows as ClickRow[]).map((row) => {
                  const isPublisher = row.partner_type === "publisher";
                  const partnerName =
                    row.partner_name ||
                    row.creator_name ||
                    row.publisher?.display_name ||
                    row.creator?.user?.name ||
                    (isPublisher ? "Publisher" : "Creator");
                  const uid = row.user_id || row.creator?.user?.id;
                  return (
                    <tr
                      key={`${row.partner_type || "c"}-${row.id}`}
                      className="cursor-pointer border-t border-white/10 align-top hover:bg-[#0b131d]"
                      onClick={() => {
                        if (!isPublisher) setDetail({ kind: "conv", row });
                      }}
                    >
                      <td className="px-4 py-3">
                        <div className="font-semibold text-zinc-100">
                          {row.job_title || row.listing?.title || row.meta?.title || "Conversion"}
                        </div>
                        <div className="text-xs text-slate-400">
                          #{row.id}
                          {row.company_name ? ` · ${row.company_name}` : ""}
                          {row.work_category ? ` · ${row.work_category}` : ""}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-xs">
                        <div className="font-semibold text-zinc-200">
                          {row.campaign_title ||
                            row.running_campaign?.title ||
                            (isPublisher ? "Publisher share" : "Organic / XML")}
                        </div>
                        {row.running_campaign?.pricing_model ? (
                          <div className="text-slate-400">
                            {String(row.running_campaign.pricing_model).toUpperCase()}
                          </div>
                        ) : null}
                      </td>
                      <td className="px-4 py-3 text-xs uppercase text-slate-300">
                        {row.event_type || "—"}
                      </td>
                      <td className="px-4 py-3 text-xs">
                        {row.earning ? (
                          <>
                            <div className="font-semibold text-emerald-300">
                              {formatMoney(row.earning.net_usd, "USD")}
                            </div>
                            <div className="text-slate-400">
                              {row.earning.earning_type} · {row.earning.state}
                            </div>
                          </>
                        ) : (
                          <div className="text-slate-300">
                            {row.status || row.fraud_status || "—"}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 text-xs">
                        <span
                          className={`inline-block rounded px-1.5 py-0.5 text-[10px] font-bold uppercase ${
                            isPublisher
                              ? "bg-sky-500/20 text-sky-300"
                              : "bg-violet-500/20 text-violet-300"
                          }`}
                        >
                          {isPublisher ? "Publisher" : "Creator"}
                        </span>
                        <div className="mt-1 font-semibold text-[#8bb7ec]">
                          {partnerName}
                        </div>
                        <div className="text-slate-400">
                          {row.partner_email || row.creator_email || "—"}
                        </div>
                        {uid && !isPublisher ? (
                          <button
                            type="button"
                            className="mt-1 text-purple-300 underline"
                            onClick={(e) => {
                              e.stopPropagation();
                              setDetail({ kind: "partner", id: uid });
                            }}
                          >
                            Profile
                          </button>
                        ) : null}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-400">
                        <div>{formatClickTime(row.created_at)}</div>
                        <div>IP {row.ip_address || "none"}</div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      ) : panel === "creator_clicks" ? (
        <div className="mt-4 overflow-x-auto rounded-xl border border-white/10">
          <table className="w-full min-w-[1100px] text-left text-sm">
            <thead className="bg-white/5 text-xs uppercase text-slate-400">
              <tr>
                <th className="px-4 py-3">Creator</th>
                <th className="px-4 py-3">IDs</th>
                <th className="px-4 py-3">Click / job</th>
                <th className="px-4 py-3">Campaign</th>
                <th className="px-4 py-3">Category</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Earning</th>
                <th className="px-4 py-3">When / IP</th>
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-6 text-slate-500">
                    No creator clicks yet. These are AttributionEvent rows from
                    creator share / tracking links.
                  </td>
                </tr>
              ) : (
                (rows as ClickRow[]).map((row) => {
                  const name =
                    row.creator_name ||
                    row.creator?.user?.name ||
                    row.creator_email ||
                    (row.creator_handle ? `@${row.creator_handle}` : "Unknown");
                  const code = row.public_code || row.creator?.user?.public_code || "—";
                  const uid = row.user_id || row.creator?.user?.id;
                  const extraCampaigns = (row.running_campaigns ?? []).filter(
                    (c) => c.id !== row.running_campaign?.id,
                  );
                  return (
                    <tr
                      key={row.id}
                      className="cursor-pointer border-t border-white/10 align-top hover:bg-[#0b131d]"
                      onClick={() => setDetail({ kind: "conv", row })}
                    >
                      <td className="px-4 py-3">
                        <span className="mb-1 inline-block rounded bg-violet-500/20 px-1.5 py-0.5 text-[10px] font-bold uppercase text-violet-300">
                          Creator
                        </span>
                        <button
                          type="button"
                          className="block text-left font-semibold text-[#8bb7ec]"
                          onClick={(e) => {
                            e.stopPropagation();
                            if (uid) setDetail({ kind: "partner", id: uid });
                          }}
                        >
                          {name}
                        </button>
                        <div className="text-xs text-slate-400">
                          {row.creator_email || "—"}
                          {row.creator_handle ? ` · @${row.creator_handle}` : ""}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-300">
                        <div>Event #{row.id}</div>
                        <div>User #{uid ?? "—"}</div>
                        <div>Creator #{row.creator_id ?? "—"}</div>
                        <div className="text-amber-200">{code}</div>
                        {uid ? (
                          <Link
                            href={adminUserPath(uid)}
                            className="text-purple-300 underline"
                          >
                            Profile
                          </Link>
                        ) : null}
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-semibold text-zinc-100">
                          {row.job_title || row.listing?.title || row.meta?.title || "Job"}
                        </div>
                        <div className="text-xs text-slate-400">
                          {row.company_name || "—"} · {row.event_type}
                          {row.meta?.reference_id ? ` · ${row.meta.reference_id}` : ""}
                        </div>
                        {(row.source || row.meta?.source) ? (
                          <div className="text-[11px] text-slate-500">
                            via {row.source || row.meta?.source}
                          </div>
                        ) : null}
                      </td>
                      <td className="px-4 py-3 text-xs">
                        {row.running_campaign ? (
                          <>
                            <div className="font-semibold text-zinc-200">
                              {row.running_campaign.title}
                            </div>
                            <div className="text-slate-400">
                              #{row.running_campaign.id} · {row.running_campaign.status} ·{" "}
                              {row.running_campaign.pricing_model}
                            </div>
                            {extraCampaigns.length ? (
                              <div className="mt-1 text-slate-500">
                                +{extraCampaigns.length} more:{" "}
                                {extraCampaigns.map((c) => c.title).join(", ")}
                              </div>
                            ) : null}
                          </>
                        ) : (
                          <span className="text-slate-500">Organic / XML</span>
                        )}
                      </td>
                      <td className="px-4 py-3 uppercase text-xs text-slate-300">
                        {row.work_category || row.meta?.category || "—"}
                      </td>
                      <td className="px-4 py-3 text-xs">
                        <div>
                          {row.is_duplicate || row.fraud_status === "dedup" ? (
                            <span className="text-amber-300">Duplicate</span>
                          ) : row.is_counted ? (
                            <span className="text-emerald-400">Counted</span>
                          ) : (
                            <span className="text-slate-400">Not counted</span>
                          )}
                        </div>
                        <div className="text-slate-500">{row.fraud_status || "—"}</div>
                      </td>
                      <td className="px-4 py-3 text-xs">
                        {row.earning ? (
                          <>
                            <div className="font-semibold text-emerald-300">
                              {formatMoney(row.earning.net_usd, "USD")}
                            </div>
                            <div className="text-slate-400">
                              {row.earning.earning_type} · {row.earning.state}
                            </div>
                          </>
                        ) : (
                          <span className="text-slate-500">—</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-400">
                        <div>{formatClickTime(row.meta?.clicked_at ?? row.created_at)}</div>
                        <div>IP {row.ip_address || "none"}</div>
                        {row.geo_country ? <div>{row.geo_country}</div> : null}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      ) : panel === "publisher_clicks" ? (
        <div className="mt-4 overflow-x-auto rounded-xl border border-white/10">
          <table className="w-full min-w-[1000px] text-left text-sm">
            <thead className="bg-white/5 text-xs uppercase text-slate-400">
              <tr>
                <th className="px-4 py-3">Publisher</th>
                <th className="px-4 py-3">Click / job</th>
                <th className="px-4 py-3">Campaign</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">When / IP</th>
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-6 text-slate-500">
                    No publisher clicks yet. These come from network member /
                    publisher share links (`member_activity_events`).
                  </td>
                </tr>
              ) : (
                (rows as ClickRow[]).map((row) => (
                  <tr
                    key={`pub-${row.id}`}
                    className="border-t border-white/10 align-top"
                  >
                    <td className="px-4 py-3">
                      <span className="mb-1 inline-block rounded bg-sky-500/20 px-1.5 py-0.5 text-[10px] font-bold uppercase text-sky-300">
                        Publisher
                      </span>
                      <div className="font-semibold text-[#8bb7ec]">
                        {row.partner_name ||
                          row.publisher?.display_name ||
                          row.publisher?.username ||
                          "Publisher"}
                      </div>
                      <div className="text-xs text-slate-400">
                        {row.partner_email || "—"}
                        {row.publisher_id ? ` · PUB-${row.publisher_id}` : ""}
                        {row.partner_code ? ` · ${row.partner_code}` : ""}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-semibold text-zinc-100">
                        {row.job_title || row.meta?.title || "Link"}
                      </div>
                      <div className="text-xs text-slate-400">
                        {row.event_type}
                        {row.tracking_id ? ` · ${row.tracking_id}` : ""}
                      </div>
                      {row.destination || row.meta?.destination ? (
                        <div className="mt-1 max-w-xs truncate text-[11px] text-slate-500">
                          {row.destination || row.meta?.destination}
                        </div>
                      ) : null}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-300">
                      {row.campaign_title || "Publisher share"}
                    </td>
                    <td className="px-4 py-3 text-xs">
                      <div
                        className={
                          row.is_counted ? "text-emerald-400" : "text-slate-400"
                        }
                      >
                        {row.status || row.fraud_status || "—"}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-400">
                      <div>{formatClickTime(row.created_at)}</div>
                      <div>IP {row.ip_address || "none"}</div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      ) : (
        <ul className="mt-4 space-y-2 text-sm">
          {rows.length === 0 ? (
            <li className="text-slate-500">No signups yet.</li>
          ) : (
            (rows as ClickRow[]).map((row) => (
              <li key={String(row.id)} className="rounded-xl border border-white/10 bg-white/5 p-4">
                {String(row.email)} · {String(row.status)} ·{" "}
                {row.job_title || row.listing?.title || "Listing"}
                <div className="mt-1 text-xs text-slate-400">
                  {row.creator_name || row.creator?.user?.name || "Creator"} ·{" "}
                  {formatClickTime(row.created_at)}
                </div>
              </li>
            ))
          )}
        </ul>
      )}

      {lastPage > 1 ? (
        <div className="mt-6 flex gap-2">
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => setPage((p) => p - 1)}
            className="rounded border border-white/20 px-3 py-1 text-sm disabled:opacity-40"
          >
            Prev
          </button>
          <span className="text-sm text-slate-400">
            Page {page} / {lastPage}
          </span>
          <button
            type="button"
            disabled={page >= lastPage}
            onClick={() => setPage((p) => p + 1)}
            className="rounded border border-white/20 px-3 py-1 text-sm disabled:opacity-40"
          >
            Next
          </button>
        </div>
      ) : null}

      <AdminDetailDrawer open={!!detail} onClose={() => setDetail(null)}>
        {detail?.kind === "job" ? (
          <AdminJobConversionDetail
            data={jobDetail}
            loading={jobDetailLoading}
            onOpenPartner={(id) => setDetail({ kind: "partner", id })}
            onOpenCampaign={(id) => setDetail({ kind: "campaign", id })}
            onViewClicks={(jobKey) => {
              setJobKeyFilter(jobKey);
              setPanel("creator_clicks");
              setPage(1);
              setDetail(null);
            }}
          />
        ) : null}
        {detail?.kind === "conv" ? (
          <AdminConversionDetail
            row={detail.row}
            onOpenPartner={(id) => setDetail({ kind: "partner", id })}
            onOpenCampaign={(id) => setDetail({ kind: "campaign", id })}
          />
        ) : null}
        {detail?.kind === "partner" ? (
          <AdminPartnerDetail
            userId={detail.id}
            onOpenCampaign={(id) => setDetail({ kind: "campaign", id })}
          />
        ) : null}
        {detail?.kind === "campaign" ? (
          <AdminCampaignDetail
            programId={detail.id}
            onOpenBrand={(id) => setDetail({ kind: "partner", id })}
          />
        ) : null}
      </AdminDetailDrawer>
    </>
  );
}
