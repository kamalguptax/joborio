"use client";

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
import { useResolvedParam } from "@/lib/hooks/useResolvedParam";
import { creatorProfilePath, STATIC_EXPORT_PLACEHOLDER } from "@/lib/staticExport";
import { SITE_URL } from "@/lib/site";
import { formatMoney } from "@/lib/money";
import { PageSkeleton } from "@/components/ui/Skeleton";
import { toast } from "@/components/ui/Toast";
import { ApiClientError } from "@/lib/api/client";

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

function StatCard({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="rounded-xl border border-white/10 bg-zinc-950/50 px-4 py-3">
      <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">{label}</p>
      <p className="mt-1 text-xl font-bold tabular-nums text-zinc-50">{value}</p>
    </div>
  );
}

type Tab = "activity" | "earnings" | "payouts" | "profile";

export default function AdminUserDetailClient() {
  const pathId = useResolvedParam("id", /^\/admin\/users\/([^/]+)/);
  const [queryId, setQueryId] = useState("");
  const idParam =
    pathId && pathId !== STATIC_EXPORT_PLACEHOLDER ? pathId : queryId;
  const id = Number(idParam);
  const [payload, setPayload] = useState<Awaited<ReturnType<typeof adminGetUser>> | null>(null);
  const [tab, setTab] = useState<Tab>("activity");
  const [activityType, setActivityType] = useState<"clicks" | "signups">("clicks");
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
  });

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    setQueryId(params.get("id")?.trim() ?? "");
    const t = params.get("tab");
    if (t === "activity" || t === "earnings" || t === "payouts" || t === "profile") {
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
        });
      })
      .catch(() => setMsg("User not found"));
  };

  useEffect(() => {
    load();
  }, [id]);

  useEffect(() => {
    if (!Number.isFinite(id) || tab !== "activity") return;
    adminActivity({ type: activityType, user_id: id, page: clickPage })
      .then(({ data, meta }) => {
        setClicks(data);
        setClickLastPage(Number(meta.last_page ?? 1));
        setClickTotal(Number(meta.total ?? 0));
      })
      .catch(() => setClicks([]));
  }, [id, clickPage, activityType, tab]);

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

  const toggleActive = async () => {
    if (!payload?.user) return;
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

  const tabs: Array<{ id: Tab; label: string }> = [
    { id: "activity", label: "Activity" },
    { id: "earnings", label: "Earnings" },
    { id: "payouts", label: "Payouts" },
    { id: "profile", label: "Profile" },
  ];

  const creatorsListHref = "/admin/users/?role=creator";

  return (
    <>
      <Link
        href={creator ? creatorsListHref : "/admin/users"}
        className="text-sm text-[#8bb7ec] hover:underline"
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
              onClick={() => setTabAndUrl("profile")}
              className="rounded-lg border border-[#2a7de1]/40 bg-[#122033] px-3 py-1.5 text-sm font-semibold text-[#8bb7ec]"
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

      <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-8">
        <StatCard
          label="Earnings"
          value={earnings ? formatMoney(earnings.net_usd) : "—"}
        />
        <StatCard
          label="This month"
          value={earnings ? formatMoney(Number(earnings.month_usd ?? 0)) : "—"}
        />
        <StatCard
          label="This week"
          value={earnings ? formatMoney(Number(earnings.week_usd ?? 0)) : "—"}
        />
        <StatCard
          label="Today"
          value={earnings ? formatMoney(Number(earnings.today_usd ?? 0)) : "—"}
        />
        <StatCard
          label="Yesterday"
          value={earnings ? formatMoney(Number(earnings.yesterday_usd ?? 0)) : "—"}
        />
        <StatCard label="Clicks" value={activity?.clicks_total ?? 0} />
        <StatCard label="Counted clicks" value={activity?.clicks_counted ?? 0} />
        <StatCard
          label="Signups / PPR"
          value={(activity?.signups_total ?? 0) + (activity?.ppr_total ?? 0)}
        />
      </div>

      <div className="mt-6 flex flex-wrap gap-2 border-b border-white/10 pb-3">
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
        <Link
          href={`/admin/activity?user_id=${id}`}
          className="rounded-full border border-white/15 px-4 py-1.5 text-sm text-slate-400 hover:text-amber-300"
        >
          Open activity page →
        </Link>
      </div>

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
          <p className="mt-1 text-sm text-slate-400">
            {clickTotal} {activityType} · every tracked event for this user
          </p>
          <ul className="mt-3 space-y-2 text-sm">
            {clicks.length === 0 ? (
              <li className="text-slate-500">No {activityType} yet.</li>
            ) : (
              clicks.map((ev) => {
                const meta = ev.meta as
                  | { title?: string; clicked_at?: string; earning_net_usd?: number }
                  | undefined;
                const when = meta?.clicked_at || String(ev.created_at ?? "");
                return (
                  <li key={String(ev.id)} className="rounded-lg border border-white/10 px-3 py-2">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <span className="font-medium">
                        {String(
                          (ev.listing as { title?: string })?.title ||
                            meta?.title ||
                            "Job / event",
                        )}
                      </span>
                      {meta?.earning_net_usd != null ? (
                        <span className="text-xs font-semibold text-emerald-300">
                          {formatMoney(Number(meta.earning_net_usd))}
                        </span>
                      ) : null}
                    </div>
                    <span className="block text-xs text-slate-400">
                      {formatClickTime(when)} · IP {String(ev.ip_address ?? "unknown")} ·{" "}
                      {String(ev.event_type)} ·{" "}
                      {ev.is_counted ? "counted" : String(ev.fraud_status ?? "not counted")}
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
                  <StatCard label="Pending" value={formatMoney(earnings?.pending_usd ?? 0)} />
                  <StatCard label="Approved" value={formatMoney(earnings?.approved_usd ?? 0)} />
                  <StatCard label="Payable" value={formatMoney(earnings?.payable_usd ?? 0)} />
                  <StatCard label="Paid" value={formatMoney(earnings?.paid_usd ?? 0)} />
                </div>
                <div className="mt-3 grid gap-3 sm:grid-cols-3">
                  <StatCard label="Gross" value={formatMoney(earnings?.gross_usd ?? 0)} />
                  <StatCard label="Net" value={formatMoney(earnings?.net_usd ?? 0)} />
                  <StatCard label="Ledger rows" value={earnings?.ledger_count ?? 0} />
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
                <div className="mt-3 overflow-x-auto rounded-xl border border-white/10">
                  <table className="w-full min-w-[640px] text-left text-sm">
                    <thead className="bg-white/5 text-[11px] uppercase text-slate-500">
                      <tr>
                        <th className="px-3 py-2">Campaign</th>
                        <th className="px-3 py-2">Model</th>
                        <th className="px-3 py-2 text-right">Events</th>
                        <th className="px-3 py-2 text-right">Net</th>
                        <th className="px-3 py-2 text-right">Paid</th>
                      </tr>
                    </thead>
                    <tbody>
                      {byCampaign.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="px-3 py-6 text-center text-slate-500">
                            No campaign earnings yet.
                          </td>
                        </tr>
                      ) : (
                        byCampaign.map((row) => (
                          <tr key={String(row.id ?? row.title)} className="border-t border-white/5">
                            <td className="px-3 py-2">{String(row.title)}</td>
                            <td className="px-3 py-2 uppercase text-slate-400">
                              {String(row.pricing_model ?? "—")}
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
                        ))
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
              value={(activity?.clicks_total ?? 0).toLocaleString()}
            />
            <StatCard
              label="Counted clicks"
              value={(activity?.clicks_counted ?? 0).toLocaleString()}
            />
            <StatCard
              label="Duplicate clicks"
              value={(activity?.clicks_duplicate ?? duplicateClicks.length).toLocaleString()}
            />
            <StatCard
              label="Payout bana (earnings)"
              value={formatMoney(
                txSummary?.credits_usd ?? earnings?.net_usd ?? 0,
              )}
            />
            <StatCard
              label="Payouts sent"
              value={formatMoney(txSummary?.debits_usd ?? 0)}
            />
          </div>

          <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard
              label="On hold"
              value={formatMoney(
                txSummary?.by_status?.pending ?? earnings?.pending_usd ?? 0,
              )}
            />
            <StatCard
              label="Approved"
              value={formatMoney(
                txSummary?.by_status?.approved ?? earnings?.approved_usd ?? 0,
              )}
            />
            <StatCard
              label="Ready to pay"
              value={formatMoney(
                txSummary?.by_status?.payable ?? earnings?.payable_usd ?? 0,
              )}
            />
            <StatCard
              label="Paid credits"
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
                className="min-w-[140px] rounded-lg border border-white/15 bg-[#0b131d] px-2.5 py-2 text-sm font-medium normal-case text-zinc-100"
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
                className="min-w-[150px] rounded-lg border border-white/15 bg-[#0b131d] px-2.5 py-2 text-sm font-medium normal-case text-zinc-100"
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
                className="rounded-lg border border-white/15 bg-[#0b131d] px-2.5 py-2 text-sm font-medium normal-case text-zinc-100"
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
                className="rounded-lg border border-white/15 bg-[#0b131d] px-2.5 py-2 text-sm font-medium normal-case text-zinc-100"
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
                className="rounded-lg border border-white/15 bg-[#0b131d] px-2.5 py-2 text-sm font-medium normal-case text-zinc-100 placeholder:text-slate-500"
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
                    className="rounded-lg border border-[#2a7de1]/40 bg-[#122033] px-3 py-1.5 text-sm font-semibold text-[#8bb7ec]"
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
                    className="mt-1 w-full rounded-lg border border-white/15 bg-[#0b131d] px-3 py-2 text-sm font-normal normal-case text-zinc-100"
                  />
                </label>
                <label className="block text-xs font-semibold uppercase text-slate-500">
                  Handle
                  <input
                    value={profileForm.handle}
                    onChange={(e) =>
                      setProfileForm((p) => ({ ...p, handle: e.target.value }))
                    }
                    className="mt-1 w-full rounded-lg border border-white/15 bg-[#0b131d] px-3 py-2 text-sm font-normal normal-case text-zinc-100"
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
                    className="mt-1 w-full rounded-lg border border-white/15 bg-[#0b131d] px-3 py-2 text-sm font-normal normal-case text-zinc-100"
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
                    className="mt-1 w-full rounded-lg border border-white/15 bg-[#0b131d] px-3 py-2 text-sm font-normal normal-case text-zinc-100"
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
                    className="mt-1 w-full rounded-lg border border-white/15 bg-[#0b131d] px-3 py-2 text-sm font-normal normal-case text-zinc-100"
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
                    className="mt-1 w-full rounded-lg border border-white/15 bg-[#0b131d] px-3 py-2 text-sm font-normal normal-case text-zinc-100"
                    placeholder="#2a7de1"
                  />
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
                      className="mt-1 w-full rounded-lg border border-white/15 bg-[#0b131d] px-3 py-2 text-sm font-normal normal-case text-zinc-100"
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
                  className="rounded-lg bg-[#2a7de1] px-4 py-2 text-sm font-bold text-white disabled:opacity-60"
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
