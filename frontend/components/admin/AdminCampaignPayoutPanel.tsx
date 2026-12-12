"use client";

import { useEffect, useMemo, useState } from "react";
import { toast } from "@/components/ui/Toast";
import { ApiClientError } from "@/lib/api/client";
import {
  adminCampaignEarnings,
  adminCampaignPayoutCreators,
  adminPushCampaignToWallet,
  type CampaignEarningRow,
  type CampaignPayoutCreatorRow,
  type CampaignPayoutDetail,
} from "@/lib/api/admin";
import AdminExportButtons from "@/components/admin/AdminExportButtons";
import { formatMoney } from "@/lib/money";

function money(n: number) {
  return formatMoney(n, "USD");
}

export default function AdminCampaignPayoutPanel() {
  const [campaigns, setCampaigns] = useState<CampaignEarningRow[]>([]);
  const [organic, setOrganic] = useState<CampaignEarningRow | null>(null);
  const [programKey, setProgramKey] = useState<string>("");
  const [detail, setDetail] = useState<CampaignPayoutDetail | null>(null);
  const [selected, setSelected] = useState<number[]>([]);
  const [loadingList, setLoadingList] = useState(true);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const selectedProgramId = useMemo(() => {
    if (!programKey) return null;
    if (programKey === "organic") return "organic" as const;
    return Number(programKey);
  }, [programKey]);

  const loadCampaigns = () => {
    setLoadingList(true);
    setError(null);
    adminCampaignEarnings()
      .then((res) => {
        const list = [...(res.campaigns ?? [])].sort(
          (a, b) =>
            Number(b.approved_usd ?? 0) - Number(a.approved_usd ?? 0) ||
            Number(b.net_usd ?? 0) - Number(a.net_usd ?? 0),
        );
        setCampaigns(list);
        setOrganic(res.organic ?? null);
        if (!programKey && list.length > 0) {
          setProgramKey(String(list[0].id));
        } else if (!programKey && res.organic) {
          setProgramKey("organic");
        }
      })
      .catch(() => setError("Could not load campaigns."))
      .finally(() => setLoadingList(false));
  };

  const loadDetail = (key: string) => {
    if (!key) {
      setDetail(null);
      return;
    }
    setLoadingDetail(true);
    setSelected([]);
    const id = key === "organic" ? ("organic" as const) : Number(key);
    adminCampaignPayoutCreators(id)
      .then(setDetail)
      .catch(() => {
        setDetail(null);
        toast.error("Could not load campaign creators.");
      })
      .finally(() => setLoadingDetail(false));
  };

  useEffect(() => {
    loadCampaigns();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (programKey) loadDetail(programKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [programKey]);

  const pushableAmount = (r: CampaignPayoutCreatorRow) => {
    const pending = Number(r.pending_usd ?? 0);
    const approved = Number(r.approved_usd ?? 0);
    const fromApi = Number(r.ready_to_push_usd ?? 0);
    // Prefer pending+approved so on-hold rows are pushable even if API is stale.
    return Math.max(fromApi, pending + approved);
  };

  const creators = detail?.creators ?? [];
  const pushableRows = creators.filter((r) => pushableAmount(r) > 0.00005);
  const allSelected =
    creators.length > 0 &&
    creators.every((r) => selected.includes(r.creator_id));
  const selectedPushable = selected.filter((id) =>
    pushableRows.some((r) => r.creator_id === id),
  );
  const readyTotal = creators.reduce((sum, r) => sum + pushableAmount(r), 0);

  const toggle = (id: number) => {
    setSelected((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  const toggleAll = () => {
    if (allSelected) {
      setSelected([]);
      return;
    }
    setSelected(creators.map((r) => r.creator_id));
  };

  const pushWallet = async (creatorIds?: number[]) => {
    if (selectedProgramId == null) {
      toast.error("Select a campaign first.");
      return;
    }
    const ids =
      creatorIds ??
      (selectedPushable.length > 0
        ? selectedPushable
        : pushableRows.map((r) => r.creator_id));
    if (ids.length === 0) {
      toast.error("Select creators with an amount to push (on hold or ready).");
      return;
    }
    setBusy(true);
    try {
      const res = await adminPushCampaignToWallet({
        program_id: selectedProgramId,
        creator_ids: ids,
      });
      if (res.pushed.length === 0) {
        toast.error("Nothing was pushed — no pending/approved amount left.");
      } else {
        toast.success(
          `Pushed ${money(res.total_pushed_usd)} to ${res.pushed.length} wallet(s). Creators can withdraw now.`,
        );
      }
      loadDetail(programKey);
      loadCampaigns();
      setSelected([]);
    } catch (err) {
      toast.error(
        err instanceof ApiClientError
          ? err.message
          : "Could not push amounts to wallets.",
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mt-6 space-y-4">
      <p className="max-w-3xl text-sm text-slate-400">
        Filter by campaign to see who earned how much. Select creators with the
        checkboxes, then push on-hold + approved amounts into their wallets
        (single or bulk). They withdraw from Wallet; you pay those requests under
        Withdrawals with evidence.
      </p>

      <div className="flex flex-wrap items-end gap-3">
        <label className="min-w-[240px] flex-1 text-xs font-semibold text-slate-400">
          Campaign
          <select
            value={programKey}
            onChange={(e) => setProgramKey(e.target.value)}
            className="mt-1 w-full rounded-lg border border-white/15 bg-black/20 px-3 py-2 text-sm text-slate-100"
            disabled={loadingList}
          >
            <option value="">Select campaign…</option>
            {campaigns.map((c) => (
              <option key={String(c.id)} value={String(c.id)}>
                {c.title}
                {c.employer ? ` · ${c.employer}` : ""} · ready{" "}
                {money(Number(c.approved_usd ?? 0))}
              </option>
            ))}
            {organic ? (
              <option value="organic">
                {organic.title} · ready {money(Number(organic.approved_usd ?? 0))}
              </option>
            ) : null}
          </select>
        </label>

        <AdminExportButtons
          filename={`campaign-payout-${programKey || "all"}`}
          columns={[
            {
              key: "creator",
              label: "Creator",
              value: (r: CampaignPayoutCreatorRow) =>
                r.user?.name || r.handle || "",
            },
            {
              key: "handle",
              label: "Handle",
              value: (r) => r.handle || "",
            },
            {
              key: "code",
              label: "Code",
              value: (r) => r.public_code || "",
            },
            {
              key: "email",
              label: "Email",
              value: (r) => r.user?.email || "",
            },
            {
              key: "net",
              label: "Net USD",
              value: (r) => Number(r.net_usd ?? 0),
            },
            {
              key: "pending",
              label: "On hold USD",
              value: (r) => Number(r.pending_usd ?? 0),
            },
            {
              key: "approved",
              label: "Ready to push USD",
              value: (r) => Number(r.ready_to_push_usd ?? 0),
            },
            {
              key: "payable",
              label: "In wallet USD",
              value: (r) => Number(r.payable_usd ?? 0),
            },
            {
              key: "paid",
              label: "Paid USD",
              value: (r) => Number(r.paid_usd ?? 0),
            },
          ]}
          rows={creators}
        />

        <button
          type="button"
          disabled={busy || pushableRows.length === 0}
          onClick={() =>
            void pushWallet(pushableRows.map((r) => r.creator_id))
          }
          className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold disabled:opacity-50"
        >
          {busy ? "Pushing…" : "Push all ready to wallets"}
        </button>
        <button
          type="button"
          disabled={busy || selectedPushable.length === 0}
          onClick={() => void pushWallet(selectedPushable)}
          className="rounded-lg border border-emerald-400/40 bg-emerald-500/10 px-4 py-2 text-sm font-semibold text-emerald-200 disabled:opacity-50"
        >
          Push selected ({selectedPushable.length})
        </button>
        <button
          type="button"
          onClick={() => {
            loadCampaigns();
            if (programKey) loadDetail(programKey);
          }}
          className="rounded-lg border border-white/20 px-4 py-2 text-sm font-semibold"
        >
          Refresh
        </button>
      </div>

      {error ? (
        <p className="rounded-lg border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm text-red-200">
          {error}
        </p>
      ) : null}

      {detail ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {[
            ["Campaign", detail.campaign.title],
            ["Creators", String(detail.totals.creators)],
            ["Ready to push", money(readyTotal)],
            ["Already in wallet", money(detail.totals.payable_usd)],
            ["Paid out", money(detail.totals.paid_usd)],
          ].map(([label, value]) => (
            <div
              key={label}
              className="rounded-xl border border-white/10 bg-white/5 px-4 py-3"
            >
              <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                {label}
              </p>
              <p className="mt-1 text-sm font-semibold text-slate-100">{value}</p>
            </div>
          ))}
        </div>
      ) : null}

      <div className="overflow-x-auto rounded-xl border border-white/10">
        <table className="w-full min-w-[920px] text-left text-sm">
          <thead className="bg-white/5 text-xs uppercase text-slate-400">
            <tr>
              <th className="px-3 py-3">
                <input
                  type="checkbox"
                  checked={allSelected}
                  onChange={toggleAll}
                  disabled={creators.length === 0}
                  title="Select all"
                  aria-label="Select all creators"
                />
              </th>
              <th className="px-3 py-3">Creator</th>
              <th className="px-3 py-3">Net earned</th>
              <th className="px-3 py-3">On hold</th>
              <th className="px-3 py-3">Ready to push</th>
              <th className="px-3 py-3">In wallet</th>
              <th className="px-3 py-3">Paid</th>
              <th className="px-3 py-3" />
            </tr>
          </thead>
          <tbody>
            {loadingDetail ? (
              <tr>
                <td colSpan={8} className="px-4 py-6 text-slate-400">
                  Loading creators…
                </td>
              </tr>
            ) : creators.length === 0 ? (
              <tr>
                <td colSpan={8} className="px-4 py-6 text-slate-400">
                  {programKey
                    ? "No earnings for this campaign yet."
                    : "Select a campaign to see creators."}
                </td>
              </tr>
            ) : (
              creators.map((row) => {
                const ready = pushableAmount(row);
                const pushable = ready > 0.00005;
                const name =
                  row.user?.name ||
                  (row.handle ? `@${row.handle}` : `Creator #${row.creator_id}`);
                return (
                  <tr key={row.creator_id} className="border-t border-white/10">
                    <td className="px-3 py-3">
                      <input
                        type="checkbox"
                        checked={selected.includes(row.creator_id)}
                        onChange={() => toggle(row.creator_id)}
                        aria-label={`Select ${name}`}
                      />
                    </td>
                    <td className="px-3 py-3">
                      <p className="font-semibold">{name}</p>
                      <p className="text-xs text-slate-400">
                        {row.public_code || "—"}
                        {row.user?.email ? ` · ${row.user.email}` : ""}
                        {row.handle ? ` · @${row.handle}` : ""}
                      </p>
                    </td>
                    <td className="px-3 py-3">{money(row.net_usd)}</td>
                    <td className="px-3 py-3">{money(row.pending_usd)}</td>
                    <td className="px-3 py-3 font-semibold text-amber-200">
                      {money(ready)}
                    </td>
                    <td className="px-3 py-3 text-emerald-300">
                      {money(row.payable_usd)}
                    </td>
                    <td className="px-3 py-3">{money(row.paid_usd)}</td>
                    <td className="px-3 py-3 text-right">
                      {pushable ? (
                        <button
                          type="button"
                          disabled={busy}
                          className="text-xs font-semibold text-emerald-300 disabled:opacity-50"
                          onClick={() => void pushWallet([row.creator_id])}
                        >
                          Push to wallet
                        </button>
                      ) : (
                        <span className="text-xs text-slate-500">—</span>
                      )}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
