"use client";

import { useEffect, useState } from "react";
import {
  adminActivity,
  adminListCommunities,
  adminPayoutTransactions,
  type AdminCommunityRow,
} from "@/lib/api/admin";
import { TransactionHistory, type TransactionRow } from "@/components/payouts/TransactionHistory";
import { AdminButton } from "@/components/admin/admin-ui";

/** What the modal should show. Opened by clicking a stat card inside a creator / publisher. */
export type UserDataSpec =
  | {
      kind: "earnings";
      title: string;
      dateFrom?: string;
      dateTo?: string;
      /** pending | approved | payable | paid */
      status?: string;
      txKind?: "credit" | "debit";
    }
  | {
      kind: "clicks";
      title: string;
      dateFrom?: string;
      dateTo?: string;
      countedOnly?: boolean;
      programId?: number | "organic";
    }
  | { kind: "signups"; title: string }
  | { kind: "model"; title: string; model: "ppc" | "ppr" | "ppl" | "ppa" | "ppe" }
  | { kind: "communities"; title: string; publisherId: number };

type Row = Record<string, unknown>;

const isoDay = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/** Date ranges used by the Today / Yesterday / This week / This month cards. */
export function periodRange(period: "today" | "yesterday" | "week" | "month") {
  const now = new Date();
  const today = isoDay(now);
  if (period === "today") return { dateFrom: today, dateTo: today };
  if (period === "yesterday") {
    const y = new Date(now);
    y.setDate(y.getDate() - 1);
    return { dateFrom: isoDay(y), dateTo: isoDay(y) };
  }
  if (period === "week") {
    const s = new Date(now);
    s.setDate(s.getDate() - ((s.getDay() + 6) % 7)); // Monday
    return { dateFrom: isoDay(s), dateTo: today };
  }
  return { dateFrom: isoDay(new Date(now.getFullYear(), now.getMonth(), 1)), dateTo: today };
}

function when(value?: string | null): string {
  if (!value) return "—";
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

function ModelTable({ rows, empty }: { rows: Row[]; empty: string }) {
  if (rows.length === 0) return <p className="py-6 text-center text-sm text-zinc-500">{empty}</p>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[560px] text-left text-sm">
        <thead className="border-b border-zinc-800 text-xs uppercase text-zinc-500">
          <tr>
            <th className="px-3 py-2 font-semibold">Job / item</th>
            <th className="px-3 py-2 font-semibold">Detail</th>
            <th className="px-3 py-2 font-semibold">Time</th>
            <th className="px-3 py-2 font-semibold">Status</th>
            <th className="px-3 py-2 text-right font-semibold">Earning</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={String(r.id ?? i)} className="border-t border-zinc-800/80">
              <td className="px-3 py-2 text-zinc-100">{String(r.title ?? "—")}</td>
              <td className="px-3 py-2 text-zinc-400">{String(r.detail || "—")}</td>
              <td className="px-3 py-2 text-zinc-400">{when(r.created_at as string | undefined)}</td>
              <td className="px-3 py-2 text-zinc-400">{String(r.status ?? "—")}</td>
              <td className="px-3 py-2 text-right tabular-nums text-emerald-300">
                {r.amount_usd != null ? `$${Number(r.amount_usd).toFixed(2)}` : "—"}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function ClickTable({ rows, empty }: { rows: Row[]; empty: string }) {
  if (rows.length === 0) return <p className="py-6 text-center text-sm text-zinc-500">{empty}</p>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[560px] text-left text-sm">
        <thead className="border-b border-zinc-800 text-xs uppercase text-zinc-500">
          <tr>
            <th className="px-3 py-2 font-semibold">Job</th>
            <th className="px-3 py-2 font-semibold">Time</th>
            <th className="px-3 py-2 font-semibold">IP</th>
            <th className="px-3 py-2 font-semibold">Event</th>
            <th className="px-3 py-2 font-semibold">Status</th>
            <th className="px-3 py-2 text-right font-semibold">Earning</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => {
            const listing = r.listing as { title?: string } | undefined;
            const meta = r.meta as
              | { title?: string; clicked_at?: string; earning_net_usd?: number }
              | undefined;
            const earning =
              meta?.earning_net_usd ?? (r.earning as { net_usd?: number } | undefined)?.net_usd;
            return (
              <tr key={String(r.id ?? i)} className="border-t border-zinc-800/80">
                <td className="px-3 py-2 text-zinc-100">{listing?.title || meta?.title || "Job"}</td>
                <td className="px-3 py-2 text-zinc-400">
                  {when(meta?.clicked_at || (r.created_at as string | undefined))}
                </td>
                <td className="px-3 py-2 font-mono text-xs text-zinc-400">
                  {String(r.ip_address ?? "—")}
                </td>
                <td className="px-3 py-2 text-zinc-400">{String(r.event_type ?? "—")}</td>
                <td className="px-3 py-2">
                  {r.is_counted ? (
                    <span className="text-emerald-400">counted</span>
                  ) : (
                    <span className="text-zinc-500">{String(r.fraud_status ?? "not counted")}</span>
                  )}
                </td>
                <td className="px-3 py-2 text-right tabular-nums text-emerald-300">
                  {earning != null ? `$${Number(earning).toFixed(2)}` : "—"}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export default function UserDataModal({
  spec,
  userId,
  onClose,
}: {
  spec: UserDataSpec | null;
  userId: number | null;
  onClose: () => void;
}) {
  const [page, setPage] = useState(1);
  const [lastPage, setLastPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [rows, setRows] = useState<Row[]>([]);
  const [communities, setCommunities] = useState<AdminCommunityRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // A new card opened: start from page 1.
  useEffect(() => {
    setPage(1);
  }, [spec]);

  useEffect(() => {
    if (!spec) return;
    const esc = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", esc);
    return () => document.removeEventListener("keydown", esc);
  }, [spec, onClose]);

  useEffect(() => {
    if (!spec) return;
    let cancelled = false;
    setLoading(true);
    setError(null);

    const done = (data: Row[], meta?: Record<string, unknown>) => {
      if (cancelled) return;
      setRows(data);
      setLastPage(Number(meta?.last_page ?? 1));
      setTotal(Number(meta?.total ?? data.length));
    };

    let req: Promise<void>;
    if (spec.kind === "communities") {
      req = adminListCommunities({ publisher_id: spec.publisherId, limit: 100 }).then((res) => {
        if (!cancelled) setCommunities(res.communities);
      });
    } else if (userId == null) {
      req = Promise.resolve();
    } else if (spec.kind === "earnings") {
      req = adminPayoutTransactions({
        user_id: userId,
        page,
        kind: spec.txKind ?? "all",
        status: spec.status ?? "all",
        date_from: spec.dateFrom,
        date_to: spec.dateTo,
      }).then(({ data, meta }) => done(data, meta as Record<string, unknown>));
    } else if (spec.kind === "clicks") {
      req = adminActivity({
        type: "clicks",
        user_id: userId,
        page,
        date_from: spec.dateFrom,
        date_to: spec.dateTo,
        program_id: spec.programId,
        is_counted: spec.countedOnly ? true : undefined,
      }).then(({ data, meta }) => done(data as Row[], meta as Record<string, unknown>));
    } else if (spec.kind === "model") {
      req = adminActivity({ type: "model", model: spec.model, user_id: userId, page }).then(
        ({ data, meta }) => done(data as Row[], meta as Record<string, unknown>),
      );
    } else {
      req = adminActivity({ type: "signups", user_id: userId, page }).then(({ data, meta }) =>
        done(data as Row[], meta as Record<string, unknown>),
      );
    }

    req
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
  }, [spec, userId, page]);

  if (!spec) return null;

  return (
    <div
      className="fixed inset-0 z-[90] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label={spec.title}
    >
      <button
        type="button"
        aria-label="Close"
        className="absolute inset-0 cursor-default bg-black/70"
        onClick={onClose}
      />
      <div className="relative flex max-h-[85vh] w-full max-w-3xl flex-col rounded-xl border border-zinc-700 bg-zinc-900 shadow-2xl">
        <div className="flex items-start justify-between gap-3 border-b border-zinc-800 px-5 py-4">
          <div>
            <h2 className="text-lg font-bold text-zinc-100">{spec.title}</h2>
            <p className="mt-0.5 text-xs text-zinc-500">
              {spec.kind === "communities"
                ? `${communities.length} communit${communities.length === 1 ? "y" : "ies"}`
                : loading && rows.length === 0
                  ? "Loading…"
                  : `${total.toLocaleString()} record${total === 1 ? "" : "s"}`}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="rounded-lg px-2 py-1 text-xl leading-none text-zinc-400 hover:bg-white/10 hover:text-zinc-100"
          >
            ×
          </button>
        </div>

        <div className="min-h-[120px] flex-1 overflow-y-auto px-5 py-4">
          {error ? <p className="text-sm text-rose-300">{error}</p> : null}

          {!error && spec.kind === "earnings" ? (
            <TransactionHistory
              rows={rows as unknown as TransactionRow[]}
              tone="dark"
              empty="No earnings found for this."
            />
          ) : null}

          {!error && spec.kind === "model" ? (
            <ModelTable rows={rows} empty={`No ${spec.model.toUpperCase()} records for this user.`} />
          ) : null}

          {!error && (spec.kind === "clicks" || spec.kind === "signups") ? (
            <ClickTable
              rows={rows}
              empty={spec.kind === "clicks" ? "No clicks found for this." : "No signups found."}
            />
          ) : null}

          {!error && spec.kind === "communities" ? (
            communities.length === 0 ? (
              <p className="py-6 text-center text-sm text-zinc-500">
                {loading ? "Loading…" : "No communities yet."}
              </p>
            ) : (
              <ul className="divide-y divide-zinc-800">
                {communities.map((c) => (
                  <li key={c.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                    <div>
                      <p className="font-semibold text-zinc-100">{c.name}</p>
                      <p className="text-xs text-zinc-500">
                        {c.code}
                        {c.category ? ` · ${c.category}` : ""}
                        {c.country_code ? ` · ${c.country_code}` : ""}
                      </p>
                    </div>
                    <div className="text-right text-xs text-zinc-400">
                      <p>
                        {c.members_active}/{c.members_total} members
                      </p>
                      <p className="uppercase tracking-wide text-zinc-500">{c.status}</p>
                    </div>
                  </li>
                ))}
              </ul>
            )
          ) : null}
        </div>

        {spec.kind !== "communities" && lastPage > 1 ? (
          <div className="flex items-center justify-between gap-3 border-t border-zinc-800 px-5 py-3 text-sm text-zinc-400">
            <AdminButton
              variant="secondary"
              disabled={page <= 1 || loading}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              Prev
            </AdminButton>
            <span className="tabular-nums">
              Page {page} / {lastPage}
            </span>
            <AdminButton
              variant="secondary"
              disabled={page >= lastPage || loading}
              onClick={() => setPage((p) => p + 1)}
            >
              Next
            </AdminButton>
          </div>
        ) : null}
      </div>
    </div>
  );
}
