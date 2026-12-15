"use client";

import { useState } from "react";
import { AlertTriangle, Ban, Send } from "lucide-react";
import { ApiClientError } from "@/lib/api/client";
import { adminSendFinalWarning, adminUpdateUser } from "@/lib/api/admin";
import { AdminAlert, AdminButton } from "@/components/admin/admin-ui";
import { toast } from "@/components/ui/Toast";

export type DisableTarget = {
  id: number;
  name?: string | null;
  email?: string | null;
  final_warning_sent_at?: string | null;
  /** Reason filled in automatically when the popup opens (admin can still edit it). */
  suggestedReason?: string;
};

/** Ready-made reasons for one-click filling. Plain English: the user reads these. */
const PRESET_REASONS: Array<{ label: string; text: string }> = [
  {
    label: "Fake or duplicate leads",
    text: "We found fake or duplicate leads coming from your traffic. Please stop sending such leads.",
  },
  {
    label: "Bot or fake clicks",
    text: "We found bot or fake clicks on your tracking links. Please send only genuine traffic.",
  },
  {
    label: "Self-clicks",
    text: "We found clicks and leads coming from your own account or links, which is not allowed.",
  },
  {
    label: "Misleading traffic",
    text: "Your traffic uses misleading or incentivized promotion, which is against our policy.",
  },
  {
    label: "Policy violation",
    text: "Your account activity violates our partner policy. Please review the policy and contact support.",
  },
];

function fmt(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleString();
}

/**
 * Two-step disable for creator / publisher accounts:
 *  1. "Send final warning" emails + notifies the user with the reason.
 *  2. "Disable account" is only allowed after that (the server also checks this).
 * The same reason is shown to the user in the warning and in the final disabled mail.
 */
export default function DisableAccountModal({
  target,
  onClose,
  onDone,
}: {
  target: DisableTarget;
  onClose: () => void;
  onDone: () => void;
}) {
  const [reason, setReason] = useState(target.suggestedReason ?? "");
  const [warnedAt, setWarnedAt] = useState<string | null>(target.final_warning_sent_at ?? null);
  const [busy, setBusy] = useState<"warn" | "disable" | null>(null);
  const [error, setError] = useState<string | null>(null);

  const reasonOk = reason.trim().length >= 5;

  const sendWarning = async () => {
    if (!reasonOk) {
      setError("Write the reason first (at least 5 characters). The user will see it.");
      return;
    }
    setBusy("warn");
    setError(null);
    try {
      const res = await adminSendFinalWarning(target.id, reason.trim());
      setWarnedAt(res.final_warning_sent_at ?? new Date().toISOString());
      toast.success("Final warning sent by email and notification.");
      onDone();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send the warning.");
    } finally {
      setBusy(null);
    }
  };

  const disable = async () => {
    if (!reasonOk) {
      setError("Write the reason first (at least 5 characters). The user will see it.");
      return;
    }
    setBusy("disable");
    setError(null);
    try {
      await adminUpdateUser(target.id, { is_active: false, reason: reason.trim() });
      toast.success("Account disabled. The user was told by email and notification.");
      onDone();
      onClose();
    } catch (err) {
      // FINAL_WARNING_REQUIRED / FINAL_WARNING_WAITING carry a clear message from the server.
      setError(
        err instanceof ApiClientError || err instanceof Error
          ? err.message
          : "Could not disable the account.",
      );
    } finally {
      setBusy(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Disable account"
    >
      <button
        type="button"
        aria-label="Close"
        className="absolute inset-0 bg-black/70"
        onClick={busy ? undefined : onClose}
      />
      <div className="relative w-full max-w-lg rounded-xl border border-zinc-700 bg-zinc-900 p-5 shadow-2xl">
        <h2 className="text-lg font-bold text-zinc-100">Disable this account?</h2>
        <p className="mt-2 text-sm text-zinc-400">
          <span className="font-semibold text-zinc-200">{target.name || "This user"}</span>
          {target.email ? ` (${target.email})` : ""} gets a last warning by email and
          notification first. You can disable the account after that.
        </p>

        <label className="mt-4 block text-sm font-semibold text-zinc-200" htmlFor="disable-reason">
          Reason (shown to the user)
        </label>
        {target.suggestedReason ? (
          <p className="mt-1 text-xs text-zinc-500">
            Filled in automatically from what we found. Edit it if you want.
          </p>
        ) : null}
        <div className="mt-2 flex flex-wrap gap-1.5">
          {PRESET_REASONS.map((p) => (
            <button
              key={p.label}
              type="button"
              onClick={() => setReason(p.text)}
              className="rounded-full border border-[#34324a] bg-[#1c1b27] px-2.5 py-1 text-xs text-zinc-300 hover:border-[#4a4870] hover:bg-[#262535]"
            >
              {p.label}
            </button>
          ))}
        </div>
        <textarea
          id="disable-reason"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          maxLength={500}
          rows={4}
          placeholder="e.g. Repeated fake or duplicate leads from your traffic source."
          className="mt-2 w-full rounded-[10px] border border-[#34324a] bg-[#0f0e16] px-3.5 py-2.5 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-[#8785d6] focus:outline-none focus:ring-[3px] focus:ring-[#8785d6]/20"
        />
        <p className="mt-1 text-right text-xs text-zinc-500">{reason.length}/500</p>

        <div className="mt-3 flex items-start gap-2 rounded-lg border border-zinc-700 bg-zinc-950 p-3 text-sm">
          <AlertTriangle size={16} className="mt-0.5 shrink-0 text-amber-300" />
          {warnedAt ? (
            <span className="text-zinc-300">
              Final warning sent on <b className="text-zinc-100">{fmt(warnedAt)}</b>.
            </span>
          ) : (
            <span className="text-zinc-300">No final warning sent yet.</span>
          )}
        </div>

        {error ? (
          <div className="mt-3">
            <AdminAlert tone="warn">{error}</AdminAlert>
          </div>
        ) : null}

        <div className="mt-5 flex flex-wrap justify-end gap-2">
          <AdminButton variant="secondary" disabled={busy !== null} onClick={onClose}>
            Cancel
          </AdminButton>
          <AdminButton variant="secondary" disabled={busy !== null} onClick={() => void sendWarning()}>
            <Send size={14} className="mr-1.5 inline" />
            {busy === "warn" ? "Sending…" : warnedAt ? "Send warning again" : "Send final warning"}
          </AdminButton>
          <AdminButton
            variant="danger"
            disabled={busy !== null || !warnedAt}
            onClick={() => void disable()}
            title={warnedAt ? undefined : "Send the final warning first"}
          >
            <Ban size={14} className="mr-1.5 inline" />
            {busy === "disable" ? "Disabling…" : "Disable account"}
          </AdminButton>
        </div>
      </div>
    </div>
  );
}
