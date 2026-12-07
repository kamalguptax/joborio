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

export default function AdminPublisherDetail({
  publisher,
  onChanged,
}: {
  publisher: AdminPublisherRow;
  onChanged?: () => void;
}) {
  const [comms, setComms] = useState<AdminCommunityRow[]>([]);
  const [busy, setBusy] = useState(false);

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
          },
          { label: "Members", value: publisher.members_count ?? 0 },
          {
            label: "Payable",
            value: formatMoney(Number(publisher.payable_usd) || 0),
          },
          {
            label: "Lifetime",
            value: formatMoney(Number(publisher.lifetime_net_usd) || 0),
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
          <p className="text-[13px] text-[#7b8899]">No communities yet.</p>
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

      <AdminDrawerActions>
        {publisher.status !== "activated" && publisher.status !== "rejected" ? (
          <AdminButton variant="primary" disabled={busy} onClick={activate}>
            {busy ? "Activating…" : "Activate publisher"}
          </AdminButton>
        ) : null}
        <Link
          href={adminPath("/admin/portals")}
          className="inline-flex items-center rounded-lg border border-[#24303f] bg-[#101925] px-3.5 py-2 text-sm font-semibold text-[#8bb7ec] hover:border-[#5a3217]"
        >
          Partner portals
        </Link>
      </AdminDrawerActions>
    </>
  );
}
