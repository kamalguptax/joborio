"use client";

import { useEffect, useState } from "react";
import {
  adminFraudQueue,
  adminResolveFraud,
  type AdminFraudFlaggedEvent,
  type AdminFraudQueue,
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

export default function AdminFraudPage() {
  const [data, setData] = useState<AdminFraudQueue | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);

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

  if (error && !data) {
    return <AdminAlert tone="error">{error}</AdminAlert>;
  }

  if (!data) {
    return <PageSkeleton />;
  }

  const items = data.items ?? [];
  const flagged: AdminFraudFlaggedEvent[] = data.recent_flagged ?? [];
  const stats = data.stats;

  return (
    <>
      <AdminPageHeader
        title="Fraud & complaints"
        description="Open reviews need a decision. Most bad traffic is blocked automatically and shows under flagged events — it does not always open a review."
        actions={
          <AdminLinkButton href={adminPath("/admin/activity/?panel=clicks")}>
            Conversions
          </AdminLinkButton>
        }
      />

      <div className="mt-6 grid gap-3 sm:grid-cols-3">
        <AdminStatCard label="Open reviews" value={stats.open_reviews} />
        <AdminStatCard
          label="Flagged (30d)"
          value={stats.flagged_30d}
          hint="dedup, self-click, velocity, etc."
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

      <section className="mt-8">
        <h2 className="text-sm font-semibold text-[#ecf0f5]">Open reviews</h2>
        <p className="mt-1 text-xs text-[#7b8899]">
          Self-clicks, velocity spikes, datacenter IPs, and repeat dedup abuse.
        </p>

        <ul className="mt-4 space-y-3">
          {items.length === 0 ? (
            <li className="rounded-xl border border-[#182433] bg-[#070d15] px-4 py-6 text-sm text-[#7b8899]">
              No open reviews right now. Check flagged events below — duplicate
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
                        {String(row.created_at ?? "").slice(0, 19).replace("T", " ")}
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

      <section className="mt-10">
        <h2 className="text-sm font-semibold text-[#ecf0f5]">
          Recent flagged traffic
        </h2>
        <p className="mt-1 text-xs text-[#7b8899]">
          Last 30 days — blocked or suspicious events (including automatic
          dedup).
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
              {flagged.length === 0 ? (
                <tr>
                  <td
                    colSpan={5}
                    className="px-3 py-8 text-center text-sm text-[#7b8899]"
                  >
                    No flagged events in the last 30 days.
                  </td>
                </tr>
              ) : (
                flagged.map((row) => (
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
    </>
  );
}
