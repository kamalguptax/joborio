"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  adminActivatePublisher,
  adminListCommunities,
  type AdminCommunityRow,
  type AdminPublisherRow,
} from "@/lib/api/admin";
import { formatMoney } from "@/lib/money";
import { toast } from "@/components/ui/Toast";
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

export default function AdminPublisherDetail({
  publisher,
  onChanged,
}: {
  publisher: AdminPublisherRow;
  onChanged?: () => void;
}) {
  const [comms, setComms] = useState<AdminCommunityRow[]>([]);
  const [busy, setBusy] = useState(false);
  const [dataSpec, setDataSpec] = useState<UserDataSpec | null>(null);
  const ownerId = publisher.owner?.id ?? null;

  useEffect(() => {
    adminListCommunities({ publisher_id: publisher.id, limit: 20 })
      .then((res) => setComms(res.communities))
      .catch(() => setComms([]));
  }, [publisher.id]);

  const activate = async () => {
    setBusy(true);
    try {
      await adminActivatePublisher(publisher.id);
      toast.success("Publisher activated.");
      onChanged?.();
    } catch {
      toast.error("Could not activate publisher.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <AdminDrawerTitle
        title={publisher.display_name}
        status={publisher.status_label || publisher.status}
        subtitle={
          <span className="font-mono">
            {publisher.code} · @{publisher.username} · {publisher.country_code}
          </span>
        }
      />

      <AdminDrawerKpis
        items={[
          {
            label: "Communities",
            value: publisher.communities_count ?? comms.length,
            onClick: () =>
              setDataSpec({ kind: "communities", title: "Communities", publisherId: publisher.id }),
          },
          {
            label: "Members",
            value: publisher.members_count ?? 0,
            onClick: () =>
              setDataSpec({ kind: "communities", title: "Members by community", publisherId: publisher.id }),
          },
          {
            label: "Payable",
            value: formatMoney(Number(publisher.payable_usd) || 0),
            onClick: ownerId
              ? () => setDataSpec({ kind: "earnings", title: "Payable earnings", status: "payable" })
              : undefined,
          },
          {
            label: "Lifetime",
            value: formatMoney(Number(publisher.lifetime_net_usd) || 0),
            onClick: ownerId
              ? () => setDataSpec({ kind: "earnings", title: "Lifetime earnings" })
              : undefined,
          },
        ]}
      />

      <AdminKv
        rows={[
          {
            label: "Owner",
            value: publisher.owner?.name
              ? `${publisher.owner.name}${publisher.owner.email ? ` · ${publisher.owner.email}` : ""}`
              : "—",
          },
          {
            label: "Network",
            value: publisher.network_type,
          },
          {
            label: "Website",
            value: publisher.website_url || "—",
            mono: true,
          },
          {
            label: "Social",
            value: publisher.social_url || "—",
            mono: true,
          },
          {
            label: "Paid",
            value: formatMoney(Number(publisher.paid_usd) || 0),
          },
          {
            label: "KYC",
            value: (
              <AdminPill
                status={
                  publisher.status === "activated" ? "verified" : "pending"
                }
              />
            ),
          },
          {
            label: "Created",
            value: publisher.created_at?.slice(0, 10) || "—",
            mono: true,
          },
          {
            label: "Activated",
            value: publisher.activated_at?.slice(0, 10) || "—",
            mono: true,
          },
        ]}
      />

      <AdminDrawerSection title="Network">
        {comms.length === 0 ? (
          <p className="text-[13px] text-[#8e8ca3]">No communities yet.</p>
        ) : (
          comms.map((c) => (
            <AdminDrawerRow
              key={c.id}
              left={c.name}
              mid={`${c.members_active}/${c.members_total} members`}
              right={<AdminPill status={c.status} />}
            />
          ))
        )}
      </AdminDrawerSection>

      <UserDataModal spec={dataSpec} userId={ownerId} onClose={() => setDataSpec(null)} />

      <AdminDrawerActions>
        {publisher.status !== "activated" && publisher.status !== "rejected" ? (
          publisher.onboarding_completed === false ? (
            <p className="text-xs text-zinc-500">
              Onboarding not finished yet. This publisher can be approved once it is completed.
            </p>
          ) : (
            <AdminButton variant="primary" disabled={busy} onClick={activate}>
              {busy ? "Activating…" : "Activate publisher"}
            </AdminButton>
          )
        ) : null}
      </AdminDrawerActions>
    </>
  );
}
