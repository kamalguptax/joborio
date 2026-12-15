"use client";

import { useCallback, useEffect, useState } from "react";
import { Ban, Eye } from "lucide-react";
import {
  adminRiskAccounts,
  type AdminRiskAccount,
  type AdminRiskAccounts,
} from "@/lib/api/admin";
import {
  AdminAlert,
  AdminIconAction,
  AdminPageHeader,
  AdminSelect,
  AdminStatCard,
  AdminTableWrap,
} from "@/components/admin/admin-ui";
import DisableAccountModal from "@/components/admin/DisableAccountModal";
import AdminExportButtons from "@/components/admin/AdminExportButtons";
import { TableSkeleton } from "@/components/ui/Skeleton";
import { adminUserPath } from "@/lib/staticExport";

type TypeFilter = "all" | "creator" | "publisher";
type LevelFilter = "all" | "high" | "medium";

const LEVEL_STYLE: Record<AdminRiskAccount["level"], string> = {
  high: "border-red-900/80 bg-red-950/50 text-red-200",
  medium: "border-amber-900/80 bg-amber-950/40 text-amber-100",
  low: "border-zinc-700 bg-zinc-900 text-zinc-300",
};

const LEVEL_LABEL: Record<AdminRiskAccount["level"], string> = {
  high: "High risk",
  medium: "Medium risk",
  low: "Low risk",
};

function statLine(row: AdminRiskAccount): string {
  const s = row.stats;
  if (row.kind === "creator") {
    return `${s.events ?? 0} clicks, ${s.flagged ?? 0} flagged, ${s.unique_ips ?? 0} IPs`;
  }
  return `${s.clicks ?? 0} clicks, ${s.leads ?? 0} leads, ${s.rejected ?? 0} rejected, ${s.reversed ?? 0} reversed`;
}

/** Reason text for the warning / disable message: plain English, max 500 characters. */
function buildSuggestedReason(row: AdminRiskAccount, days: number): string {
  const head = `We found problems with your account activity in the last ${days} days: `;
  const tail = " Please stop this activity. If you think this is a mistake, contact support.";
  const parts = row.reasons.map((r) => r.user_text ?? `${r.label} (${r.detail})`);
  let used: string[] = [];
  for (const part of parts) {
    const next = [...used, part];
    if ((head + next.join("; ") + "." + tail).length > 500) break;
    used = next;
  }
  if (used.length === 0) return (head + "unusual traffic." + tail).slice(0, 500);
  return head + used.join("; ") + "." + tail;
}

function fmtDate(iso?: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString();
}

export default function AdminRiskPage() {
  const [data, setData] = useState<AdminRiskAccounts | null>(null);
  const [type, setType] = useState<TypeFilter>("all");
  const [level, setLevel] = useState<LevelFilter>("all");
  const [days, setDays] = useState(30);
  const [includeDisabled, setIncludeDisabled] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [target, setTarget] = useState<AdminRiskAccount | null>(null);

  const load = useCallback(() => {
    setLoading(true);
    setError(null);
    adminRiskAccounts({ type, level, days, includeDisabled })
      .then(setData)
      .catch((err) => {
        setData(null);
        setError(err instanceof Error ? err.message : "Could not load risky accounts.");
      })
      .finally(() => setLoading(false));
  }, [type, level, days, includeDisabled]);

  useEffect(() => {
    load();
  }, [load]);

  const items = data?.items ?? [];

  return (
    <>
      <AdminPageHeader
        title="Risky accounts"
        description="Creators and publishers whose traffic looks like misuse, highest risk first. Each row says why. Open the account to check, then send a final warning and disable it if needed."
        actions={
          <AdminExportButtons
            filename="risky-accounts"
            columns={[
              { key: "type", label: "Type", value: (r) => r.kind },
              { key: "name", label: "Name", value: (r) => r.name },
              { key: "email", label: "Email", value: (r) => r.email },
              { key: "score", label: "Risk score", value: (r) => r.risk_score },
              { key: "level", label: "Level", value: (r) => r.level },
              {
                key: "why",
                label: "Why",
                value: (r) => r.reasons.map((x) => `${x.label} (${x.detail})`).join("; "),
              },
              { key: "active", label: "Active", value: (r) => r.is_active },
            ]}
            rows={items}
          />
        }
      />

      <div className="mt-6 grid gap-3 sm:grid-cols-3">
        <AdminStatCard label="High risk" value={data?.counts.high ?? 0} hint="Score 60 or more" />
        <AdminStatCard label="Medium risk" value={data?.counts.medium ?? 0} hint="Score 30 to 59" />
        <AdminStatCard label="Low risk" value={data?.counts.low ?? 0} hint="Score under 30" />
      </div>

      <div className="mt-6 flex flex-wrap items-end gap-3">
        <label className="text-sm text-zinc-400">
          <span className="mb-1 block">Account type</span>
          <AdminSelect value={type} onChange={(e) => setType(e.target.value as TypeFilter)}>
            <option value="all">Creators and publishers</option>
            <option value="creator">Creators</option>
            <option value="publisher">Publishers</option>
          </AdminSelect>
        </label>
        <label className="text-sm text-zinc-400">
          <span className="mb-1 block">Risk level</span>
          <AdminSelect value={level} onChange={(e) => setLevel(e.target.value as LevelFilter)}>
            <option value="all">All levels</option>
            <option value="high">High only</option>
            <option value="medium">Medium only</option>
          </AdminSelect>
        </label>
        <label className="text-sm text-zinc-400">
          <span className="mb-1 block">Period</span>
          <AdminSelect value={days} onChange={(e) => setDays(Number(e.target.value))}>
            <option value={7}>Last 7 days</option>
            <option value={30}>Last 30 days</option>
            <option value={90}>Last 90 days</option>
          </AdminSelect>
        </label>
        <label className="flex items-center gap-2 pb-2.5 text-sm text-zinc-300">
          <input
            type="checkbox"
            checked={includeDisabled}
            onChange={(e) => setIncludeDisabled(e.target.checked)}
          />
          Show disabled accounts
        </label>
      </div>

      {error ? (
        <div className="mt-4">
          <AdminAlert tone="error">{error}</AdminAlert>
        </div>
      ) : null}

      <div className="mt-4">
        {loading && !data ? (
          <TableSkeleton />
        ) : items.length === 0 && !error ? (
          <AdminAlert tone="info">
            No risky accounts in the last {days} days. Accounts appear here when their traffic
            is flagged or their leads keep getting rejected.
          </AdminAlert>
        ) : (
          <AdminTableWrap>
            <thead className="border-b border-zinc-800 text-xs text-zinc-500">
              <tr>
                <th className="px-4 py-3">Account</th>
                <th className="px-4 py-3">Risk</th>
                <th className="px-4 py-3">Why it is flagged</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {items.map((row) => (
                <tr key={`${row.kind}-${row.user_id}`} className="border-b border-zinc-800/70 align-top">
                  <td className="px-4 py-3">
                    <p className="font-semibold text-zinc-100">{row.label}</p>
                    <p className="text-xs text-zinc-500">
                      {row.kind === "creator" ? "Creator" : "Publisher"}
                      {row.code ? ` ${row.code}` : ""} · {row.email}
                    </p>
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`inline-block rounded-full border px-2.5 py-0.5 text-xs font-semibold ${LEVEL_STYLE[row.level]}`}
                    >
                      {LEVEL_LABEL[row.level]} · {row.risk_score}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <ul className="space-y-1">
                      {row.reasons.map((reason) => (
                        <li key={reason.code} className="text-zinc-200">
                          {reason.label}
                          <span className="text-zinc-500"> — {reason.detail}</span>
                        </li>
                      ))}
                    </ul>
                    <p className="mt-2 text-xs text-zinc-500">{statLine(row)}</p>
                  </td>
                  <td className="px-4 py-3 text-xs">
                    {row.is_active ? (
                      <span className="text-emerald-400">Active</span>
                    ) : (
                      <span className="text-red-400">Disabled</span>
                    )}
                    {row.final_warning_sent_at ? (
                      <p className="mt-1 text-amber-300">
                        Warned {fmtDate(row.final_warning_sent_at)}
                      </p>
                    ) : null}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex justify-end gap-1.5">
                      <AdminIconAction
                        label="Open account"
                        tone="view"
                        href={adminUserPath(row.user_id, "activity")}
                      >
                        <Eye size={16} />
                      </AdminIconAction>
                      {row.is_active ? (
                        <AdminIconAction
                          label="Warn or disable"
                          tone="secondary"
                          onClick={() => setTarget(row)}
                        >
                          <Ban size={16} />
                        </AdminIconAction>
                      ) : null}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </AdminTableWrap>
        )}
      </div>

      {target ? (
        <DisableAccountModal
          target={{
            id: target.user_id,
            name: target.name,
            email: target.email,
            final_warning_sent_at: target.final_warning_sent_at,
            suggestedReason: buildSuggestedReason(target, data?.days ?? days),
          }}
          onClose={() => setTarget(null)}
          onDone={load}
        />
      ) : null}
    </>
  );
}
