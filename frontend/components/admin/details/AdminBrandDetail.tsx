"use client";

import { useEffect, useState } from "react";
import {
  adminCreditBrandWallet,
  adminGetBrand,
  adminUpdateUser,
  type AdminBrandDetail as BrandPayload,
} from "@/lib/api/admin";
import { formatMoney } from "@/lib/money";
import { toast } from "@/components/ui/Toast";
import {
  AdminDrawerActions,
  AdminDrawerKpis,
  AdminDrawerRow,
  AdminDrawerSection,
  AdminDrawerTitle,
  AdminKv,
  AdminPill,
} from "@/components/admin/AdminDetailDrawer";
import { AdminButton, AdminInput } from "@/components/admin/admin-ui";

function money(n?: number | string | null) {
  return formatMoney(Number(n) || 0);
}

function creatorLabel(row: Record<string, unknown>) {
  const creator = row.creator as { handle?: string } | undefined;
  if (creator?.handle) return `@${creator.handle}`;
  if (row.creator_id != null) return `Creator #${row.creator_id}`;
  return "—";
}

export default function AdminBrandDetail({
  employerId,
  onOpenCampaign,
  onChanged,
}: {
  employerId: number;
  onOpenCampaign?: (id: number) => void;
  onChanged?: () => void;
}) {
  const [payload, setPayload] = useState<BrandPayload | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [creditAmount, setCreditAmount] = useState("");
  const [creditNote, setCreditNote] = useState("");

  const load = () => {
    setError(null);
    adminGetBrand(employerId)
      .then(setPayload)
      .catch(() => setError("Could not load this brand."));
  };

  useEffect(() => {
    setPayload(null);
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [employerId]);

  if (error) {
    return <p className="text-sm text-[#ff5d6c]">{error}</p>;
  }
  if (!payload) {
    return <p className="text-sm text-[#7b8899]">Loading brand…</p>;
  }

  const { employer, user, kpis, programs, conversions, ledger } = payload;
  const status =
    user && !user.is_active
      ? "disabled"
      : employer.verified_at
        ? "enabled"
        : "pending";

  const toggleActive = async () => {
    if (!user?.id) return;
    setBusy(true);
    try {
      await adminUpdateUser(user.id, { is_active: !user.is_active });
      toast.success(user.is_active ? "Account disabled." : "Account enabled.");
      load();
      onChanged?.();
    } catch {
      toast.error("Could not update account status.");
    } finally {
      setBusy(false);
    }
  };

  const creditWallet = async () => {
    const amount = Number(creditAmount);
    if (!Number.isFinite(amount) || amount <= 0) {
      toast.error("Enter a valid wallet amount.");
      return;
    }
    setBusy(true);
    try {
      await adminCreditBrandWallet(employerId, {
        amount_usd: amount,
        note: creditNote.trim() || undefined,
      });
      toast.success(`Added ${money(amount)} to wallet.`);
      setCreditAmount("");
      setCreditNote("");
      load();
      onChanged?.();
    } catch {
      toast.error("Could not credit wallet.");
    } finally {
      setBusy(false);
    }
  };

  const ppa = conversions.ppa ?? [];
  const ppr = conversions.ppr ?? [];
  const events = conversions.events ?? [];

  return (
    <>
      <AdminDrawerTitle
        title={employer.company_name}
        status={status}
        subtitle={
          <span className="font-mono">
            EMP-{employer.id}
            {user?.email ? ` · ${user.email}` : ""}
          </span>
        }
      />

      <AdminDrawerKpis
        items={[
          { label: "Wallet", value: money(kpis.wallet_usd) },
          { label: "Clicks", value: kpis.clicks },
          { label: "Conversions", value: kpis.conversions },
          { label: "Campaigns", value: `${kpis.active_campaigns}/${kpis.campaigns}` },
        ]}
      />

      <AdminKv
        rows={[
          { label: "Contact", value: employer.primary_contact || "—" },
          { label: "Business email", value: employer.business_email || user?.email || "—", mono: true },
          { label: "Phone", value: employer.phone || "—" },
          { label: "Website", value: employer.website || "—" },
          {
            label: "Region",
            value: [employer.entity_region, employer.country_code].filter(Boolean).join(" · ") || "—",
          },
          { label: "Budget total", value: money(kpis.budget_total_usd) },
          { label: "Approved spend", value: money(kpis.approved_spend_usd) },
          {
            label: "PPA",
            value: `${kpis.ppa_pending} pending · ${kpis.ppa_approved} approved · ${kpis.ppa_rejected} rejected`,
          },
          { label: "PPR", value: String(kpis.ppr_total) },
          {
            label: "Joined",
            value: employer.created_at?.slice(0, 10) || user?.created_at?.slice(0, 10) || "—",
            mono: true,
          },
        ]}
      />

      <AdminDrawerSection title="Add wallet funds">
        <div className="flex flex-col gap-2 sm:flex-row">
          <AdminInput
            type="number"
            min="0.01"
            step="0.01"
            placeholder="Amount USD"
            value={creditAmount}
            onChange={(e) => setCreditAmount(e.target.value)}
          />
          <AdminInput
            placeholder="Note (optional)"
            value={creditNote}
            onChange={(e) => setCreditNote(e.target.value)}
          />
          <AdminButton variant="primary" disabled={busy} onClick={creditWallet}>
            Credit
          </AdminButton>
        </div>
      </AdminDrawerSection>

      {programs.length > 0 ? (
        <AdminDrawerSection title="Campaigns">
          {programs.map((p) => (
            <AdminDrawerRow
              key={p.id}
              left={p.title}
              mid={p.pricing_model || p.promotion_type || undefined}
              right={<AdminPill status={p.status} />}
              onClick={
                onOpenCampaign ? () => onOpenCampaign(p.id) : undefined
              }
            />
          ))}
        </AdminDrawerSection>
      ) : (
        <AdminDrawerSection title="Campaigns">
          <p className="text-[13px] text-[#7b8899]">No campaigns yet.</p>
        </AdminDrawerSection>
      )}

      {ppa.length > 0 ? (
        <AdminDrawerSection title="PPA conversions">
          {ppa.map((row, i) => (
            <AdminDrawerRow
              key={String(row.id ?? i)}
              left={creatorLabel(row)}
              mid={String(
                (row.program as { title?: string } | undefined)?.title ||
                  `App #${row.id ?? i}`,
              )}
              right={<AdminPill status={String(row.status ?? "pending")} />}
            />
          ))}
        </AdminDrawerSection>
      ) : null}

      {ppr.length > 0 ? (
        <AdminDrawerSection title="PPR registrations">
          {ppr.map((row, i) => (
            <AdminDrawerRow
              key={String(row.id ?? i)}
              left={creatorLabel(row)}
              mid={String(
                (row.listing as { title?: string } | undefined)?.title ||
                  `Reg #${row.id ?? i}`,
              )}
              right={
                <span className="font-mono text-[12px] text-[#7b8899]">
                  {String(row.created_at ?? "").slice(0, 10) || "—"}
                </span>
              }
            />
          ))}
        </AdminDrawerSection>
      ) : null}

      {events.length > 0 ? (
        <AdminDrawerSection title="Recent attribution">
          {events.slice(0, 20).map((ev, i) => (
            <AdminDrawerRow
              key={String(ev.id ?? i)}
              left={
                <span className="font-mono text-[12px]">
                  #{String(ev.id ?? i)}
                </span>
              }
              mid={String(ev.event_type ?? "event")}
              right={
                <AdminPill
                  status={
                    ev.is_counted === false
                      ? String(ev.fraud_status || "rejected")
                      : "counted"
                  }
                />
              }
            />
          ))}
        </AdminDrawerSection>
      ) : null}

      {ledger.length > 0 ? (
        <AdminDrawerSection title="Wallet ledger">
          {ledger.map((entry) => (
            <AdminDrawerRow
              key={entry.id}
              left={
                <span className="font-mono text-[12px]">{entry.code}</span>
              }
              mid={entry.entry_type}
              right={
                <span className="font-mono text-[12px] text-[#3dd68c]">
                  +{money(entry.credit_usd)}
                  {Number(entry.debit_usd) > 0
                    ? ` / −${money(entry.debit_usd)}`
                    : ""}
                </span>
              }
            />
          ))}
        </AdminDrawerSection>
      ) : null}

      <AdminDrawerActions>
        {user?.id ? (
          user.is_active ? (
            <AdminButton variant="secondary" disabled={busy} onClick={toggleActive}>
              Disable account
            </AdminButton>
          ) : (
            <AdminButton variant="primary" disabled={busy} onClick={toggleActive}>
              Enable account
            </AdminButton>
          )
        ) : null}
      </AdminDrawerActions>
    </>
  );
}
