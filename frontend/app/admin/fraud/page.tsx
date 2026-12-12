"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  adminFraudQueue,
  adminResolveFraud,
  type AdminFraudFlaggedEvent,
  type AdminFraudQueue,
  type AdminSpamByCreator,
} from "@/lib/api/admin";
import {
  AdminAlert,
  AdminButton,
  AdminLinkButton,
  AdminPageHeader,
  AdminStatCard,
  AdminTableWrap,
} from "@/components/admin/admin-ui";
import { adminPath } from "@/lib/adminNav";
import { toast } from "@/components/ui/Toast";
import { PageSkeleton } from "@/components/ui/Skeleton";
import AdminExportButtons from "@/components/admin/AdminExportButtons";

export default function AdminFraudPage() {
  const [data, setData] = useState<AdminFraudQueue | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [creatorFilter, setCreatorFilter] = useState<number | null>(null);

  const load = () => {
    setError(null);
    adminFraudQueue()
      .then(({ data: res }) => setData(res))
      .catch(() => {
        setData(null);
        setError("Could not load the fraud queue.");
      });
  };

  useEffect(() => {
    load();
  }, []);

  useEffect(() => {
    if (!data) return;
    if (typeof window === "undefined") return;
    if (window.location.hash === "#spam-traffic") {
      document.getElementById("spam-traffic")?.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
    }
  }, [data]);

  if (error && !data) {
    return <AdminAlert tone="error">{error}</AdminAlert>;
  }

  if (!data) {
    return <PageSkeleton />;
  }

  const items = data.items ?? [];
  const flagged: AdminFraudFlaggedEvent[] = data.recent_flagged ?? [];
  const byCreator: AdminSpamByCreator[] = data.by_creator ?? [];
  const stats = data.stats;
  const spamTotal =
    stats.spam_traffic_30d ?? stats.flagged_30d ?? flagged.length;

  const filteredFlagged =
    creatorFilter == null
      ? flagged
      : flagged.filter((row) => row.creator?.id === creatorFilter);

  return (
    <>
      <AdminPageHeader
        title="Fraud & spam traffic"
        description="Open reviews need a decision. Spam traffic is blocked automatically and listed by creator below — click a creator to filter the event log."
        actions={
          <>
            <AdminExportButtons
              filename="fraud-flagged"
              columns={[
                { key: "id", label: "Event ID", value: (r) => r.id },
                {
                  key: "type",
                  label: "Type",
                  value: (r) => r.event_type ?? "",
                },
                {
                  key: "status",
                  label: "Fraud status",
                  value: (r) => r.fraud_status ?? "",
                },
                {
                  key: "counted",
                  label: "Counted",
                  value: (r) => r.is_counted,
                },
                {
                  key: "creator",
                  label: "Creator",
                  value: (r) => r.creator?.handle ?? "",
                },
                {
                  key: "job",
                  label: "Job",
                  value: (r) => r.listing?.title ?? "",
                },
                {
                  key: "ip",
                  label: "IP",
                  value: (r) => r.ip_address ?? "",
                },
                {
                  key: "when",
                  label: "When",
                  value: (r) => r.created_at ?? "",
                },
              ]}
              rows={filteredFlagged}
            />
            <AdminLinkButton href={adminPath("/admin/activity/?panel=creator_clicks")}>
              All click activity
            </AdminLinkButton>
          </>
        }
      />

      <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <AdminStatCard
          label="Spam traffic (30d)"
          value={spamTotal}
          hint="dedup, self-click, velocity…"
        />
        <AdminStatCard label="Open reviews" value={stats.open_reviews} />
        <AdminStatCard
          label="Flagged (30d)"
          value={stats.flagged_30d}
          hint="same as spam total"
        />
        <AdminStatCard
          label="Not counted (30d)"
          value={stats.uncounted_30d}
          hint="blocked before payout"
        />
      </div>

      {data.note ? (
        <p className="mt-4 rounded-xl border border-amber-500/20 bg-amber-500/10 px-4 py-3 text-sm text-amber-100">
          {data.note}
        </p>
      ) : null}

      {stats.by_reason?.length > 0 ? (
        <div className="mt-4 flex flex-wrap gap-2">
          {stats.by_reason.map((row) => (
            <span
              key={row.reason}
              className="rounded-full border border-[#24303f] bg-[#0b131d] px-3 py-1 text-[12px] text-[#98a6b8]"
            >
              <span className="font-semibold text-[#ecf0f5]">{row.reason}</span>
              {" · "}
              {row.count}
            </span>
          ))}
        </div>
      ) : null}

      <section id="spam-traffic" className="mt-10 scroll-mt-24">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-[#ecf0f5]">
              Spam traffic by creator
            </h2>
            <p className="mt-1 text-xs text-[#7b8899]">
              Last 30 days — creators with the most blocked / suspicious
              events. Click a row to filter the event log.
            </p>
          </div>
          {creatorFilter != null ? (
            <button
              type="button"
              onClick={() => setCreatorFilter(null)}
              className="rounded-full border border-[#24303f] bg-[#0b131d] px-3 py-1.5 text-xs font-semibold text-[#98a6b8] hover:text-[#ecf0f5]"
            >
              Clear creator filter
            </button>
          ) : null}
        </div>

        <div className="mt-4">
          <AdminTableWrap>
            <thead className="border-b border-[#182433] text-[10.5px] uppercase tracking-[0.06em] text-[#98a6b8]">
              <tr>
                <th className="px-3 py-2 text-left font-medium">Creator</th>
                <th className="px-3 py-2 text-left font-medium">Email</th>
                <th className="px-3 py-2 text-right font-medium">Spam</th>
                <th className="px-3 py-2 text-right font-medium">Unique IPs</th>
                <th className="px-3 py-2 text-left font-medium">Last seen</th>
                <th className="px-3 py-2 text-left font-medium">Profile</th>
              </tr>
            </thead>
            <tbody>
              {byCreator.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="px-3 py-8 text-center text-sm text-[#7b8899]"
                  >
                    No spam traffic attributed to creators in the last 30 days.
                  </td>
                </tr>
              ) : (
                byCreator.map((row) => {
                  const active = creatorFilter === row.creator_id;
                  return (
                    <tr
                      key={row.creator_id}
                      className={`cursor-pointer border-t border-[#182433] hover:bg-[#0b131d] ${
                        active ? "bg-[#1a0a0e]" : ""
                      }`}
                      onClick={() =>
                        setCreatorFilter((prev) =>
                          prev === row.creator_id ? null : row.creator_id,
                        )
                      }
                    >
                      <td className="px-3 py-2.5 text-[13px] text-[#ecf0f5]">
                        {row.creator?.handle
                          ? `@${row.creator.handle}`
                          : row.creator?.name || `Creator #${row.creator_id}`}
                        {row.creator?.approval_status ? (
                          <span className="ml-2 rounded-full bg-[#24303f] px-1.5 py-0.5 text-[10px] uppercase text-[#98a6b8]">
                            {row.creator.approval_status}
                          </span>
                        ) : null}
                      </td>
                      <td className="px-3 py-2.5 text-[12px] text-[#7b8899]">
                        {row.creator?.email || "—"}
                      </td>
                      <td className="px-3 py-2.5 text-right text-[13px] font-semibold tabular-nums text-[#ff8a96]">
                        {row.spam_count.toLocaleString()}
                      </td>
                      <td className="px-3 py-2.5 text-right text-[13px] tabular-nums text-[#98a6b8]">
                        {row.unique_ips.toLocaleString()}
                      </td>
                      <td className="px-3 py-2.5 font-mono text-[12px] text-[#7b8899]">
                        {row.last_seen_at
                          ? String(row.last_seen_at)
                              .slice(0, 16)
                              .replace("T", " ")
                          : "—"}
                      </td>
                      <td className="px-3 py-2.5">
                        {row.creator?.user_id ? (
                          <Link
                            href={adminPath(
                              `/admin/users/${row.creator.user_id}`,
                            )}
                            onClick={(e) => e.stopPropagation()}
                            className="text-[12px] font-semibold text-[#8fbff5] hover:underline"
                          >
                            Open
                          </Link>
                        ) : (
                          <span className="text-[12px] text-[#7b8899]">—</span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </AdminTableWrap>
        </div>
      </section>

      <section className="mt-10">
        <h2 className="text-sm font-semibold text-[#ecf0f5]">
          Spam event log
          {creatorFilter != null ? " (filtered)" : ""}
        </h2>
        <p className="mt-1 text-xs text-[#7b8899]">
          Recent blocked or suspicious events
          {creatorFilter != null
            ? " for the selected creator"
            : " (including automatic dedup)"}
          .
        </p>

        <div className="mt-4">
          <AdminTableWrap>
            <thead className="border-b border-[#182433] text-[10.5px] uppercase tracking-[0.06em] text-[#98a6b8]">
              <tr>
                <th className="px-3 py-2 text-left font-medium">When</th>
                <th className="px-3 py-2 text-left font-medium">Creator</th>
                <th className="px-3 py-2 text-left font-medium">Flag</th>
                <th className="px-3 py-2 text-left font-medium">Listing</th>
                <th className="px-3 py-2 text-left font-medium">IP</th>
              </tr>
            </thead>
            <tbody>
              {filteredFlagged.length === 0 ? (
                <tr>
                  <td
                    colSpan={5}
                    className="px-3 py-8 text-center text-sm text-[#7b8899]"
                  >
                    {creatorFilter != null
                      ? "No flagged events for this creator in the loaded log."
                      : "No flagged events in the last 30 days."}
                  </td>
                </tr>
              ) : (
                filteredFlagged.map((row) => (
                  <tr
                    key={row.id}
                    className="border-t border-[#182433] hover:bg-[#0b131d]"
                  >
                    <td className="px-3 py-2.5 font-mono text-[12px] text-[#7b8899]">
                      {row.created_at?.slice(0, 16).replace("T", " ") || "—"}
                    </td>
                    <td className="px-3 py-2.5 text-[13px] text-[#ecf0f5]">
                      {row.creator?.handle
                        ? `@${row.creator.handle}`
                        : row.creator?.name || "—"}
                      {row.creator?.email ? (
                        <span className="block text-[11px] text-[#7b8899]">
                          {row.creator.email}
                        </span>
                      ) : null}
                    </td>
                    <td className="px-3 py-2.5">
                      <span className="rounded-full bg-[#ff5d6c]/15 px-2 py-0.5 text-[11px] font-semibold uppercase text-[#ff5d6c]">
                        {row.fraud_status || "flagged"}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 text-[13px] text-[#98a6b8]">
                      {row.listing?.title || "—"}
                      {row.listing?.company_name ? (
                        <span className="block text-[11px] text-[#7b8899]">
                          {row.listing.company_name}
                        </span>
                      ) : null}
                    </td>
                    <td className="px-3 py-2.5 font-mono text-[12px] text-[#7b8899]">
                      {row.ip_address || "—"}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </AdminTableWrap>
        </div>
      </section>

      <section className="mt-10">
        <h2 className="text-sm font-semibold text-[#ecf0f5]">Open reviews</h2>
        <p className="mt-1 text-xs text-[#7b8899]">
          Self-clicks, velocity spikes, datacenter IPs, and repeat dedup abuse.
        </p>

        <ul className="mt-4 space-y-3">
          {items.length === 0 ? (
            <li className="rounded-xl border border-[#182433] bg-[#070d15] px-4 py-6 text-sm text-[#7b8899]">
              No open reviews right now. Check spam traffic above — duplicate
              clicks are blocked automatically and usually do not create a
              review.
            </li>
          ) : (
            items.map((row) => {
              const creator = row.creator as
                | { handle?: string; name?: string; email?: string }
                | null
                | undefined;
              return (
                <li
                  key={String(row.id)}
                  className="rounded-xl border border-[#182433] bg-[#070d15] p-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="font-semibold text-[#ecf0f5]">
                        Review #{String(row.id)} · {String(row.reason)}
                      </p>
                      <p className="mt-1 text-sm text-[#98a6b8]">
                        {creator?.handle
                          ? `@${creator.handle}`
                          : creator?.name || "Unknown creator"}
                        {creator?.email ? ` · ${creator.email}` : ""}
                      </p>
                      <p className="mt-1 font-mono text-[12px] text-[#7b8899]">
                        {String(row.created_at ?? "")
                          .slice(0, 19)
                          .replace("T", " ")}
                      </p>
                    </div>
                    <div className="flex gap-2">
                      <AdminButton
                        variant="secondary"
                        disabled={busyId === Number(row.id)}
                        onClick={async () => {
                          setBusyId(Number(row.id));
                          try {
                            await adminResolveFraud(Number(row.id), {
                              status: "dismissed",
                            });
                            toast.success("Fraud review dismissed.");
                            load();
                          } catch {
                            toast.error("Could not update the review.");
                          } finally {
                            setBusyId(null);
                          }
                        }}
                      >
                        Dismiss
                      </AdminButton>
                      <AdminButton
                        variant="danger"
                        disabled={busyId === Number(row.id)}
                        onClick={async () => {
                          setBusyId(Number(row.id));
                          try {
                            await adminResolveFraud(Number(row.id), {
                              status: "resolved",
                            });
                            toast.success("Fraud review resolved.");
                            load();
                          } catch {
                            toast.error("Could not update the review.");
                          } finally {
                            setBusyId(null);
                          }
                        }}
                      >
                        Resolve
                      </AdminButton>
                    </div>
                  </div>
                </li>
              );
            })
          )}
        </ul>
      </section>
    </>
  );
}
