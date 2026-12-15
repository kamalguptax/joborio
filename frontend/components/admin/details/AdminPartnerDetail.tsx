"use client";
import { SkeletonText } from "@/components/ui/Skeleton";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  adminGetUser,
  adminUpdateUser,
  type AdminUserRow,
} from "@/lib/api/admin";
import { formatMoney } from "@/lib/money";
import { toast } from "@/components/ui/Toast";
import { adminUserPath } from "@/lib/staticExport";
import { adminPath } from "@/lib/adminNav";
import {
  AdminDrawerActions,
  AdminDrawerKpis,
  AdminDrawerRow,
  AdminDrawerSection,
  AdminDrawerTitle,
  AdminKv,
  AdminPill,
} from "@/components/admin/AdminDetailDrawer";
import { AdminButton } from "@/components/admin/admin-ui";
import UserDataModal, { type UserDataSpec } from "@/components/admin/UserDataModal";

function money(n?: number | null) {
  return formatMoney(Number(n) || 0);
}

export default function AdminPartnerDetail({
  userId,
  onOpenCampaign,
  onChanged,
}: {
  userId: number;
  onOpenCampaign?: (id: number) => void;
  onChanged?: () => void;
}) {
  const [payload, setPayload] = useState<Awaited<
    ReturnType<typeof adminGetUser>
  > | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [dataSpec, setDataSpec] = useState<UserDataSpec | null>(null);

  const load = () => {
    setError(null);
    adminGetUser(userId)
      .then(setPayload)
      .catch(() => setError("Could not load this partner."));
  };

  useEffect(() => {
    setPayload(null);
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId]);

  if (error) {
    return <p className="text-sm text-[#e5484d]">{error}</p>;
  }
  if (!payload) {
    return <SkeletonText lines={6} />;
  }

  const u = payload.user as AdminUserRow;
  const roles = (u.roles ?? []).map((r) => r.name);
  const isCreator = !!u.creator || roles.includes("creator");
  const isBrand = !!u.employer || roles.includes("employer");
  const kind = isBrand ? "brand" : isCreator ? "creator" : "user";
  const approval = u.creator?.approval_status ?? null;
  const status = !u.is_active
    ? "deactivated"
    : approval && approval !== "approved"
      ? approval
      : "active";
  const summary = payload.activity_summary;
  const earnings = payload.earnings_summary;
  const campaigns = payload.earnings_by_campaign ?? [];
  const recent = payload.recent_attribution_events?.slice(0, 8) ?? [];

  const quality =
    summary && summary.clicks_total > 0
      ? Math.round((summary.clicks_counted / summary.clicks_total) * 100)
      : null;

  const approve = async () => {
    setBusy(true);
    try {
      await adminUpdateUser(userId, { creator_approval_status: "approved" });
      toast.success("Creator approved.");
      load();
      onChanged?.();
    } catch {
      toast.error("Could not approve.");
    } finally {
      setBusy(false);
    }
  };

  const toggleActive = async () => {
    setBusy(true);
    try {
      await adminUpdateUser(userId, { is_active: !u.is_active });
      toast.success(u.is_active ? "Account disabled." : "Account enabled.");
      load();
      onChanged?.();
    } catch {
      toast.error("Could not update.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <AdminDrawerTitle
        title={isBrand ? (u.employer?.company_name || u.name) : u.name}
        status={status}
        subtitle={
          <span className="font-mono">
            {u.public_code || `U-${u.id}`}
            {u.creator?.handle ? ` · @${u.creator.handle}` : ""}
            {kind !== "user" ? ` · ${kind}` : ""}
          </span>
        }
      />

      <AdminDrawerKpis
        items={[
          {
            label: "Clicks",
            value: summary?.clicks_total ?? 0,
            onClick: () => setDataSpec({ kind: "clicks", title: "All clicks" }),
          },
          {
            label: "Counted",
            value: summary?.clicks_counted ?? 0,
            onClick: () => setDataSpec({ kind: "clicks", title: "Counted clicks", countedOnly: true }),
          },
          {
            label: "Signups",
            value: summary?.signups_total ?? 0,
            onClick: () => setDataSpec({ kind: "signups", title: "Signups" }),
          },
          {
            label: "Quality",
            value: quality != null ? `${quality}%` : "—",
          },
        ]}
      />

      <AdminKv
        rows={[
          { label: "Email", value: u.email, mono: true },
          { label: "Roles", value: roles.join(", ") || "—" },
          {
            label: "Profile",
            value: u.creator
              ? `@${u.creator.handle}`
              : u.employer?.company_name || "—",
          },
          {
            label: "KYC / trust",
            value: <AdminPill status={u.creator?.trust_tier || "—"} />,
          },
          {
            label: "Approved earnings",
            value: money(earnings?.approved_usd),
          },
          { label: "Paid", value: money(earnings?.paid_usd) },
          { label: "Payable now", value: money(earnings?.payable_usd) },
          {
            label: "Joined",
            value: u.created_at?.slice(0, 10) || "—",
            mono: true,
          },
        ]}
      />

      {campaigns.length > 0 ? (
        <AdminDrawerSection title="Campaigns">
          {campaigns.slice(0, 10).map((c) => {
            const id = Number(c.campaign_id ?? c.id ?? 0);
            const title = String(c.title ?? c.campaign_title ?? `Campaign #${id}`);
            const st = String(c.status ?? "");
            return (
              <AdminDrawerRow
                key={`${id}-${title}`}
                left={title}
                mid={st || undefined}
                right={
                  c.net_usd != null ? (
                    <span className="font-mono text-[12px] text-[#aeabe8]">
                      {money(Number(c.net_usd))}
                    </span>
                  ) : (
                    <AdminPill status={st || "—"} />
                  )
                }
                onClick={
                  id > 0 && onOpenCampaign ? () => onOpenCampaign(id) : undefined
                }
              />
            );
          })}
        </AdminDrawerSection>
      ) : null}

      {recent.length > 0 ? (
        <AdminDrawerSection title="Recent activity">
          {recent.map((ev, i) => (
            <AdminDrawerRow
              key={String(ev.id ?? i)}
              left={
                <span className="font-mono text-[12px]">
                  #{String(ev.id ?? i)}
                </span>
              }
              mid={String(ev.event_type ?? ev.source ?? "event")}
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

      <UserDataModal spec={dataSpec} userId={userId} onClose={() => setDataSpec(null)} />

      <AdminDrawerActions>
        {isCreator && approval !== "approved" ? (
          <AdminButton variant="primary" disabled={busy} onClick={approve}>
            Approve creator
          </AdminButton>
        ) : null}
        {isBrand && !u.is_active ? (
          <AdminButton variant="primary" disabled={busy} onClick={toggleActive}>
            Enable account
          </AdminButton>
        ) : (
          <AdminButton variant="secondary" disabled={busy} onClick={toggleActive}>
            {u.is_active ? "Disable account" : "Enable account"}
          </AdminButton>
        )}
        <Link
          href={adminUserPath(u.id)}
          className="inline-flex items-center rounded-lg border border-[#34324a] bg-[#232231] px-3.5 py-2 text-sm font-semibold text-[#aeabe8] hover:border-[#4a4870]"
        >
          Full detail →
        </Link>
        <Link
          href={adminPath("/admin/activity/?panel=creator_clicks")}
          className="inline-flex items-center rounded-lg border border-[#34324a] bg-[#232231] px-3.5 py-2 text-sm font-semibold text-[#b4b2c6] hover:text-[#f4f3fa]"
        >
          Conversions
        </Link>
      </AdminDrawerActions>
    </>
  );
}
