"use client";

const STYLES: Record<string, { label: string; cls: string }> = {
  pending: { label: "Pending review", cls: "bg-amber-50 text-amber-800 ring-amber-200" },
  approved: { label: "Approved", cls: "bg-sky-50 text-sky-800 ring-sky-200" },
  paid: { label: "Paid", cls: "bg-emerald-50 text-emerald-800 ring-emerald-200" },
  settled: { label: "Settled", cls: "bg-emerald-50 text-emerald-800 ring-emerald-200" },
  payable: { label: "Payable", cls: "bg-emerald-50 text-emerald-800 ring-emerald-200" },
  rejected: { label: "Rejected", cls: "bg-rose-50 text-rose-800 ring-rose-200" },
  cancelled: { label: "Cancelled", cls: "bg-slate-100 text-slate-600 ring-slate-200" },
  reversed: { label: "Reversed", cls: "bg-rose-50 text-rose-800 ring-rose-200" },
};

/** What each withdrawal status means for the person's money. */
export const WITHDRAWAL_HELP: Record<string, string> = {
  pending: "Waiting for admin review. This amount is held until it is paid or cancelled.",
  approved: "Approved. Your payment is being processed.",
  paid: "Paid to your account.",
  rejected: "Rejected. The amount is back in your Available balance.",
  cancelled: "Cancelled. The amount is back in your Available balance.",
};

export default function StatusBadge({ status }: { status?: string | null }) {
  const key = String(status ?? "").toLowerCase();
  if (!key) return null;
  const s =
    STYLES[key] ?? {
      label: key.replace(/_/g, " ").replace(/^\w/, (c) => c.toUpperCase()),
      cls: "bg-slate-100 text-slate-600 ring-slate-200",
    };
  return (
    <span
      className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ring-inset ${s.cls}`}
    >
      {s.label}
    </span>
  );
}
