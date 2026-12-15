"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import DisableAccountModal from "@/components/admin/DisableAccountModal";
import UserClickCountries from "@/components/admin/UserClickCountries";
import UserDataModal, { type UserDataSpec } from "@/components/admin/UserDataModal";
import {
  adminActivatePublisher,
  adminPublisherRecords,
  adminUpdateUser,
  type adminGetUser,
  type AdminPublisherRecord,
} from "@/lib/api/admin";
import { ApiClientError } from "@/lib/api/client";
import { formatMoney } from "@/lib/money";
import { toast } from "@/components/ui/Toast";

type Payload = Awaited<ReturnType<typeof adminGetUser>>;
type Tab = "activity" | "campaigns" | "countries" | "earnings" | "payouts" | "profile";

const TABS: Array<{ id: Tab; label: string }> = [
  { id: "activity", label: "Activity" },
  { id: "campaigns", label: "Campaigns" },
  { id: "countries", label: "Click countries" },
  { id: "earnings", label: "Earnings" },
  { id: "payouts", label: "Payouts" },
  { id: "profile", label: "Profile" },
];

const KIND_BY_TAB = {
  activity: "activity",
  campaigns: "assignments",
  earnings: "ledger",
  payouts: "withdrawals",
} as const;

const INPUT =
  "mt-1 w-full rounded-lg border border-white/15 bg-[#1c1b27] px-3 py-2 text-sm font-normal normal-case text-zinc-100";
const LABEL = "block text-xs font-semibold uppercase text-slate-500";

function Card({ label, value, onClick }: { label: string; value: string | number; onClick?: () => void }) {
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
      className="rounded-xl border border-white/10 bg-zinc-950/50 px-4 py-3 text-left transition hover:border-[#6664a8]/60 hover:bg-white/5"
    >
      {body}
    </button>
  );
}

function when(value?: string | null): string {
  if (!value) return "—";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleString(undefined, { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" });
}

function RecordsTab({ userId, kind, empty }: { userId: number; kind: "activity" | "assignments" | "ledger" | "withdrawals"; empty: string }) {
  const [rows, setRows] = useState<AdminPublisherRecord[]>([]);
  const [page, setPage] = useState(1);
  const [lastPage, setLastPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setPage(1);
  }, [kind]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    adminPublisherRecords(userId, { kind, page })
      .then(({ data, meta }) => {
        if (cancelled) return;
        const m = (meta ?? {}) as Record<string, unknown>;
        setRows(data);
        setLastPage(Number(m.last_page ?? 1));
        setTotal(Number(m.total ?? data.length));
      })
      .catch(() => {
        if (!cancelled) {
          setError("Could not load this data.");
          setRows([]);
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [userId, kind, page]);

  return (
    <div>
      <p className="text-sm text-slate-400">{loading && rows.length === 0 ? "Loading…" : `${total.toLocaleString()} record${total === 1 ? "" : "s"}`}</p>
      {error ? <p className="mt-3 text-sm text-rose-300">{error}</p> : null}
      <div className="mt-3 overflow-x-auto rounded-xl border border-white/10">
        <table className="w-full min-w-[640px] text-left text-sm">
          <thead className="bg-white/5 text-[11px] uppercase text-slate-500">
            <tr>
              <th className="px-3 py-2">Item</th>
              <th className="px-3 py-2">Detail</th>
              <th className="px-3 py-2">Time</th>
              <th className="px-3 py-2">Status</th>
              <th className="px-3 py-2 text-right">Amount</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-3 py-6 text-center text-slate-500">
                  {loading ? "Loading…" : empty}
                </td>
              </tr>
            ) : (
              rows.map((r) => (
                <tr key={r.id} className="border-t border-white/5">
                  <td className="px-3 py-2 font-medium capitalize text-zinc-100">{r.title}</td>
                  <td className="px-3 py-2 text-slate-400">{r.detail || "—"}</td>
                  <td className="px-3 py-2 text-slate-400">{when(r.created_at)}</td>
                  <td className="px-3 py-2 capitalize text-slate-300">{r.status || "—"}</td>
                  <td className="px-3 py-2 text-right tabular-nums text-emerald-300">
                    {r.amount_usd != null ? formatMoney(r.amount_usd) : "—"}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
      {lastPage > 1 ? (
        <div className="mt-3 flex items-center gap-3 text-sm">
          <button type="button" disabled={page <= 1 || loading} onClick={() => setPage((p) => Math.max(1, p - 1))} className="rounded border border-white/20 px-3 py-1 disabled:opacity-40">
            Prev
          </button>
          <span className="text-slate-400">
            Page {page} / {lastPage}
          </span>
          <button type="button" disabled={page >= lastPage || loading} onClick={() => setPage((p) => p + 1)} className="rounded border border-white/20 px-3 py-1 disabled:opacity-40">
            Next
          </button>
        </div>
      ) : null}
    </div>
  );
}

export default function AdminPublisherDetail({ payload, id, onReload }: { payload: Payload; id: number; onReload: () => void }) {
  const u = payload.user;
  const pub = payload.publisher!;
  const earnings = payload.earnings_summary;
  const activity = payload.activity_summary;
  const models = payload.models_summary;

  const [tab, setTab] = useState<Tab>("activity");
  const [dataSpec, setDataSpec] = useState<UserDataSpec | null>(null);
  const [disableOpen, setDisableOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({
    name: String(u.name ?? ""),
    display_name: String(pub.display_name ?? ""),
    country_code: String(pub.country_code ?? ""),
    network_type: String(pub.network_type ?? ""),
    social_url: String(pub.social_url ?? ""),
    website_url: String(pub.website_url ?? ""),
    integration_preference: String(pub.integration_preference ?? ""),
  });

  useEffect(() => {
    const t = new URLSearchParams(window.location.search).get("tab");
    if (t === "activity" || t === "campaigns" || t === "countries" || t === "earnings" || t === "payouts" || t === "profile") setTab(t);
  }, []);

  const goTab = (next: Tab, scroll = false) => {
    setTab(next);
    const url = new URL(window.location.href);
    url.searchParams.set("tab", next);
    window.history.replaceState({}, "", `${url.pathname}?${url.searchParams.toString()}`);
    if (scroll) {
      setTimeout(() => document.getElementById("publisher-tabs")?.scrollIntoView({ behavior: "smooth", block: "start" }), 50);
    }
  };

  const toggleActive = async () => {
    if (u.is_active) {
      setDisableOpen(true);
      return;
    }
    try {
      await adminUpdateUser(id, { is_active: true });
      onReload();
      toast.success("Account enabled.");
    } catch {
      toast.error("Could not update account status.");
    }
  };

  const save = async () => {
    setBusy(true);
    try {
      await adminUpdateUser(id, {
        name: form.name.trim() || undefined,
        publisher: {
          display_name: form.display_name.trim() || null,
          country_code: form.country_code.trim().toUpperCase() || null,
          network_type: form.network_type || null,
          social_url: form.social_url.trim() || null,
          website_url: form.website_url.trim() || null,
          integration_preference: form.integration_preference || null,
        },
      });
      toast.success("Publisher profile saved.");
      onReload();
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : "Could not save profile.");
    } finally {
      setBusy(false);
    }
  };

  const activate = async () => {
    try {
      await adminActivatePublisher(pub.id);
      toast.success("Publisher activated.");
      onReload();
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : "Could not activate the publisher.");
    }
  };

  const accountRows: Array<[string, string]> = [
    ["Email", String(u.email ?? "—")],
    ["Link id", String(u.public_code ?? "—")],
    ["Publisher code", String(pub.code ?? "—")],
    ["Username", String(pub.username ?? "—")],
    ["Account status", u.is_active ? "Enabled" : "Disabled"],
    ["Publisher status", String(pub.status ?? "—").replace(/_/g, " ")],
    ["Email verified", u.email_verified_at ? String(u.email_verified_at).slice(0, 10) : "Not verified"],
    ["Joined", String(u.created_at ?? "").slice(0, 10) || "—"],
    ["Onboarding done", pub.onboarding_completed_at ? pub.onboarding_completed_at.slice(0, 10) : "No"],
    ["Activated", pub.activated_at ? pub.activated_at.slice(0, 10) : "No"],
    ["Commission", pub.commission_percent != null ? `${pub.commission_percent}%` : "Default"],
    ["Payout method", pub.payout_method ? String(pub.payout_method).toUpperCase() : "Not set"],
    ["Communities", String(pub.communities_count ?? 0)],
    ["Members", String(pub.members_count ?? 0)],
    ["Campaign assignments", String(pub.assignments_count ?? 0)],
  ];

  const modelCards = [
    ["ppc", "PPC", "Pay Per Click"],
    ["ppr", "PPR", "Pay Per Registration"],
    ["ppl", "PPL", "Pay Per Lead"],
    ["ppa", "PPA", "Pay Per Action"],
    ["ppe", "PPE", "Pay Per Engagement"],
  ] as const;

  return (
    <>
      <UserDataModal spec={dataSpec} userId={id} onClose={() => setDataSpec(null)} />
      {disableOpen ? (
        <DisableAccountModal
          target={{ id: u.id, name: u.name, email: u.email, final_warning_sent_at: u.final_warning_sent_at }}
          onClose={() => setDisableOpen(false)}
          onDone={onReload}
        />
      ) : null}

      <Link href="/admin/publishers" className="text-sm text-[#aeabe8] hover:underline">
        ← Publishers
      </Link>
      <div className="mt-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">Publisher dashboard</p>
          <h1 className="mt-1 text-2xl font-bold text-zinc-50">{pub.display_name || u.name}</h1>
          <p className="text-slate-400">{u.email}</p>
          {u.public_code ? <p className="mt-1 text-sm text-amber-200">Link id {String(u.public_code)}</p> : null}
          <div className="mt-3 flex flex-wrap gap-2 text-xs">
            <span className="rounded-full border border-white/15 px-3 py-1">Roles: publisher</span>
            <span className="rounded-full border border-white/15 px-3 py-1">{u.is_active ? "Enabled" : "Disabled"}</span>
            <span className="rounded-full border border-white/15 px-3 py-1 capitalize">
              {String(pub.status ?? "").replace(/_/g, " ") || "status unknown"}
            </span>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => goTab("profile", true)}
            className="rounded-lg border border-[#6664a8]/40 bg-[#2b2940] px-3 py-1.5 text-sm font-semibold text-[#aeabe8]"
          >
            Edit profile
          </button>
          <button type="button" onClick={toggleActive} className="rounded-lg border border-white/20 px-3 py-1.5 text-sm">
            {u.is_active ? "Disable account" : "Enable account"}
          </button>
        </div>
      </div>

      <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-8">
        <Card label="Earnings" value={formatMoney(Number(earnings?.net_usd ?? 0))} onClick={() => goTab("earnings", true)} />
        <Card label="This month" value={formatMoney(Number(earnings?.month_usd ?? 0))} />
        <Card label="This week" value={formatMoney(Number(earnings?.week_usd ?? 0))} />
        <Card label="Today" value={formatMoney(Number(earnings?.today_usd ?? 0))} />
        <Card label="Yesterday" value={formatMoney(Number(earnings?.yesterday_usd ?? 0))} />
        <Card label="Clicks" value={Number(activity?.clicks_total ?? 0).toLocaleString()} onClick={() => goTab("activity", true)} />
        <Card label="Counted clicks" value={Number(activity?.clicks_counted ?? 0).toLocaleString()} onClick={() => goTab("countries", true)} />
        <Card label="Members" value={Number(pub.members_count ?? 0).toLocaleString()} />
        {modelCards.map(([key, short, full]) => {
          const m = models?.[key];
          return (
            <Card
              key={key}
              label={`${short} · ${full}`}
              value={`${(m?.records ?? 0).toLocaleString()} · ${formatMoney(m?.net_usd ?? 0)}`}
              onClick={() => setDataSpec({ kind: "model", model: key, title: `${short} — ${full}` })}
            />
          );
        })}
      </div>

      <div id="publisher-tabs" className="mt-6 flex flex-wrap gap-2 border-b border-white/10 pb-3">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => goTab(t.id)}
            className={`rounded-full px-4 py-1.5 text-sm font-semibold transition ${
              tab === t.id ? "bg-amber-500 text-zinc-950" : "border border-white/15 bg-white/5 text-slate-300 hover:border-amber-400/40"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === "activity" ? (
        <section className="mt-6">
          <h2 className="mb-3 text-lg font-bold">Member activity</h2>
          <RecordsTab userId={id} kind="activity" empty="No member activity yet." />
        </section>
      ) : null}

      {tab === "campaigns" ? (
        <section className="mt-6">
          <h2 className="mb-3 text-lg font-bold">Campaign assignments</h2>
          <RecordsTab userId={id} kind="assignments" empty="No campaigns assigned yet." />
        </section>
      ) : null}

      {tab === "countries" ? (
        <section className="mt-6">
          <UserClickCountries userId={id} />
        </section>
      ) : null}

      {tab === "earnings" ? (
        <section className="mt-6 space-y-4">
          <h2 className="text-lg font-bold">Earnings overview</h2>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Card label="Pending" value={formatMoney(earnings?.pending_usd ?? 0)} />
            <Card label="Approved" value={formatMoney(earnings?.approved_usd ?? 0)} />
            <Card label="Payable" value={formatMoney(earnings?.payable_usd ?? 0)} />
            <Card label="Paid" value={formatMoney(earnings?.paid_usd ?? 0)} />
          </div>
          <RecordsTab userId={id} kind="ledger" empty="No ledger entries yet." />
        </section>
      ) : null}

      {tab === "payouts" ? (
        <section className="mt-6">
          <h2 className="mb-3 text-lg font-bold">Withdrawals</h2>
          <RecordsTab userId={id} kind="withdrawals" empty="No withdrawals yet." />
        </section>
      ) : null}

      {tab === "profile" ? (
        <section className="mt-6 space-y-6">
          <div className="rounded-xl border border-white/10 bg-white/5 p-4">
            <h2 className="font-bold">Publisher profile</h2>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <label className={LABEL}>
                Account name
                <input value={form.name} onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))} className={INPUT} />
              </label>
              <label className={LABEL}>
                Display name
                <input value={form.display_name} onChange={(e) => setForm((p) => ({ ...p, display_name: e.target.value }))} className={INPUT} />
              </label>
              <label className={LABEL}>
                Country code
                <input maxLength={2} value={form.country_code} onChange={(e) => setForm((p) => ({ ...p, country_code: e.target.value }))} className={INPUT} placeholder="IN" />
              </label>
              <label className={LABEL}>
                Network type
                <select value={form.network_type} onChange={(e) => setForm((p) => ({ ...p, network_type: e.target.value }))} className={INPUT}>
                  <option value="">—</option>
                  <option value="agency">Agency</option>
                  <option value="publisher">Publisher</option>
                  <option value="affiliate">Affiliate</option>
                  <option value="community">Community</option>
                </select>
              </label>
              <label className={LABEL}>
                Integration
                <select value={form.integration_preference} onChange={(e) => setForm((p) => ({ ...p, integration_preference: e.target.value }))} className={INPUT}>
                  <option value="">—</option>
                  <option value="dashboard">Dashboard</option>
                  <option value="api">API</option>
                  <option value="xml">XML</option>
                  <option value="webhook">Webhook</option>
                </select>
              </label>
              <label className={LABEL}>
                Social URL
                <input value={form.social_url} onChange={(e) => setForm((p) => ({ ...p, social_url: e.target.value }))} className={INPUT} placeholder="https://" />
              </label>
              <label className={`${LABEL} sm:col-span-2`}>
                Website URL
                <input value={form.website_url} onChange={(e) => setForm((p) => ({ ...p, website_url: e.target.value }))} className={INPUT} placeholder="https://" />
              </label>
            </div>
            <div className="mt-5 flex flex-wrap gap-2">
              <button type="button" disabled={busy} onClick={() => void save()} className="rounded-lg bg-[#6664a8] px-4 py-2 text-sm font-bold text-white disabled:opacity-60">
                {busy ? "Saving…" : "Save profile"}
              </button>
              {pub.status !== "activated" ? (
                <button type="button" onClick={() => void activate()} className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold">
                  Activate publisher
                </button>
              ) : null}
            </div>
          </div>

          <div className="rounded-xl border border-white/10 bg-white/5 p-4">
            <h2 className="font-bold">Account settings</h2>
            <dl className="mt-3 grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-3">
              {accountRows.map(([label, value]) => (
                <div key={label}>
                  <dt className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">{label}</dt>
                  <dd className="mt-0.5 break-all capitalize text-zinc-100">{value}</dd>
                </div>
              ))}
            </dl>
            <div className="mt-4 flex flex-wrap gap-2">
              <button type="button" onClick={toggleActive} className="rounded-lg border border-white/20 px-3 py-1.5 text-sm font-semibold">
                {u.is_active ? "Disable account" : "Enable account"}
              </button>
            </div>
          </div>
        </section>
      ) : null}
    </>
  );
}
