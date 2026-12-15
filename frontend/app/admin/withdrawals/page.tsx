"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { ApiClientError } from "@/lib/api/client";
import {
  adminListWithdrawals,
  adminPayWithdrawal,
  adminRejectWithdrawal,
  type AdminWithdrawalRow,
} from "@/lib/api/admin";
import {
  AdminAlert,
  AdminButton,
  AdminInput,
  AdminPageHeader,
  AdminSelect,
  AdminTableWrap,
} from "@/components/admin/admin-ui";
import AdminExportButtons from "@/components/admin/AdminExportButtons";
import { TableSkeleton } from "@/components/ui/Skeleton";
import { toast } from "@/components/ui/Toast";

type TabKey = "pending" | "approved" | "rejected" | "all";

const TABS: { key: TabKey; label: string; empty: string }[] = [
  { key: "pending", label: "Pending", empty: "No pending withdrawal requests." },
  { key: "approved", label: "Approved", empty: "No approved withdrawals yet." },
  { key: "rejected", label: "Rejected", empty: "No rejected withdrawals." },
  { key: "all", label: "All", empty: "No withdrawal requests found." },
];

// "Approved" covers everything the admin has accepted: approved and paid out.
function tabOf(status: string): TabKey | "other" {
  if (status === "pending") return "pending";
  if (status === "approved" || status === "paid") return "approved";
  if (status === "rejected") return "rejected";
  return "other"; // cancelled by the user
}

function money(n: number | null | undefined) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 2,
  }).format(Number(n) || 0);
}

function formatDate(iso?: string | null) {
  if (!iso) return "—";
  return new Date(iso).toLocaleString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

const STATUS_STYLE: Record<string, { label: string; cls: string }> = {
  pending: { label: "Pending", cls: "bg-amber-500/15 text-amber-300" },
  approved: { label: "Approved", cls: "bg-emerald-500/15 text-emerald-300" },
  paid: { label: "Paid", cls: "bg-emerald-500/15 text-emerald-300" },
  rejected: { label: "Rejected", cls: "bg-red-500/15 text-red-300" },
  cancelled: { label: "Cancelled", cls: "bg-zinc-700/60 text-zinc-300" },
};

function StatusBadge({ status }: { status: string }) {
  const s = STATUS_STYLE[status] ?? {
    label: status,
    cls: "bg-zinc-700/60 text-zinc-300",
  };
  return (
    <span
      className={`inline-flex rounded-full px-2.5 py-1 text-[11px] font-semibold ${s.cls}`}
    >
      {s.label}
    </span>
  );
}

function methodLabel(m?: string | null) {
  if (m === "upi") return "UPI";
  if (m === "bank_transfer") return "Bank transfer";
  if (m === "paypal") return "PayPal";
  return m || "—";
}

function roleLabel(r: string) {
  if (r === "network_member") return "Network member";
  return r.charAt(0).toUpperCase() + r.slice(1);
}

export default function AdminWithdrawalsPage() {
  const [rows, setRows] = useState<AdminWithdrawalRow[]>([]);
  const [tab, setTab] = useState<TabKey>("pending");
  const [role, setRole] = useState("all");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  // Pay panel
  const [payRow, setPayRow] = useState<AdminWithdrawalRow | null>(null);
  const [evidenceFile, setEvidenceFile] = useState<File | null>(null);
  const [evidenceNote, setEvidenceNote] = useState("");
  const [externalRef, setExternalRef] = useState("");
  const [payNote, setPayNote] = useState("");

  // Reject dialog
  const [rejectRow, setRejectRow] = useState<AdminWithdrawalRow | null>(null);
  const [rejectNote, setRejectNote] = useState("");

  const load = useCallback(() => {
    setLoading(true);
    setError(null);
    // Load every status once; the tabs filter and count on the client.
    adminListWithdrawals({
      role: role === "all" ? undefined : role,
      limit: 100,
    })
      .then((res) => setRows(res.withdrawals ?? []))
      .catch((err) => {
        setRows([]);
        setError(
          err instanceof ApiClientError
            ? err.message
            : "Could not load withdrawals. Run pending migrations if the table is missing.",
        );
      })
      .finally(() => setLoading(false));
  }, [role]);

  useEffect(() => {
    load();
  }, [load]);

  const counts = useMemo(() => {
    const c: Record<TabKey, number> = {
      pending: 0,
      approved: 0,
      rejected: 0,
      all: rows.length,
    };
    for (const r of rows) {
      const t = tabOf(r.status);
      if (t !== "other") c[t] += 1;
    }
    return c;
  }, [rows]);

  const visible = useMemo(
    () => (tab === "all" ? rows : rows.filter((r) => tabOf(r.status) === tab)),
    [rows, tab],
  );

  const closePay = () => {
    setPayRow(null);
    setEvidenceFile(null);
    setEvidenceNote("");
    setExternalRef("");
    setPayNote("");
  };

  const switchTab = (key: TabKey) => {
    setTab(key);
    closePay();
  };

  const submitPay = async () => {
    if (!payRow) return;
    if (!evidenceFile) {
      toast.error("Upload payment evidence before marking paid.");
      return;
    }
    setBusy(true);
    try {
      await adminPayWithdrawal(payRow.id, {
        evidence: evidenceFile,
        evidence_note: evidenceNote || undefined,
        external_reference: externalRef || undefined,
        admin_note: payNote || undefined,
      });
      toast.success("Withdrawal marked as paid.");
      closePay();
      load();
    } catch (err) {
      toast.error(
        err instanceof ApiClientError ? err.message : "Could not pay withdrawal.",
      );
    } finally {
      setBusy(false);
    }
  };

  const submitReject = async () => {
    if (!rejectRow) return;
    setBusy(true);
    try {
      await adminRejectWithdrawal(rejectRow.id, {
        admin_note: rejectNote.trim() || undefined,
      });
      toast.success("Withdrawal rejected.");
      if (payRow?.id === rejectRow.id) closePay();
      setRejectRow(null);
      setRejectNote("");
      load();
    } catch (err) {
      toast.error(
        err instanceof ApiClientError && err.status >= 500
          ? `Reject failed on the server (${err.status}). The list was refreshed - check if it was rejected, then see storage/logs/laravel.log.`
          : err instanceof ApiClientError
            ? err.message
            : "Could not reject withdrawal.",
        8000,
      );
      // The request may still have gone through on the server: refresh the list.
      setRejectRow(null);
      load();
    } finally {
      setBusy(false);
    }
  };

  const showActions = tab === "pending" || tab === "all";

  return (
    <>
      <AdminPageHeader
        title="Withdrawals"
        description="Creator and publisher withdrawal requests."
        actions={
          <AdminExportButtons
            filename="withdrawals"
            columns={[
              { key: "id", label: "ID", value: (r) => r.id },
              { key: "who", label: "Name", value: (r) => r.user?.name || "" },
              { key: "email", label: "Email", value: (r) => r.user?.email || "" },
              { key: "role", label: "Role", value: (r) => r.role ?? "" },
              {
                key: "amount",
                label: "Amount USD",
                value: (r) => Number(r.amount_usd ?? 0),
              },
              { key: "status", label: "Status", value: (r) => r.status ?? "" },
              { key: "created", label: "Created", value: (r) => r.created_at ?? "" },
            ]}
            rows={visible}
          />
        }
      />

      {/* Tabs + filters */}
      <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div
          role="tablist"
          aria-label="Withdrawal status"
          className="flex w-full gap-1 overflow-x-auto rounded-xl border border-zinc-800 bg-[#15141e] p-1 sm:w-auto"
        >
          {TABS.map((t) => {
            const active = tab === t.key;
            return (
              <button
                key={t.key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => switchTab(t.key)}
                className={`flex shrink-0 items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-semibold transition focus:outline-none focus-visible:ring-2 focus-visible:ring-[#8785d6]/50 ${
                  active
                    ? "bg-[#2b2940] text-zinc-50"
                    : "text-zinc-400 hover:bg-zinc-800/60 hover:text-zinc-100"
                }`}
              >
                {t.label}
                <span
                  className={`min-w-[22px] rounded-full px-1.5 py-0.5 text-center text-[11px] font-bold ${
                    active
                      ? "bg-[#8785d6]/25 text-[#c9c7f5]"
                      : t.key === "pending" && counts.pending > 0
                        ? "bg-amber-500/15 text-amber-300"
                        : "bg-zinc-800 text-zinc-400"
                  }`}
                >
                  {counts[t.key]}
                </span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2">
          <AdminSelect
            aria-label="Filter by role"
            className="!w-auto min-w-[150px]"
            value={role}
            onChange={(e) => {
              setRole(e.target.value);
              closePay();
            }}
          >
            <option value="all">All roles</option>
            <option value="creator">Creator</option>
            <option value="publisher">Publisher</option>
          </AdminSelect>
          <AdminButton type="button" variant="secondary" onClick={load}>
            Refresh
          </AdminButton>
        </div>
      </div>

      {/* Pay panel */}
      {payRow ? (
        <div className="mt-4 rounded-2xl border border-[#6664a8]/40 bg-[#1b1a28] p-4 sm:p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-sm font-semibold text-zinc-100">
                Pay {money(payRow.amount_usd)} to {payRow.user?.name || "user"}
              </p>
              <p className="mt-0.5 text-xs text-zinc-400">
                {methodLabel(payRow.payout_method)} ·{" "}
                {Object.values(payRow.payout_details || {})
                  .filter(Boolean)
                  .join(" · ")}
              </p>
            </div>
            <AdminButton variant="ghost" onClick={closePay} disabled={busy}>
              Cancel
            </AdminButton>
          </div>

          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <label className="text-xs font-semibold text-zinc-400">
              Payment evidence (required)
              <input
                type="file"
                accept=".pdf,image/jpeg,image/png,image/webp"
                className="mt-1 block w-full text-xs text-zinc-300 file:mr-3 file:rounded-lg file:border-0 file:bg-[#2b2940] file:px-3 file:py-2 file:text-xs file:font-semibold file:text-zinc-100"
                onChange={(e) => setEvidenceFile(e.target.files?.[0] ?? null)}
              />
            </label>
            <label className="text-xs font-semibold text-zinc-400">
              Evidence note
              <AdminInput
                value={evidenceNote}
                onChange={(e) => setEvidenceNote(e.target.value)}
                className="mt-1"
              />
            </label>
            <label className="text-xs font-semibold text-zinc-400">
              Transaction reference
              <AdminInput
                value={externalRef}
                onChange={(e) => setExternalRef(e.target.value)}
                className="mt-1"
              />
            </label>
            <label className="text-xs font-semibold text-zinc-400">
              Admin note
              <AdminInput
                value={payNote}
                onChange={(e) => setPayNote(e.target.value)}
                className="mt-1"
              />
            </label>
          </div>

          <div className="mt-4 flex justify-end">
            <AdminButton
              disabled={busy || !evidenceFile}
              onClick={() => void submitPay()}
            >
              {busy ? "Working…" : "Mark as paid"}
            </AdminButton>
          </div>
        </div>
      ) : null}

      {error ? (
        <div className="mt-4">
          <AdminAlert tone="error">{error}</AdminAlert>
        </div>
      ) : null}

      <div className="mt-4">
        {loading ? (
          <TableSkeleton rows={6} cols={7} />
        ) : visible.length === 0 ? (
          <AdminAlert tone="info">
            {TABS.find((t) => t.key === tab)?.empty}
          </AdminAlert>
        ) : (
          <AdminTableWrap>
            <thead className="border-b border-zinc-800 text-xs text-zinc-500">
              <tr>
                <th className="px-4 py-3 font-semibold">User</th>
                <th className="px-4 py-3 font-semibold">Role</th>
                <th className="px-4 py-3 font-semibold">Amount</th>
                <th className="px-4 py-3 font-semibold">Method</th>
                <th className="px-4 py-3 font-semibold">Status</th>
                <th className="px-4 py-3 font-semibold">Requested</th>
                <th className="px-4 py-3 font-semibold">
                  {tab === "approved"
                    ? "Paid on"
                    : tab === "rejected"
                      ? "Reason"
                      : showActions
                        ? "Action"
                        : ""}
                </th>
              </tr>
            </thead>
            <tbody>
              {visible.map((row) => (
                <tr
                  key={row.id}
                  className={`border-t border-zinc-800/80 ${
                    payRow?.id === row.id ? "bg-[#8785d6]/5" : ""
                  }`}
                >
                  <td className="px-4 py-3">
                    <p className="font-semibold text-zinc-100">
                      {row.user?.name || "—"}
                    </p>
                    <p className="text-xs text-zinc-500">{row.user?.email}</p>
                  </td>
                  <td className="px-4 py-3 text-zinc-300">
                    {roleLabel(row.role)}
                  </td>
                  <td className="px-4 py-3 font-semibold text-zinc-100">
                    {money(row.amount_usd)}
                  </td>
                  <td className="px-4 py-3 text-sm">
                    <p className="text-zinc-200">
                      {methodLabel(row.payout_method)}
                    </p>
                    <p className="max-w-[240px] truncate text-xs text-zinc-500">
                      {Object.values(row.payout_details || {})
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                  </td>
                  <td className="px-4 py-3">
                    <StatusBadge status={row.status} />
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-xs text-zinc-500">
                    {formatDate(row.created_at)}
                  </td>
                  <td className="px-4 py-3">
                    {row.status === "pending" ? (
                      <div className="flex gap-2">
                        <AdminButton
                          className="!px-3 !py-1.5 text-xs"
                          disabled={busy}
                          onClick={() => {
                            setPayRow(row);
                            window.scrollTo({ top: 0, behavior: "smooth" });
                          }}
                        >
                          Pay
                        </AdminButton>
                        <AdminButton
                          variant="secondary"
                          className="!px-3 !py-1.5 text-xs !text-rose-300"
                          disabled={busy}
                          onClick={() => {
                            setRejectRow(row);
                            setRejectNote("");
                          }}
                        >
                          Reject
                        </AdminButton>
                      </div>
                    ) : row.status === "paid" ? (
                      <span className="text-xs text-zinc-400">
                        {formatDate(row.paid_at)}
                        {row.external_reference ? (
                          <span className="block text-zinc-500">
                            Ref: {row.external_reference}
                          </span>
                        ) : null}
                      </span>
                    ) : row.status === "rejected" ? (
                      <span className="block max-w-[220px] truncate text-xs text-zinc-500">
                        {row.admin_note || "No reason given"}
                      </span>
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </AdminTableWrap>
        )}
      </div>

      {/* Reject dialog */}
      {rejectRow ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Reject withdrawal"
          onClick={() => !busy && setRejectRow(null)}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-zinc-800 bg-[#15141e] p-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 className="text-base font-semibold text-zinc-50">
              Reject {money(rejectRow.amount_usd)} withdrawal?
            </h2>
            <p className="mt-1 text-sm text-zinc-400">
              {rejectRow.user?.name || "The user"} will be notified. The amount
              goes back to their available balance.
            </p>
            <label className="mt-4 block text-xs font-semibold text-zinc-400">
              Reason (optional)
              <textarea
                value={rejectNote}
                onChange={(e) => setRejectNote(e.target.value)}
                rows={3}
                maxLength={1000}
                className="mt-1 w-full rounded-[10px] border border-[#34324a] bg-[#0f0e16] px-3.5 py-2.5 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-[#8785d6] focus:outline-none focus:ring-[3px] focus:ring-[#8785d6]/20"
                placeholder="e.g. UPI ID is incorrect"
              />
            </label>
            <div className="mt-4 flex justify-end gap-2">
              <AdminButton
                variant="secondary"
                disabled={busy}
                onClick={() => setRejectRow(null)}
              >
                Keep pending
              </AdminButton>
              <AdminButton
                variant="danger"
                disabled={busy}
                onClick={() => void submitReject()}
              >
                {busy ? "Rejecting…" : "Reject withdrawal"}
              </AdminButton>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
