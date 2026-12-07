"use client";

import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import Link from "next/link";
import {
  AlertCircle,
  Banknote,
  CheckCircle2,
  Clock,
  Landmark,
  Loader2,
  Mail,
  Smartphone,
  TrendingUp,
  Users,
  Wallet as WalletIcon,
  X,
} from "lucide-react";
import { toast } from "@/components/ui/Toast";
import WalletStatement from "@/components/wallet/WalletStatement";
import Pager, { usePaged } from "@/components/wallet/Pager";
import StatusBadge, { WITHDRAWAL_HELP } from "@/components/wallet/StatusBadge";
import { ApiClientError } from "@/lib/api/client";
import {
  cancelWalletWithdrawal,
  requestWalletWithdrawal,
  saveWalletPayoutAccount,
  type AccountWallet,
  type WalletRelease,
  type WithdrawalRow,
} from "@/lib/api/wallet";

function money(n: number | null | undefined) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 2,
  }).format(Number(n) || 0);
}

function when(iso?: string | null) {
  if (!iso) return "—";
  return new Date(iso).toLocaleString();
}

function maskAccount(value?: string | null) {
  if (!value) return "—";
  if (value.length <= 4) return value;
  return `****${value.slice(-4)}`;
}

function accountSummary(input: {
  method: "upi" | "bank_transfer" | "paypal";
  holderName: string;
  upiId: string;
  paypalEmail: string;
  bankName: string;
  accountNumber: string;
  ifsc: string;
}) {
  if (input.method === "upi") {
    return [input.holderName, input.upiId].filter(Boolean).join(" · ") || "UPI details incomplete";
  }
  if (input.method === "paypal") {
    return input.paypalEmail || "PayPal email missing";
  }
  return [
    input.holderName,
    input.bankName,
    maskAccount(input.accountNumber),
    input.ifsc,
  ]
    .filter(Boolean)
    .join(" · ") || "Bank details incomplete";
}

function ReleaseList({
  title,
  rows,
}: {
  title: string;
  rows: WalletRelease[];
}) {
  const paged = usePaged(rows);
  return (
    <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
      <h2 className="text-lg font-bold">{title}</h2>
      {rows.length === 0 ? (
        <p className="mt-4 text-sm text-slate-500">No releases yet.</p>
      ) : (
        <ul className="mt-4 divide-y divide-slate-100">
          {paged.rows.map((row) => (
            <li
              key={row.id}
              className="flex flex-wrap items-start justify-between gap-3 py-3 text-sm"
            >
              <div className="min-w-0">
                <p className="font-semibold text-[#2a4570]">{row.label}</p>
                <p className="mt-0.5 text-xs text-slate-500">
                  {[row.member_name, row.community_name, row.period_label, row.reference]
                    .filter(Boolean)
                    .join(" · ") || row.status}
                </p>
                {row.evidence?.has_evidence ? (
                  <p className="mt-1 text-xs font-semibold text-emerald-700">
                    Evidence on file
                    {row.evidence.evidence_original_name
                      ? ` · ${row.evidence.evidence_original_name}`
                      : ""}
                  </p>
                ) : null}
              </div>
              <div className="text-right">
                <p className="font-bold text-[#2a4570]">{money(row.amount_usd)}</p>
                <p className="text-xs text-slate-400">{when(row.occurred_at)}</p>
              </div>
            </li>
          ))}
        </ul>
      )}
      <Pager page={paged.page} lastPage={paged.lastPage} total={paged.total} perPage={paged.perPage} onPage={paged.setPage} label={`${title} pages`} />
    </div>
  );
}

type Method = "upi" | "bank_transfer" | "paypal";

const METHODS: Array<{ id: Method; label: string; icon: ReactNode }> = [
  { id: "upi", label: "UPI", icon: <Smartphone size={15} aria-hidden="true" /> },
  { id: "bank_transfer", label: "Bank transfer", icon: <Landmark size={15} aria-hidden="true" /> },
  { id: "paypal", label: "PayPal", icon: <Mail size={15} aria-hidden="true" /> },
];

const methodLabel = (m?: string | null) =>
  METHODS.find((x) => x.id === m)?.label ?? (m ? m.replace(/_/g, " ") : "Payout");

const UPI_RE = /^[a-z0-9._-]{2,64}@[a-z][a-z0-9]{1,30}$/i;
const IFSC_RE = /^[A-Z]{4}0[A-Z0-9]{6}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const floor2 = (n: number) => Math.floor(Math.max(0, n) * 100) / 100;

const inputCls = (bad: boolean) =>
  `w-full rounded-xl border bg-white px-3 py-2.5 text-sm font-medium text-[#2a4570] outline-none transition focus:ring-4 ${
    bad
      ? "border-rose-300 focus:border-rose-400 focus:ring-rose-500/10"
      : "border-slate-200 focus:border-violet-400 focus:ring-violet-500/10"
  }`;

function Field({
  label,
  hint,
  error,
  children,
}: {
  label: string;
  hint?: string;
  error?: string | null;
  children: ReactNode;
}) {
  return (
    <label className="block">
      <span className="text-xs font-bold uppercase tracking-wide text-slate-500">{label}</span>
      <span className="mt-1 block">{children}</span>
      {error ? (
        <span className="mt-1 flex items-center gap-1 text-xs font-medium text-rose-600">
          <AlertCircle size={12} aria-hidden="true" />
          {error}
        </span>
      ) : hint ? (
        <span className="mt-1 block text-xs text-slate-400">{hint}</span>
      ) : null}
    </label>
  );
}

/** Payout details of a past withdrawal, with the account number masked. */
function detailsText(details?: Record<string, string | null> | null) {
  return Object.entries(details ?? {})
    .filter(([, v]) => Boolean(v))
    .map(([k, v]) => (k === "account_number" ? maskAccount(String(v)) : String(v)))
    .join(" · ");
}

export default function AccountWalletView({
  wallet,
  eyebrow,
  title,
  releaseHref,
  onChanged,
}: {
  wallet: AccountWallet;
  eyebrow: string;
  title: string;
  releaseHref?: string;
  onChanged?: () => void;
}) {
  const minPayout = wallet.min_payout_usd ?? 10;
  const available = wallet.balances.available_usd ?? 0;
  const defaultAccount = wallet.account;

  const initialMethod: Method =
    defaultAccount?.payout_method === "bank_transfer" ||
    defaultAccount?.payout_method === "paypal" ||
    defaultAccount?.payout_method === "upi"
      ? defaultAccount.payout_method
      : "upi";

  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState<Method>(initialMethod);
  const [holderName, setHolderName] = useState(String(defaultAccount?.payout_holder_name ?? ""));
  const [upiId, setUpiId] = useState(String(defaultAccount?.payout_upi_id ?? ""));
  const [paypalEmail, setPaypalEmail] = useState(String(defaultAccount?.payout_paypal_email ?? ""));
  const [bankName, setBankName] = useState(String(defaultAccount?.payout_bank_name ?? ""));
  const [accountNumber, setAccountNumber] = useState(
    String(defaultAccount?.payout_account_number ?? ""),
  );
  const [ifsc, setIfsc] = useState(String(defaultAccount?.payout_ifsc ?? ""));
  const [note, setNote] = useState("");
  const [saveAsDefault, setSaveAsDefault] = useState(!defaultAccount?.has_default);
  const [busy, setBusy] = useState(false);
  const [attempted, setAttempted] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [cancelBusyId, setCancelBusyId] = useState<number | null>(null);
  const [confirmCancelId, setConfirmCancelId] = useState<number | null>(null);
  const submitting = useRef(false);
  const withdrawalsPaged = usePaged(wallet.withdrawals ?? []);
  const settlementsPaged = usePaged(wallet.pending_member_settlements ?? []);

  useEffect(() => {
    const nextMethod: Method =
      defaultAccount?.payout_method === "bank_transfer" ||
      defaultAccount?.payout_method === "paypal" ||
      defaultAccount?.payout_method === "upi"
        ? defaultAccount.payout_method
        : "upi";
    setMethod(nextMethod);
    setHolderName(String(defaultAccount?.payout_holder_name ?? ""));
    setUpiId(String(defaultAccount?.payout_upi_id ?? ""));
    setPaypalEmail(String(defaultAccount?.payout_paypal_email ?? ""));
    setBankName(String(defaultAccount?.payout_bank_name ?? ""));
    setAccountNumber(String(defaultAccount?.payout_account_number ?? ""));
    setIfsc(String(defaultAccount?.payout_ifsc ?? ""));
    setSaveAsDefault(!defaultAccount?.has_default);
  }, [defaultAccount]);

  // Esc closes the confirmation dialog.
  useEffect(() => {
    if (!confirmOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !busy) setConfirmOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [confirmOpen, busy]);

  const pendingWithdrawals = useMemo(
    () => (wallet.withdrawals ?? []).filter((w) => w.status === "pending"),
    [wallet.withdrawals],
  );
  const heldUsd = pendingWithdrawals.reduce((sum, w) => sum + (Number(w.amount_usd) || 0), 0);

  const amountValue = Number(amount);
  const maxAmount = floor2(available);
  const canWithdraw = available >= minPayout;

  // Every rule, whether or not it is shown yet.
  const cleanAccount = accountNumber.replace(/[\s-]/g, "");
  const raw = {
    amount:
      amount.trim() === ""
        ? "Enter the amount you want to withdraw."
        : !Number.isFinite(amountValue) || amountValue <= 0
          ? "Enter a valid amount."
          : amountValue < minPayout
            ? `Minimum withdrawal is ${money(minPayout)}.`
            : amountValue > available
              ? `You only have ${money(available)} available.`
              : null,
    holder: holderName.trim() ? null : "Enter the account holder name.",
    upi: !upiId.trim()
      ? "Enter your UPI ID."
      : UPI_RE.test(upiId.replace(/\s/g, ""))
        ? null
        : "Enter a valid UPI ID, e.g. name@okhdfcbank.",
    paypal: !paypalEmail.trim()
      ? "Enter your PayPal email."
      : EMAIL_RE.test(paypalEmail.trim())
        ? null
        : "Enter a valid email address.",
    bank: bankName.trim() ? null : "Enter the bank name.",
    account: !cleanAccount
      ? "Enter the account number."
      : /^\d{6,20}$/.test(cleanAccount)
        ? null
        : "Account number should be 6 to 20 digits.",
    ifsc: !ifsc.trim()
      ? "Enter the IFSC code."
      : IFSC_RE.test(ifsc.trim().toUpperCase())
        ? null
        : "IFSC is 11 characters, e.g. SBIN0001234.",
  };

  const detailKeys: Array<keyof typeof raw> =
    method === "upi"
      ? ["holder", "upi"]
      : method === "paypal"
        ? ["paypal"]
        : ["holder", "bank", "account", "ifsc"];

  // Show an error once the person tried to submit, or started typing in that field.
  const shown = (key: keyof typeof raw, hasValue: boolean) =>
    attempted || hasValue ? raw[key] : null;
  const detailsInvalid = detailKeys.some((k) => raw[k]);

  const summary = accountSummary({
    method,
    holderName,
    upiId,
    paypalEmail,
    bankName,
    accountNumber,
    ifsc,
  });

  const quickAmounts = useMemo(() => {
    const options = [
      { label: `Min ${money(minPayout)}`, value: minPayout },
      { label: "Half", value: floor2(maxAmount / 2) },
      { label: "All", value: maxAmount },
    ].filter((o) => o.value >= minPayout && o.value <= maxAmount);
    return options.filter((o, i) => options.findIndex((x) => x.value === o.value) === i);
  }, [minPayout, maxAmount]);

  const cards: Array<{
    label: string;
    value: number;
    hint: string;
    icon: ReactNode;
    primary?: boolean;
  }> = [
    {
      label: "Available",
      value: available,
      hint: heldUsd > 0 ? `${money(heldUsd)} is held for pending requests` : "Ready to withdraw",
      icon: <WalletIcon size={18} aria-hidden="true" />,
      primary: true,
    },
    {
      label: "Pending",
      value: wallet.balances.pending_usd,
      hint: "Still being verified, not payable yet",
      icon: <Clock size={18} aria-hidden="true" />,
    },
    {
      label: "Paid out",
      value: wallet.balances.paid_usd,
      hint: "Already sent to you",
      icon: <CheckCircle2 size={18} aria-hidden="true" />,
    },
    {
      label: "Lifetime",
      value: wallet.balances.lifetime_earned_usd,
      hint: "Everything earned so far",
      icon: <TrendingUp size={18} aria-hidden="true" />,
    },
  ];

  if (typeof wallet.balances.member_pending_usd === "number") {
    cards.push({
      label: "Member pending",
      value: wallet.balances.member_pending_usd,
      hint: "Owed to your performance team",
      icon: <Users size={18} aria-hidden="true" />,
    });
  }

  const payoutPayload = () => ({
    payout_method: method,
    holder_name: holderName.trim() || undefined,
    upi_id: upiId.replace(/\s/g, "") || undefined,
    paypal_email: paypalEmail.trim() || undefined,
    bank_name: bankName.trim() || undefined,
    account_number: cleanAccount || undefined,
    ifsc: ifsc.trim().toUpperCase() || undefined,
  });

  const notifyWalletChanged = () => {
    onChanged?.();
    if (typeof window !== "undefined") {
      window.dispatchEvent(new Event("upclift:wallet-updated"));
    }
  };

  const saveDefaultAccountOnly = async () => {
    setAttempted(true);
    if (detailsInvalid) {
      toast.error("Please fix the highlighted account details.");
      return;
    }
    setBusy(true);
    try {
      await saveWalletPayoutAccount(wallet.role, payoutPayload());
      toast.success("Default payout account saved.");
      notifyWalletChanged();
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : "Could not save payout account.");
    } finally {
      setBusy(false);
    }
  };

  /** Step 1: validate, then ask the person to confirm. */
  const reviewWithdrawal = (event: FormEvent) => {
    event.preventDefault();
    setAttempted(true);
    if (raw.amount || detailsInvalid) {
      toast.error("Please fix the highlighted fields.");
      return;
    }
    setConfirmOpen(true);
  };

  /** Step 2: the confirmed request. */
  const submitWithdraw = async () => {
    if (submitting.current) return; // a double click must never send two requests
    submitting.current = true;
    setBusy(true);
    try {
      await requestWalletWithdrawal(wallet.role, {
        amount_usd: amountValue,
        ...payoutPayload(),
        user_note: note.trim() || undefined,
        save_as_default: saveAsDefault,
      });
      toast.success(
        saveAsDefault
          ? "Withdrawal requested and account saved as default."
          : "Withdrawal requested. Admin will review and pay.",
      );
      setConfirmOpen(false);
      setAmount("");
      setNote("");
      setAttempted(false);
      notifyWalletChanged();
    } catch (err) {
      setConfirmOpen(false);
      toast.error(err instanceof ApiClientError ? err.message : "Could not submit withdrawal.");
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  };

  const cancelWithdrawal = async (row: WithdrawalRow) => {
    setCancelBusyId(row.id);
    try {
      await cancelWalletWithdrawal(wallet.role, row.id);
      toast.success("Withdrawal cancelled. The amount is back in Available.");
      setConfirmCancelId(null);
      notifyWalletChanged();
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : "Could not cancel withdrawal.");
    } finally {
      setCancelBusyId(null);
    }
  };

  const amountAfter = Number.isFinite(amountValue) && amountValue > 0 ? available - amountValue : null;

  return (
    <>
      <div className="mb-6">
        <p className="text-sm font-semibold uppercase tracking-wider text-violet-600">{eyebrow}</p>
        <h1 className="mt-1 text-3xl font-bold">{title}</h1>
        {wallet.note ? <p className="mt-2 max-w-2xl text-slate-500">{wallet.note}</p> : null}
      </div>

      {/* Balances */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map((card) =>
          card.primary ? (
            <div
              key={card.label}
              className="rounded-2xl bg-gradient-to-br from-violet-600 to-indigo-600 p-5 text-white shadow-md sm:col-span-2 xl:col-span-1"
            >
              <div className="flex items-center justify-between">
                <p className="text-xs font-bold uppercase tracking-wide text-violet-100">
                  {card.label}
                </p>
                <span className="rounded-full bg-white/15 p-1.5">{card.icon}</span>
              </div>
              <p className="mt-2 text-3xl font-bold tabular-nums">{money(card.value)}</p>
              <p className="mt-1 text-xs text-violet-100">{card.hint}</p>
              <a
                href="#withdraw"
                className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-white px-3.5 py-1.5 text-xs font-bold text-violet-700 transition hover:bg-violet-50"
              >
                <Banknote size={14} aria-hidden="true" />
                Withdraw
              </a>
            </div>
          ) : (
            <div
              key={card.label}
              className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
            >
              <div className="flex items-center justify-between text-slate-400">
                <p className="text-xs font-bold uppercase tracking-wide">{card.label}</p>
                {card.icon}
              </div>
              <p className="mt-2 text-2xl font-bold tabular-nums text-[#2a4570]">
                {money(card.value)}
              </p>
              <p className="mt-1 text-xs text-slate-500">{card.hint}</p>
            </div>
          ),
        )}
      </div>

      <div className="mt-8 grid gap-6 lg:grid-cols-2">
        {/* Withdraw form */}
        <form
          id="withdraw"
          onSubmit={reviewWithdrawal}
          noValidate
          className="scroll-mt-24 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm"
        >
          <h2 className="text-lg font-bold">Withdraw funds</h2>
          <p className="mt-1 text-sm text-slate-500">
            Available <span className="font-semibold text-[#2a4570]">{money(available)}</span> ·
            Minimum {money(minPayout)}
          </p>

          {!canWithdraw ? (
            <p className="mt-4 flex items-start gap-2 rounded-2xl border border-amber-100 bg-amber-50 px-4 py-3 text-sm text-amber-900">
              <AlertCircle size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
              <span>
                You need {money(Math.max(0, minPayout - available))} more in Available to make a
                withdrawal.
              </span>
            </p>
          ) : null}

          {/* Amount */}
          <div className="mt-5">
            <Field
              label="Amount (USD)"
              error={shown("amount", amount.trim() !== "")}
              hint={`Between ${money(minPayout)} and ${money(maxAmount)}`}
            >
              <div className="relative">
                <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm font-semibold text-slate-400">
                  $
                </span>
                <input
                  type="number"
                  inputMode="decimal"
                  min={minPayout}
                  max={maxAmount}
                  step="0.01"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  className={`${inputCls(Boolean(shown("amount", amount.trim() !== "")))} pl-7 text-base font-semibold`}
                  placeholder={String(minPayout)}
                />
              </div>
            </Field>
            {quickAmounts.length > 0 ? (
              <div className="mt-2 flex flex-wrap gap-2">
                {quickAmounts.map((q) => (
                  <button
                    key={q.label}
                    type="button"
                    onClick={() => setAmount(String(q.value))}
                    className={`rounded-full border px-3 py-1 text-xs font-semibold transition ${
                      Number(amount) === q.value
                        ? "border-violet-300 bg-violet-50 text-violet-700"
                        : "border-slate-200 text-slate-600 hover:border-violet-200 hover:text-violet-700"
                    }`}
                  >
                    {q.label}
                    {q.label === "Half" || q.label === "All" ? ` · ${money(q.value)}` : ""}
                  </button>
                ))}
              </div>
            ) : null}
          </div>

          {/* Method */}
          <div className="mt-5">
            <p className="text-xs font-bold uppercase tracking-wide text-slate-500">Pay me via</p>
            <div className="mt-1.5 grid grid-cols-3 gap-2" role="radiogroup" aria-label="Payout method">
              {METHODS.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  role="radio"
                  aria-checked={method === m.id}
                  onClick={() => setMethod(m.id)}
                  className={`flex items-center justify-center gap-1.5 rounded-xl border px-2 py-2.5 text-sm font-semibold transition ${
                    method === m.id
                      ? "border-violet-400 bg-violet-50 text-violet-700 ring-2 ring-violet-500/10"
                      : "border-slate-200 text-slate-600 hover:border-violet-200"
                  }`}
                >
                  {m.icon}
                  <span className="truncate">{m.label}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Account details */}
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            {method === "upi" ? (
              <>
                <Field label="Account holder name" error={shown("holder", holderName.trim() !== "")}>
                  <input
                    value={holderName}
                    onChange={(e) => setHolderName(e.target.value)}
                    autoComplete="name"
                    placeholder="Name as per bank"
                    className={inputCls(Boolean(shown("holder", holderName.trim() !== "")))}
                  />
                </Field>
                <Field
                  label="UPI ID"
                  error={shown("upi", upiId.trim() !== "")}
                  hint="Example: name@okhdfcbank"
                >
                  <input
                    value={upiId}
                    onChange={(e) => setUpiId(e.target.value)}
                    autoCapitalize="none"
                    autoCorrect="off"
                    placeholder="name@upi"
                    className={inputCls(Boolean(shown("upi", upiId.trim() !== "")))}
                  />
                </Field>
              </>
            ) : null}

            {method === "paypal" ? (
              <div className="sm:col-span-2">
                <Field label="PayPal email" error={shown("paypal", paypalEmail.trim() !== "")}>
                  <input
                    type="email"
                    value={paypalEmail}
                    onChange={(e) => setPaypalEmail(e.target.value)}
                    autoCapitalize="none"
                    placeholder="you@example.com"
                    className={inputCls(Boolean(shown("paypal", paypalEmail.trim() !== "")))}
                  />
                </Field>
              </div>
            ) : null}

            {method === "bank_transfer" ? (
              <>
                <Field label="Account holder name" error={shown("holder", holderName.trim() !== "")}>
                  <input
                    value={holderName}
                    onChange={(e) => setHolderName(e.target.value)}
                    autoComplete="name"
                    placeholder="Name as per bank"
                    className={inputCls(Boolean(shown("holder", holderName.trim() !== "")))}
                  />
                </Field>
                <Field label="Bank name" error={shown("bank", bankName.trim() !== "")}>
                  <input
                    value={bankName}
                    onChange={(e) => setBankName(e.target.value)}
                    placeholder="e.g. State Bank of India"
                    className={inputCls(Boolean(shown("bank", bankName.trim() !== "")))}
                  />
                </Field>
                <Field label="Account number" error={shown("account", accountNumber.trim() !== "")}>
                  <input
                    value={accountNumber}
                    onChange={(e) => setAccountNumber(e.target.value)}
                    inputMode="numeric"
                    placeholder="Digits only"
                    className={inputCls(Boolean(shown("account", accountNumber.trim() !== "")))}
                  />
                </Field>
                <Field
                  label="IFSC code"
                  error={shown("ifsc", ifsc.trim() !== "")}
                  hint="11 characters, e.g. SBIN0001234"
                >
                  <input
                    value={ifsc}
                    onChange={(e) => setIfsc(e.target.value.toUpperCase())}
                    maxLength={11}
                    autoCapitalize="characters"
                    placeholder="SBIN0001234"
                    className={inputCls(Boolean(shown("ifsc", ifsc.trim() !== "")))}
                  />
                </Field>
              </>
            ) : null}
          </div>

          {defaultAccount?.has_default ? (
            <p className="mt-3 text-xs text-slate-500">
              Saved account:{" "}
              <span className="font-semibold text-emerald-700">
                {methodLabel(defaultAccount.payout_method)}
                {defaultAccount.summary ? ` · ${defaultAccount.summary}` : ""}
              </span>
            </p>
          ) : null}

          <div className="mt-4">
            <Field label="Note for admin (optional)">
              <input
                value={note}
                onChange={(e) => setNote(e.target.value)}
                maxLength={500}
                className={inputCls(false)}
              />
            </Field>
          </div>

          <label className="mt-4 flex cursor-pointer items-start gap-2.5 rounded-2xl border border-slate-200 bg-slate-50 px-3 py-3 text-sm text-slate-700">
            <input
              type="checkbox"
              checked={saveAsDefault}
              onChange={(e) => setSaveAsDefault(e.target.checked)}
              className="mt-0.5"
            />
            <span>
              <span className="font-semibold text-[#2a4570]">Remember this account</span>
              <span className="mt-0.5 block text-xs text-slate-500">
                Pre-fill these details next time you withdraw.
              </span>
            </span>
          </label>

          <div className="mt-5 flex flex-wrap items-center gap-3">
            <button
              type="submit"
              disabled={busy || !canWithdraw}
              className="inline-flex items-center gap-2 rounded-full bg-[#2a4570] px-6 py-2.5 text-sm font-semibold text-white transition hover:bg-[#1f3556] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {busy && !confirmOpen ? <Loader2 size={15} className="animate-spin" aria-hidden="true" /> : null}
              Review withdrawal
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void saveDefaultAccountOnly()}
              className="text-sm font-semibold text-violet-700 hover:underline disabled:opacity-50"
            >
              Save account only
            </button>
          </div>
        </form>

        {/* Withdrawal requests */}
        <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-lg font-bold">Withdrawal requests</h2>
          <p className="mt-1 text-sm text-slate-500">
            Track every request. Pending requests can be cancelled until an admin pays them.
          </p>

          {(wallet.withdrawals?.length ?? 0) === 0 ? (
            <div className="mt-6 rounded-2xl border border-dashed border-slate-200 px-4 py-8 text-center">
              <Banknote size={22} className="mx-auto text-slate-300" aria-hidden="true" />
              <p className="mt-2 text-sm font-semibold text-slate-600">No withdrawal requests yet</p>
              <p className="mt-0.5 text-xs text-slate-400">
                Your requests will show up here with their status.
              </p>
            </div>
          ) : (
            <ul className="mt-4 divide-y divide-slate-100 text-sm">
              {withdrawalsPaged.rows.map((row) => {
                const details = detailsText(row.payout_details);
                const isPending = row.status === "pending";
                return (
                  <li key={row.id} className="py-3.5">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="flex flex-wrap items-center gap-2 font-semibold text-[#2a4570]">
                          <span className="tabular-nums">{money(row.amount_usd)}</span>
                          <span className="text-xs font-medium text-slate-400">
                            via {methodLabel(row.payout_method)}
                          </span>
                        </p>
                        {details ? (
                          <p className="mt-0.5 truncate text-xs text-slate-500">{details}</p>
                        ) : null}
                      </div>
                      <StatusBadge status={row.status} />
                    </div>

                    <p className="mt-1.5 text-xs text-slate-500">
                      {WITHDRAWAL_HELP[row.status] ?? ""}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-400">
                      Requested {when(row.created_at)}
                      {row.paid_at ? ` · Paid ${when(row.paid_at)}` : ""}
                      {row.external_reference ? ` · Ref ${row.external_reference}` : ""}
                    </p>
                    {row.admin_note ? (
                      <p className="mt-1 rounded-lg bg-amber-50 px-2.5 py-1.5 text-xs text-amber-800">
                        Admin note: {row.admin_note}
                      </p>
                    ) : null}

                    {isPending ? (
                      <div className="mt-2">
                        {confirmCancelId === row.id ? (
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-xs font-medium text-slate-600">
                              Cancel this request?
                            </span>
                            <button
                              type="button"
                              disabled={cancelBusyId === row.id}
                              onClick={() => void cancelWithdrawal(row)}
                              className="rounded-full bg-rose-600 px-3 py-1 text-xs font-semibold text-white disabled:opacity-50"
                            >
                              {cancelBusyId === row.id ? "Cancelling…" : "Yes, cancel"}
                            </button>
                            <button
                              type="button"
                              disabled={cancelBusyId === row.id}
                              onClick={() => setConfirmCancelId(null)}
                              className="rounded-full border border-slate-200 px-3 py-1 text-xs font-semibold text-slate-600"
                            >
                              Keep it
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmCancelId(row.id)}
                            className="rounded-full border border-slate-200 px-3 py-1 text-xs font-semibold text-slate-600 transition hover:border-rose-200 hover:text-rose-700"
                          >
                            Cancel request
                          </button>
                        )}
                      </div>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          )}
          <Pager
            page={withdrawalsPaged.page}
            lastPage={withdrawalsPaged.lastPage}
            total={withdrawalsPaged.total}
            perPage={withdrawalsPaged.perPage}
            onPage={withdrawalsPaged.setPage}
            label="Withdrawal pages"
          />
        </div>
      </div>

      {(wallet.pending_member_settlements?.length ?? 0) > 0 ? (
        <div className="mt-8 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex flex-wrap items-end justify-between gap-2">
            <div>
              <h2 className="text-lg font-bold">Pending member payments</h2>
              <p className="mt-1 text-sm text-slate-500">
                Release when Available covers the amount (with payment evidence).
              </p>
            </div>
            {releaseHref ? (
              <Link href={releaseHref} className="text-sm font-semibold text-violet-700">
                Open payout status →
              </Link>
            ) : null}
          </div>
          <ul className="mt-4 divide-y divide-slate-100 text-sm">
            {settlementsPaged.rows.map((row) => (
              <li
                key={row.id}
                className="flex flex-wrap items-center justify-between gap-3 py-3"
              >
                <div>
                  <p className="font-semibold text-[#2a4570]">{row.member_name || "Member"}</p>
                  <p className="text-xs text-slate-500">
                    {[row.community_name, row.period_label].filter(Boolean).join(" · ") ||
                      "Pending settlement"}
                  </p>
                  {row.can_release ? (
                    <p className="mt-1 text-xs font-semibold text-emerald-700">
                      Ready to release from wallet
                    </p>
                  ) : (
                    <p className="mt-1 text-xs font-semibold text-amber-700">
                      Need {money(row.wallet_shortfall_usd)} more available
                    </p>
                  )}
                </div>
                <p className="font-bold tabular-nums text-[#2a4570]">{money(row.amount_usd)}</p>
              </li>
            ))}
          </ul>
          <Pager
            page={settlementsPaged.page}
            lastPage={settlementsPaged.lastPage}
            total={settlementsPaged.total}
            perPage={settlementsPaged.perPage}
            onPage={settlementsPaged.setPage}
            label="Pending payment pages"
          />
        </div>
      ) : null}

      <div className="mt-8 space-y-6">
        <WalletStatement
          role={wallet.role}
          accountLabel={title}
          initialRows={wallet.statement ?? []}
        />
        <ReleaseList title="Payment releases" rows={wallet.releases ?? []} />
        {wallet.member_releases ? (
          <ReleaseList title="Member payment releases" rows={wallet.member_releases} />
        ) : null}
      </div>

      {/* Confirm dialog */}
      {confirmOpen ? (
        <div
          className="fixed inset-0 z-[70] flex items-end justify-center bg-slate-900/50 p-4 sm:items-center"
          role="dialog"
          aria-modal="true"
          aria-labelledby="confirm-withdraw-title"
          onClick={(e) => {
            if (e.target === e.currentTarget && !busy) setConfirmOpen(false);
          }}
        >
          <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <h3 id="confirm-withdraw-title" className="text-lg font-bold">
                Confirm withdrawal
              </h3>
              <button
                type="button"
                onClick={() => setConfirmOpen(false)}
                disabled={busy}
                aria-label="Close"
                className="rounded-full p-1 text-slate-400 hover:bg-slate-100"
              >
                <X size={18} />
              </button>
            </div>

            <p className="mt-3 text-3xl font-bold tabular-nums text-[#2a4570]">
              {money(amountValue)}
            </p>

            <dl className="mt-4 space-y-2 rounded-2xl bg-slate-50 px-4 py-3 text-sm">
              <div className="flex justify-between gap-4">
                <dt className="text-slate-500">Method</dt>
                <dd className="font-semibold text-[#2a4570]">{methodLabel(method)}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-slate-500">Account</dt>
                <dd className="text-right font-semibold text-[#2a4570]">{summary}</dd>
              </div>
              {amountAfter !== null ? (
                <div className="flex justify-between gap-4">
                  <dt className="text-slate-500">Available after</dt>
                  <dd className="font-semibold tabular-nums text-[#2a4570]">
                    {money(Math.max(0, amountAfter))}
                  </dd>
                </div>
              ) : null}
            </dl>

            <p className="mt-3 text-xs text-slate-500">
              Check the account details carefully. Once an admin pays this request it cannot be
              reversed. You can cancel it any time before that.
            </p>

            <div className="mt-5 flex flex-wrap justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmOpen(false)}
                disabled={busy}
                className="rounded-full border border-slate-200 px-5 py-2.5 text-sm font-semibold text-slate-600 disabled:opacity-50"
              >
                Go back
              </button>
              <button
                type="button"
                onClick={() => void submitWithdraw()}
                disabled={busy}
                className="inline-flex items-center gap-2 rounded-full bg-[#2a4570] px-6 py-2.5 text-sm font-semibold text-white disabled:opacity-60"
              >
                {busy ? <Loader2 size={15} className="animate-spin" aria-hidden="true" /> : null}
                {busy ? "Submitting…" : "Confirm & request"}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
