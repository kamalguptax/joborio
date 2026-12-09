"use client";

import { useState, type FormEvent } from "react";
import { Trash2 } from "lucide-react";
import PasswordInput from "@/components/auth/PasswordInput";
import { authField, authLabel } from "@/components/auth/authStyles";
import { Card } from "@/components/account/AccountCard";
import { toast } from "@/components/ui/Toast";
import { ApiClientError } from "@/lib/api/client";
import { deleteMyAccount } from "@/lib/api/account";
import { clearAuthToken } from "@/lib/auth/session";

const dangerBtn =
  "inline-flex items-center justify-center gap-2 rounded-xl bg-red-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-60";
const ghostBtn =
  "inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:border-slate-300 disabled:cursor-not-allowed disabled:opacity-60";

/**
 * "Delete my account" section. Asks for the password (skipped for Google / LinkedIn
 * sign-ups, where the server accepts the typed word alone) and the word DELETE.
 * On success the session is cleared and the person lands on the home page.
 */
export default function DeleteAccountCard({
  roleLabel,
  hasPassword = true,
}: {
  /** e.g. "creator", "brand", "publisher" – used in the warning text. */
  roleLabel: string;
  /** false for social sign-ups; the server then does not ask for a password. */
  hasPassword?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function reset() {
    setOpen(false);
    setPassword("");
    setConfirm("");
    setError(null);
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (confirm !== "DELETE") return setError("Type DELETE in capital letters to confirm.");
    if (hasPassword && !password) return setError("Enter your password to confirm.");
    setBusy(true);
    try {
      await deleteMyAccount({ confirm, ...(hasPassword ? { password } : {}) });
      toast.success("Your account has been deleted.");
      clearAuthToken();
      // Full reload so every cached screen and the header forget the old user.
      window.location.assign("/");
    } catch (err) {
      setError(
        err instanceof ApiClientError || err instanceof Error
          ? err.message
          : "Could not delete your account. Please try again.",
      );
      setBusy(false);
    }
  }

  return (
    <Card title="Delete account">
      <p className="text-sm text-slate-600">
        Permanently close your {roleLabel} account. You will be signed out everywhere, your profile
        and payout details are removed, and this cannot be undone. Unpaid balances or active
        campaigns must be settled first.
      </p>

      {!open ? (
        <button type="button" onClick={() => setOpen(true)} className={`${dangerBtn} mt-4`}>
          <Trash2 size={16} aria-hidden="true" />
          Delete my account
        </button>
      ) : (
        <form onSubmit={onSubmit} className="mt-4 space-y-4 rounded-xl border border-red-100 bg-red-50/50 p-4">
          {error ? (
            <p role="alert" className="rounded-xl border border-red-200 bg-white px-4 py-2.5 text-sm text-red-700">
              {error}
            </p>
          ) : null}
          {hasPassword ? (
            <div>
              <label htmlFor="del-password" className={authLabel}>Your password</label>
              <PasswordInput
                id="del-password"
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </div>
          ) : null}
          <div>
            <label htmlFor="del-confirm" className={authLabel}>
              Type <span className="font-bold">DELETE</span> to confirm
            </label>
            <input
              id="del-confirm"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              autoComplete="off"
              className={authField}
            />
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="submit" disabled={busy || confirm !== "DELETE"} className={dangerBtn}>
              <Trash2 size={16} aria-hidden="true" />
              {busy ? "Deleting…" : "Permanently delete account"}
            </button>
            <button type="button" onClick={reset} disabled={busy} className={ghostBtn}>
              Cancel
            </button>
          </div>
        </form>
      )}
    </Card>
  );
}
