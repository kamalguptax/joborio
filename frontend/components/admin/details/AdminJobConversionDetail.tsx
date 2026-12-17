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
} from "@/components/admin/AdminDetailDrawer";

export type JobConversionCreator = {
  creator_id: number;
  user_id?: number | null;
  creator_name?: string | null;
  creator_email?: string | null;
  creator_handle?: string | null;
  public_code?: string | null;
  clicks: number;
  counted_clicks: number;
  conversions: number;
  conversion_rate: number;
  earned_usd: number;
  last_click_at?: string | null;
};

export type JobConversionEvent = {
  id: number;
  event_type: string;
  is_counted: boolean;
  fraud_status?: string | null;
  ip_address?: string | null;
  created_at?: string | null;
  creator_id?: number | null;
  user_id?: number | null;
  creator_name?: string | null;
  creator_email?: string | null;
  creator_handle?: string | null;
  earning_net_usd?: number | null;
  earning_state?: string | null;
  earning_type?: string | null;
  reference_id?: string | null;
};

export type JobConversionDetail = {
  job_key: string;
  listing_id?: number | null;
  program_id?: number | null;
  job_title: string;
  company_name?: string | null;
  campaign_title?: string | null;
  promotion_type?: string | null;
  pricing_model?: string | null;
  work_category?: string | null;
  clicks: number;
  counted_clicks: number;
  duplicate_clicks: number;
  conversions: number;
  conversion_rate: number;
  creators: number;
  earned_usd: number;
  gross_usd: number;
  last_click_at?: string | null;
  by_creator: JobConversionCreator[];
  recent_events?: JobConversionEvent[];
};

function formatClickTime(value?: string | null): string {
  if (!value) return "—";
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return String(value).slice(0, 16);
  return parsed.toLocaleString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

export default function AdminJobConversionDetail({
  data,
  loading,
  onOpenPartner,
  onOpenCampaign,
  onViewClicks,
}: {
  data: JobConversionDetail | null;
  loading?: boolean;
  onOpenPartner?: (userId: number) => void;
  onOpenCampaign?: (programId: number) => void;
  onViewClicks?: (jobKey: string) => void;
}) {
  if (loading || !data) {
    return (
      <p className="text-sm text-[#b4b2c6]">
        {loading ? "Loading job details…" : "No job selected."}
      </p>
    );
  }

  return (
    <div className="space-y-5">
      <AdminDrawerTitle
        title={data.job_title}
        status="job"
        subtitle={[
          "Job / campaign conversions",
          data.company_name,
          data.campaign_title,
          data.work_category,
        ]
          .filter(Boolean)
          .join(" · ")}
      />

      <AdminDrawerKpis
        items={[
          { label: "Clicks", value: data.clicks.toLocaleString() },
          { label: "Counted", value: data.counted_clicks.toLocaleString() },
          {
            label: "Conversions",
            value: data.conversions.toLocaleString(),
          },
          {
            label: "Conv. rate",
            value: `${data.conversion_rate}%`,
          },
          {
            label: "Earned (net)",
            value: formatMoney(data.earned_usd, "USD"),
          },
          {
            label: "Creators",
            value: data.creators.toLocaleString(),
          },
        ]}
      />

      <AdminKv
        rows={[
          { label: "Campaign", value: data.campaign_title || "Organic / XML" },
          { label: "Pricing", value: data.pricing_model || "—" },
          { label: "Category", value: data.work_category || "—" },
          { label: "Duplicates", value: String(data.duplicate_clicks) },
          {
            label: "Gross billable",
            value: formatMoney(data.gross_usd, "USD"),
          },
          {
            label: "Last activity",
            value: formatClickTime(data.last_click_at),
          },
          { label: "Job key", value: data.job_key, mono: true },
        ]}
      />

      <AdminDrawerActions>
        {data.program_id && onOpenCampaign ? (
          <button
            type="button"
            className="rounded-lg border border-white/20 px-3 py-1.5 text-xs font-semibold"
            onClick={() => onOpenCampaign(data.program_id!)}
          >
            Open campaign
          </button>
        ) : null}
        {onViewClicks ? (
          <button
            type="button"
            className="rounded-lg bg-purple-600 px-3 py-1.5 text-xs font-semibold"
            onClick={() => onViewClicks(data.job_key)}
          >
            View raw clicks
          </button>
        ) : null}
        {data.listing_id ? (
          <Link
            href={adminPath(`/admin/listings`)}
            className="rounded-lg border border-white/20 px-3 py-1.5 text-xs font-semibold"
          >
            Job listings
          </Link>
        ) : null}
      </AdminDrawerActions>

      <div>
        <h3 className="text-sm font-semibold text-[#f4f3fa]">
          Creators involved
        </h3>
        <p className="mt-1 text-xs text-[#8e8ca3]">
          Every creator who drove clicks or earnings on this job.
        </p>
        <div className="mt-3 overflow-x-auto rounded-xl border border-white/10">
          <table className="w-full min-w-[560px] text-left text-sm">
            <thead className="bg-white/5 text-[10px] uppercase text-slate-400">
              <tr>
                <th className="px-3 py-2">Creator</th>
                <th className="px-3 py-2 text-right">Clicks</th>
                <th className="px-3 py-2 text-right">Conv.</th>
                <th className="px-3 py-2 text-right">Rate</th>
                <th className="px-3 py-2 text-right">Earned</th>
              </tr>
            </thead>
            <tbody>
              {data.by_creator.length === 0 ? (
                <tr>
                  <td
                    colSpan={5}
                    className="px-3 py-6 text-center text-slate-500"
                  >
                    No creator attribution for this job yet.
                  </td>
                </tr>
              ) : (
                data.by_creator.map((row) => {
                  const name =
                    row.creator_name ||
                    (row.creator_handle
                      ? `@${row.creator_handle}`
                      : `Creator #${row.creator_id}`);
                  return (
                    <tr
                      key={row.creator_id}
                      className="border-t border-white/10 align-top"
                    >
                      <td className="px-3 py-2">
                        {row.user_id && onOpenPartner ? (
                          <button
                            type="button"
                            className="font-semibold text-[#aeabe8]"
                            onClick={() => onOpenPartner(row.user_id!)}
                          >
                            {name}
                          </button>
                        ) : (
                          <span className="font-semibold">{name}</span>
                        )}
                        <div className="text-[11px] text-slate-400">
                          {row.creator_email || "—"}
                          {row.public_code ? ` · ${row.public_code}` : ""}
                        </div>
                        {row.user_id ? (
                          <Link
                            href={adminUserPath(row.user_id)}
                            className="text-[11px] text-purple-300 underline"
                          >
                            Profile
                          </Link>
                        ) : null}
                      </td>
                      <td className="px-3 py-2 text-right tabular-nums">
                        {row.clicks.toLocaleString()}
                        <div className="text-[10px] text-slate-500">
                          {row.counted_clicks} counted
                        </div>
                      </td>
                      <td className="px-3 py-2 text-right tabular-nums">
                        {row.conversions.toLocaleString()}
                      </td>
                      <td className="px-3 py-2 text-right tabular-nums text-slate-300">
                        {row.conversion_rate}%
                      </td>
                      <td className="px-3 py-2 text-right font-semibold tabular-nums text-emerald-300">
                        {formatMoney(row.earned_usd, "USD")}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      <div>
        <h3 className="text-sm font-semibold text-[#f4f3fa]">
          Every click / activity
        </h3>
        <p className="mt-1 text-xs text-[#8e8ca3]">
          Latest {(data.recent_events ?? []).length} events on this job
          (newest first).
        </p>
        <ul className="mt-3 max-h-[420px] space-y-2 overflow-y-auto text-sm">
          {(data.recent_events ?? []).length === 0 ? (
            <li className="rounded-lg border border-white/10 px-3 py-4 text-center text-slate-500">
              No click events for this job yet.
            </li>
          ) : (
            (data.recent_events ?? []).map((ev) => {
              const who =
                ev.creator_name ||
                (ev.creator_handle ? `@${ev.creator_handle}` : null) ||
                "Unknown creator";
              return (
                <li
                  key={ev.id}
                  className="rounded-lg border border-white/10 px-3 py-2"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <span className="font-semibold text-zinc-100">
                        #{ev.id} · {ev.event_type}
                      </span>
                      <div className="text-xs text-slate-400">
                        {who}
                        {ev.creator_email ? ` · ${ev.creator_email}` : ""}
                        {ev.reference_id ? ` · ref ${ev.reference_id}` : ""}
                      </div>
                    </div>
                    <div className="text-right text-xs">
                      {ev.earning_net_usd != null ? (
                        <div className="font-semibold text-emerald-300">
                          {formatMoney(ev.earning_net_usd, "USD")}
                          {ev.earning_type ? ` ${ev.earning_type}` : ""}
                          {ev.earning_state ? ` · ${ev.earning_state}` : ""}
                        </div>
                      ) : (
                        <div className="text-slate-400">
                          {ev.is_counted ? "counted" : ev.fraud_status || "—"}
                        </div>
                      )}
                      <div className="text-slate-500">
                        {formatClickTime(ev.created_at)} · IP{" "}
                        {ev.ip_address || "—"}
                      </div>
                    </div>
                  </div>
                  {ev.user_id && onOpenPartner ? (
                    <button
                      type="button"
                      className="mt-1 text-[11px] text-purple-300 underline"
                      onClick={() => onOpenPartner(ev.user_id!)}
                    >
                      Open creator
                    </button>
                  ) : null}
                </li>
              );
            })
          )}
        </ul>
      </div>
    </div>
  );
}
