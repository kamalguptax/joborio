"use client";

import { useEffect, useState } from "react";
import {
  adminActivateProgram,
  adminGetProgram,
  adminPauseProgram,
} from "@/lib/api/admin";
import { formatMoney } from "@/lib/money";
import { toast } from "@/components/ui/Toast";
import { adminPath } from "@/lib/adminNav";
import Link from "next/link";
import {
  AdminDrawerActions,
  AdminDrawerTitle,
  AdminKv,
  AdminPill,
} from "@/components/admin/AdminDetailDrawer";
import { AdminButton } from "@/components/admin/admin-ui";

function money(n?: number | null, digits = 2) {
  return formatMoney(Number(n) || 0, null, digits);
}

export default function AdminCampaignDetail({
  programId,
  onOpenBrand,
  onChanged,
}: {
  programId: number;
  onOpenBrand?: (userId: number) => void;
  onChanged?: () => void;
}) {
  const [program, setProgram] = useState<Record<string, unknown> | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = () => {
    setError(null);
    adminGetProgram(programId)
      .then((res) => setProgram(res.program))
      .catch(() => setError("Could not load campaign."));
  };

  useEffect(() => {
    setProgram(null);
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [programId]);

  if (error) return <p className="text-sm text-[#ff5d6c]">{error}</p>;
  if (!program) return <p className="text-sm text-[#7b8899]">Loading campaign…</p>;

  const listing = (program.listing ?? {}) as Record<string, unknown>;
  const title = String(program.title ?? "Campaign");
  const status = String(program.status ?? "—");
  const model = String(program.pricing_model ?? "—").toUpperCase();
  const price = Number(program.rate_usd ?? 0);
  const budget = Number(program.budget_total_usd ?? 0);
  const spent = Number(program.budget_spent_usd ?? 0);
  const pct = budget > 0 ? ((spent / budget) * 100).toFixed(1) : "0";
  const country =
    (Array.isArray(program.target_countries)
      ? (program.target_countries as string[]).join(", ")
      : null) ||
    String(listing.country_code ?? program.country_code ?? "—");
  const brandName = String(
    program.company_name || listing.company_name || "—",
  );
  const employerUserId = Number(
    program.employer_user_id ?? program.user_id ?? 0,
  );
  const partners = Number(
    program.partners_assigned ?? program.creator_count ?? program.joins_count ?? 0,
  );
  const approved = Number(program.approved_results ?? program.leads_count ?? 0);
  const rejected = Number(program.rejected_results ?? 0);

  const canActivate =
    status === "pending_review" ||
    status === "paused" ||
    status === "budget_exhausted";
  const canPause = status === "active" || status === "running";

  const setStatus = async (next: "activate" | "pause") => {
    setBusy(true);
    try {
      if (next === "activate") await adminActivateProgram(programId);
      else await adminPauseProgram(programId);
      toast.success(next === "activate" ? "Campaign activated." : "Campaign paused.");
      load();
      onChanged?.();
    } catch {
      toast.error("Could not update campaign.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <AdminDrawerTitle
        title={title}
        status={status}
        subtitle={
          <span>
            {brandName} · <span className="font-mono">CP-{programId}</span>
          </span>
        }
      />

      <AdminKv
        rows={[
          {
            label: "Category",
            value: String(program.category || listing.category || program.promotion_type || "—"),
          },
          {
            label: "Pricing",
            value: `${model} · ${money(price)} per result`,
          },
          { label: "Country", value: country },
          {
            label: "Budget",
            value: `${money(budget, 0)} · spent ${money(spent, 0)} (${pct}%)`,
          },
          {
            label: "Brand",
            value:
              employerUserId > 0 && onOpenBrand ? (
                <button
                  type="button"
                  className="text-[#8bb7ec] hover:underline"
                  onClick={() => onOpenBrand(employerUserId)}
                >
                  {brandName}
                </button>
              ) : (
                brandName
              ),
          },
          {
            label: "Trial",
            value: program.trial_without_ip ? (
              <AdminPill status="trial" />
            ) : (
              "Paid"
            ),
          },
          { label: "Partners assigned", value: partners || "—" },
          {
            label: "Approved / rejected",
            value: `${approved} / ${rejected}`,
          },
          {
            label: "Destination",
            value: String(program.destination_url || "—"),
            mono: true,
          },
          {
            label: "Schedule",
            value:
              program.starts_at || program.ends_at
                ? `${program.starts_at ? String(program.starts_at).slice(0, 10) : "—"} → ${
                    program.ends_at ? String(program.ends_at).slice(0, 10) : "—"
                  }`
                : "—",
            mono: true,
          },
        ]}
      />

      <AdminDrawerActions>
        {canActivate ? (
          <AdminButton
            variant="primary"
            disabled={busy}
            onClick={() => void setStatus("activate")}
          >
            Approve campaign
          </AdminButton>
        ) : null}
        {canPause ? (
          <AdminButton
            variant="secondary"
            disabled={busy}
            onClick={() => void setStatus("pause")}
          >
            Pause
          </AdminButton>
        ) : null}
        <Link
          href={adminPath("/admin/distribution")}
          className="inline-flex items-center rounded-lg border border-[#24303f] bg-[#101925] px-3.5 py-2 text-sm font-semibold text-[#8bb7ec] hover:border-[#5a3217]"
        >
          Open distribution
        </Link>
        <Link
          href={adminPath("/admin/campaigns")}
          className="inline-flex items-center rounded-lg border border-[#24303f] bg-[#101925] px-3.5 py-2 text-sm font-semibold text-[#98a6b8] hover:text-[#ecf0f5]"
        >
          Edit in list
        </Link>
      </AdminDrawerActions>
    </>
  );
}
