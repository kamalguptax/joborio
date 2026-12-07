"use client";

import Link from "next/link";
import { formatMoney } from "@/lib/money";
import { adminUserPath } from "@/lib/staticExport";
import { adminPath } from "@/lib/adminNav";
import {
  AdminDrawerActions,
  AdminDrawerKpis,
  AdminDrawerTitle,
  AdminKv,
  AdminPill,
  AdminTrace,
} from "@/components/admin/AdminDetailDrawer";

export type ConversionDetailRow = {
  id: number;
  event_type?: string;
  is_counted?: boolean;
  fraud_status?: string;
  is_duplicate?: boolean;
  ip_address?: string | null;
  created_at?: string;
  geo_country?: string | null;
  source?: string | null;
  meta?: {
    title?: string;
    clicked_at?: string;
    duplicate_of_event_id?: number;
    reference_id?: string;
    source?: string;
    category?: string;
  };
  creator_id?: number;
  user_id?: number;
  creator_name?: string;
  creator_email?: string;
  creator_handle?: string;
  public_code?: string;
  job_title?: string;
  company_name?: string | null;
  work_category?: string | null;
  running_campaign?: {
    id: number;
    title: string;
    status?: string;
    promotion_type?: string;
    pricing_model?: string;
  } | null;
  earning?: {
    id: number;
    net_usd: number;
    gross_usd: number;
    state: string;
    earning_type: string;
  } | null;
  email?: string;
  status?: string;
  listing?: { title?: string } | null;
  creator?: {
    handle?: string;
    user?: { id?: number; name?: string; email?: string; public_code?: string } | null;
  } | null;
};

function formatClickTime(value?: string): string {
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

export default function AdminConversionDetail({
  row,
  onOpenPartner,
  onOpenCampaign,
}: {
  row: ConversionDetailRow;
  onOpenPartner?: (userId: number) => void;
  onOpenCampaign?: (id: number) => void;
}) {
  const name =
    row.creator_name ||
    row.creator?.user?.name ||
    row.creator_email ||
    (row.creator_handle ? `@${row.creator_handle}` : "Partner");
  const uid = row.user_id || row.creator?.user?.id;
  const camp = row.running_campaign;
  const status =
    row.status ||
    (row.is_duplicate
      ? "duplicate"
      : row.is_counted === false
        ? row.fraud_status || "rejected"
        : row.earning?.state || "counted");
  const clickId =
    row.meta?.reference_id ||
    row.public_code ||
    row.creator?.user?.public_code ||
    `CK-${row.id}`;

  const steps = [
    camp
      ? { key: `campaign:${camp.id}`, label: camp.title }
      : { key: "campaign", label: "Campaign" },
    {
      key: uid ? `creator:${uid}` : "creator",
      label: name,
    },
    { key: `click:${clickId}`, label: String(clickId) },
    { key: `conv:${row.id}`, label: `CV-${row.id}` },
  ];
  if (row.earning) {
    steps.push({
      key: `earn:${row.earning.id}`,
      label: `Earning ${formatMoney(row.earning.net_usd)}`,
    });
  }

  return (
    <>
      <AdminDrawerTitle
        title={`CV-${row.id}`}
        status={status}
        subtitle="Full path from brand to payment"
      />

      <AdminTrace
        steps={steps}
        onOpen={(key) => {
          if (key.startsWith("creator:") && uid && onOpenPartner) {
            onOpenPartner(uid);
          }
          if (key.startsWith("campaign:") && camp && onOpenCampaign) {
            onOpenCampaign(camp.id);
          }
        }}
      />

      <AdminKv
        rows={[
          { label: "Click ID", value: String(clickId), mono: true },
          {
            label: "Campaign",
            value: camp ? (
              <button
                type="button"
                className="text-left text-[#8bb7ec] hover:underline"
                onClick={() => onOpenCampaign?.(camp.id)}
              >
                {camp.title}
                {camp.pricing_model
                  ? ` · ${String(camp.pricing_model).toUpperCase()}`
                  : ""}
              </button>
            ) : (
              row.job_title || row.listing?.title || "—"
            ),
          },
          {
            label: "Partner",
            value:
              uid && onOpenPartner ? (
                <button
                  type="button"
                  className="text-left text-[#8bb7ec] hover:underline"
                  onClick={() => onOpenPartner(uid)}
                >
                  {name}
                </button>
              ) : (
                name
              ),
          },
          {
            label: "Event",
            value: row.event_type || row.meta?.category || "click",
          },
          {
            label: "Date",
            value: formatClickTime(row.meta?.clicked_at || row.created_at),
            mono: true,
          },
          { label: "Country", value: row.geo_country || "—" },
          {
            label: "IP",
            value: row.ip_address || "—",
            mono: true,
          },
          {
            label: "Source",
            value: row.source || row.meta?.source || "tracking",
          },
          {
            label: "Company / job",
            value: [row.company_name, row.job_title || row.listing?.title]
              .filter(Boolean)
              .join(" · ") || "—",
          },
          {
            label: "Lead email",
            value: row.email || "—",
            mono: true,
          },
        ]}
      />

      {row.earning ? (
        <>
          <AdminDrawerKpis
            items={[
              {
                label: "Gross",
                value: formatMoney(row.earning.gross_usd),
              },
              {
                label: "Net (partner)",
                value: formatMoney(row.earning.net_usd),
              },
              {
                label: "Type",
                value: row.earning.earning_type,
              },
              {
                label: "Payment",
                value: <AdminPill status={row.earning.state} />,
              },
            ]}
          />
        </>
      ) : null}

      <AdminDrawerActions>
        {uid ? (
          <Link
            href={adminUserPath(uid)}
            className="inline-flex items-center rounded-lg border border-[#24303f] bg-[#101925] px-3.5 py-2 text-sm font-semibold text-[#8bb7ec] hover:border-[#5a3217]"
          >
            Partner detail →
          </Link>
        ) : null}
        <Link
          href={adminPath("/admin/fraud")}
          className="inline-flex items-center rounded-lg border border-[#24303f] bg-[#101925] px-3.5 py-2 text-sm font-semibold text-[#98a6b8] hover:text-[#ecf0f5]"
        >
          Fraud queue
        </Link>
      </AdminDrawerActions>
    </>
  );
}
