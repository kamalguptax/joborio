"use client";

import Link from "next/link";
import { formatMoney } from "@/lib/money";
import { adminUserPath } from "@/lib/staticExport";
import { adminPath } from "@/lib/adminNav";
import {
  AdminDrawerActions,
  AdminDrawerKpis,
  AdminDrawerSection,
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
  geo_city?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  referrer?: string | null;
  device_fingerprint?: string | null;
  user_agent?: string | null;
  click_id?: string | null;
  subid?: string | null;
  destination?: string | null;
  tracking_token_id?: number | null;
  tracking_token?: { id: number; token: string } | null;
  utm?: {
    source?: string | null;
    medium?: string | null;
    campaign?: string | null;
    content?: string | null;
    term?: string | null;
  } | null;
  duplicate_of_event_id?: number | null;
  source?: string | null;
  meta?: {
    title?: string;
    clicked_at?: string;
    duplicate_of_event_id?: number;
    reference_id?: string;
    source?: string;
    category?: string;
    subid?: string;
    destination?: string;
    user_agent?: string;
    ua?: string;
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
  listing?: { title?: string; destination_url?: string | null } | null;
  creator?: {
    handle?: string;
    user?: { id?: number; name?: string; email?: string; public_code?: string } | null;
  } | null;
};

function formatClickTime(value?: string | null): string {
  if (!value) return "—";
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return String(value);
  return parsed.toLocaleString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

function dash(value?: string | number | null): string {
  if (value === null || value === undefined || value === "") return "—";
  return String(value);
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
    row.click_id ||
    row.meta?.reference_id ||
    row.subid ||
    row.tracking_token?.token ||
    row.public_code ||
    row.creator?.user?.public_code ||
    `CK-${row.id}`;
  const userAgent = row.user_agent || row.meta?.user_agent || row.meta?.ua || null;
  const destination =
    row.destination || row.meta?.destination || row.listing?.destination_url || null;
  const referrer = row.referrer || null;
  const geo =
    [row.geo_city, row.geo_country].filter(Boolean).join(", ") ||
    row.geo_country ||
    "—";
  const utmBits = [
    row.utm?.source ? `src=${row.utm.source}` : null,
    row.utm?.medium ? `med=${row.utm.medium}` : null,
    row.utm?.campaign ? `cmp=${row.utm.campaign}` : null,
    row.utm?.content ? `cnt=${row.utm.content}` : null,
    row.utm?.term ? `trm=${row.utm.term}` : null,
  ].filter(Boolean);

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
        subtitle="Full path from brand to payment — all click details"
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

      <AdminDrawerSection title="Conversion">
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
            {
              label: "Company / job",
              value:
                [row.company_name, row.job_title || row.listing?.title]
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
      </AdminDrawerSection>

      <AdminDrawerSection title="Click details">
        <AdminKv
          rows={[
            {
              label: "Counted",
              value: row.is_counted === false ? "No" : row.is_counted ? "Yes" : "—",
            },
            {
              label: "Fraud",
              value: row.fraud_status || (row.is_duplicate ? "dedup" : "—"),
            },
            {
              label: "Duplicate of",
              value: dash(
                row.duplicate_of_event_id ?? row.meta?.duplicate_of_event_id,
              ),
              mono: true,
            },
            { label: "Country / city", value: geo },
            {
              label: "Coords",
              value:
                row.latitude != null && row.longitude != null
                  ? `${row.latitude}, ${row.longitude}`
                  : "—",
              mono: true,
            },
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
              label: "Sub ID",
              value: dash(row.subid || row.meta?.subid),
              mono: true,
            },
            {
              label: "Tracking token",
              value: dash(row.tracking_token?.token || row.tracking_token_id),
              mono: true,
            },
            {
              label: "Destination",
              value: destination ? (
                <a
                  href={destination}
                  target="_blank"
                  rel="noreferrer"
                  className="break-all text-[#8bb7ec] hover:underline"
                >
                  {destination}
                </a>
              ) : (
                "—"
              ),
            },
            {
              label: "Referrer",
              value: referrer ? (
                <span className="break-all">{referrer}</span>
              ) : (
                "—"
              ),
            },
            {
              label: "Device FP",
              value: dash(row.device_fingerprint),
              mono: true,
            },
            {
              label: "User agent",
              value: userAgent ? (
                <span className="break-all text-[12px] text-[#c5d0dc]">
                  {userAgent}
                </span>
              ) : (
                "—"
              ),
            },
            {
              label: "UTM",
              value: utmBits.length ? utmBits.join(" · ") : "—",
              mono: true,
            },
          ]}
        />
      </AdminDrawerSection>

      {row.earning ? (
        <AdminDrawerSection title="Earning">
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
        </AdminDrawerSection>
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
          href={adminPath(
            `/admin/activity/?panel=creator_clicks&search=${encodeURIComponent(String(clickId))}`,
          )}
          className="inline-flex items-center rounded-lg border border-[#24303f] bg-[#101925] px-3.5 py-2 text-sm font-semibold text-[#98a6b8] hover:text-[#ecf0f5]"
        >
          Related clicks
        </Link>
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
