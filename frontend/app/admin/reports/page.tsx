"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import {
  adminBrandReports,
  adminUpdateBrandReport,
  type AdminBrandReport,
} from "@/lib/api/admin";
import { AdminAlert, AdminButton, AdminInput, AdminPageHeader, AdminSelect, AdminTableWrap } from "@/components/admin/admin-ui";
import { adminPath } from "@/lib/adminNav";
import { toast } from "@/components/ui/Toast";
import { ApiClientError } from "@/lib/api/client";
import AdminExportButtons from "@/components/admin/AdminExportButtons";

function formatWhen(value?: string | null): string {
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

function statusClass(status: string) {
  const s = status.toLowerCase();
  if (s === "investigating") return "bg-amber-500/15 text-amber-200";
  if (s === "resolved") return "bg-emerald-500/15 text-emerald-300";
  if (s === "closed" || s === "dismissed") return "bg-white/10 text-slate-300";
  return "bg-violet-500/15 text-violet-200";
}

export default function AdminReportsPage() {
  const [rows, setRows] = useState<AdminBrandReport[]>([]);
  const [page, setPage] = useState(1);
  const [lastPage, setLastPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [stats, setStats] = useState({ open: 0, investigating: 0, total: 0 });
  const [status, setStatus] = useState("");
  const [subjectType, setSubjectType] = useState("");
  const [pricingModel, setPricingModel] = useState("");
  const [search, setSearch] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<AdminBrandReport | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [outcome, setOutcome] = useState("");
  const [adminNote, setAdminNote] = useState("");

  const load = useCallback(() => {
    setError(null);
    adminBrandReports({
      page,
      status: status || undefined,
      subject_type: subjectType || undefined,
      pricing_model: pricingModel || undefined,
      search: search.trim() || undefined,
    })
      .then(({ data, meta }) => {
        setRows(data);
        setLastPage(Number(meta.last_page ?? 1));
        setTotal(Number(meta.total ?? data.length));
        const s = (meta as { stats?: { open?: number; investigating?: number; total?: number } }).stats;
        setStats({
          open: Number(s?.open ?? 0),
          investigating: Number(s?.investigating ?? 0),
          total: Number(s?.total ?? meta.total ?? 0),
        });
      })
      .catch(() => setError("Could not load brand reports."));
  }, [page, status, subjectType, pricingModel, search]);

  useEffect(() => {
    load();
  }, [load]);

  const openDetail = (row: AdminBrandReport) => {
    setSelected(row);
    setOutcome(row.outcome || "");
    setAdminNote(row.admin_note || "");
  };

  const setReportStatus = async (id: number, next: string) => {
    setBusyId(id);
    try {
      const res = await adminUpdateBrandReport(id, {
        status: next,
        outcome: outcome || null,
        admin_note: adminNote || null,
      });
      toast.success(`Report marked ${next}.`);
      setSelected(res.report);
      load();
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : "Update failed.");
    } finally {
      setBusyId(null);
    }
  };

  return (
    <>
      <AdminPageHeader
        title="Brand reports"
        description="Jobs and PPC/PPE campaigns reported by brands for review."
        actions={
          <AdminExportButtons
            filename="brand-reports"
            columns={[
              { key: "id", label: "ID", value: (r) => r.id },
              { key: "code", label: "Code", value: (r) => r.code },
              {
                key: "subject",
                label: "Subject type",
                value: (r) => r.subject_type,
              },
              {
                key: "pricing",
                label: "Pricing",
                value: (r) => r.pricing_model ?? "",
              },
              { key: "status", label: "Status", value: (r) => r.status },
              {
                key: "category",
                label: "Category",
                value: (r) => r.category,
              },
              {
                key: "brand",
                label: "Brand",
                value: (r) =>
                  r.brand?.company_name || r.brand?.name || "",
              },
              {
                key: "label",
                label: "Subject",
                value: (r) => r.subject_label ?? "",
              },
              {
                key: "created",
                label: "Created",
                value: (r) => r.created_at ?? "",
              },
            ]}
            rows={rows}
          />
        }
      />

      <div className="mt-4 grid gap-3 sm:grid-cols-3">
        {[
          { label: "Open", value: stats.open },
          { label: "Investigating", value: stats.investigating },
          { label: "Total", value: stats.total },
        ].map((s) => (
          <div
            key={s.label}
            className="rounded-xl border border-white/10 bg-zinc-950/50 px-4 py-3"
          >
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              {s.label}
            </p>
            <p className="mt-1 text-xl font-bold tabular-nums text-zinc-50">
              {s.value}
            </p>
          </div>
        ))}
      </div>

      <div className="mt-4 flex flex-wrap items-end gap-2">
        <AdminSelect
          value={status}
          onChange={(e) => {
            setPage(1);
            setStatus(e.target.value);
          }}
        >
          <option value="">All statuses</option>
          <option value="open">Open</option>
          <option value="investigating">Investigating</option>
          <option value="resolved">Resolved</option>
          <option value="closed">Closed</option>
          <option value="dismissed">Dismissed</option>
        </AdminSelect>
        <AdminSelect
          value={subjectType}
          onChange={(e) => {
            setPage(1);
            setSubjectType(e.target.value);
          }}
        >
          <option value="">All subjects</option>
          <option value="job">Jobs</option>
          <option value="campaign">Campaigns</option>
        </AdminSelect>
        <AdminSelect
          value={pricingModel}
          onChange={(e) => {
            setPage(1);
            setPricingModel(e.target.value);
          }}
        >
          <option value="">All models</option>
          <option value="ppc">PPC</option>
          <option value="ppe">PPE</option>
        </AdminSelect>
        <AdminInput
          value={search}
          placeholder="Search brand, code, job…"
          onChange={(e) => {
            setPage(1);
            setSearch(e.target.value);
          }}
        />
        <AdminButton variant="primary" onClick={() => load()}>
          Refresh
        </AdminButton>
      </div>

      <p className="mt-3 text-xs text-zinc-500">
        Showing {rows.length} of {total} report{total === 1 ? "" : "s"}
      </p>

      {error ? (
        <div className="mt-4">
          <AdminAlert tone="error">{error}</AdminAlert>
        </div>
      ) : null}

      <div className="mt-4 grid gap-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <AdminTableWrap>
          <thead className="border-b border-zinc-800 bg-zinc-900/80 text-xs uppercase text-zinc-500">
            <tr>
              <th className="px-4 py-2.5">Report</th>
              <th className="px-4 py-2.5">Brand</th>
              <th className="px-4 py-2.5">Subject</th>
              <th className="px-4 py-2.5">Status</th>
              <th className="px-4 py-2.5">When</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-4 py-6 text-slate-500">
                  No brand reports yet.
                </td>
              </tr>
            ) : (
              rows.map((row) => (
                <tr
                  key={row.id}
                  className={`cursor-pointer border-t border-zinc-800 hover:bg-[#0b131d] ${
                    selected?.id === row.id ? "bg-[#0b131d]" : ""
                  }`}
                  onClick={() => openDetail(row)}
                >
                  <td className="px-4 py-3">
                    <div className="font-mono text-xs text-amber-200">{row.code}</div>
                    <div className="text-sm text-zinc-200">{row.category}</div>
                  </td>
                  <td className="px-4 py-3 text-sm">
                    <div className="font-semibold text-zinc-100">
                      {row.brand?.company_name || row.brand?.name || "Brand"}
                    </div>
                    <div className="text-xs text-slate-500">{row.brand?.email || "—"}</div>
                  </td>
                  <td className="px-4 py-3 text-sm">
                    <span className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] font-bold uppercase text-slate-300">
                      {row.subject_type}
                      {row.pricing_model ? ` · ${row.pricing_model}` : ""}
                    </span>
                    <div className="mt-1 font-medium text-zinc-200">
                      {row.subject_label}
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${statusClass(row.status)}`}
                    >
                      {row.status}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-400">
                    {formatWhen(row.created_at)}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </AdminTableWrap>

        <section className="rounded-xl border border-white/10 bg-zinc-950/50 p-4">
          {!selected ? (
            <p className="text-sm text-slate-500">
              Select a report to review and update status.
            </p>
          ) : (
            <div className="space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h2 className="font-mono text-sm text-amber-200">{selected.code}</h2>
                  <p className="mt-1 text-lg font-bold text-zinc-50">
                    {selected.subject_label}
                  </p>
                </div>
                <span
                  className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${statusClass(selected.status)}`}
                >
                  {selected.status}
                </span>
              </div>

              <dl className="grid gap-2 text-sm">
                {[
                  ["Brand", selected.brand?.company_name || selected.brand?.name || "—"],
                  ["Type", `${selected.subject_type}${selected.pricing_model ? ` · ${String(selected.pricing_model).toUpperCase()}` : ""}`],
                  ["Category", selected.category],
                  ["Platform", selected.platform || "—"],
                  ["Urgency", selected.urgency || "Normal"],
                  ["Post URL", selected.post_url || "—"],
                  ["Description", selected.description || "—"],
                ].map(([k, v]) => (
                  <div key={k} className="rounded-lg border border-white/10 px-3 py-2">
                    <dt className="text-[10px] font-bold uppercase text-slate-500">{k}</dt>
                    <dd className="break-all text-zinc-200">{v}</dd>
                  </div>
                ))}
              </dl>

              <label className="block text-xs font-semibold uppercase text-slate-500">
                Outcome
                <input
                  value={outcome}
                  onChange={(e) => setOutcome(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-white/15 bg-[#0b131d] px-3 py-2 text-sm font-normal normal-case text-zinc-100"
                  placeholder="e.g. Partner warned / content removed"
                />
              </label>
              <label className="block text-xs font-semibold uppercase text-slate-500">
                Admin note
                <textarea
                  value={adminNote}
                  onChange={(e) => setAdminNote(e.target.value)}
                  rows={3}
                  className="mt-1 w-full rounded-lg border border-white/15 bg-[#0b131d] px-3 py-2 text-sm font-normal normal-case text-zinc-100"
                />
              </label>

              <div className="flex flex-wrap gap-2">
                {(["investigating", "resolved", "closed", "dismissed"] as const).map((s) => (
                  <AdminButton
                    key={s}
                    variant={s === "resolved" ? "primary" : "secondary"}
                    disabled={busyId === selected.id}
                    onClick={() => setReportStatus(selected.id, s)}
                  >
                    Mark {s}
                  </AdminButton>
                ))}
              </div>

              <div className="flex flex-wrap gap-3 text-xs">
                {selected.brand?.user_id ? (
                  <Link
                    href={adminPath(`/admin/brands`)}
                    className="text-[#8bb7ec] hover:underline"
                  >
                    Brands
                  </Link>
                ) : null}
                {selected.program?.id ? (
                  <Link
                    href={adminPath(`/admin/campaigns`)}
                    className="text-[#8bb7ec] hover:underline"
                  >
                    Campaigns
                  </Link>
                ) : null}
              </div>

              {(selected.timeline ?? []).length > 0 ? (
                <div>
                  <h3 className="text-xs font-bold uppercase text-slate-500">Timeline</h3>
                  <ul className="mt-2 space-y-1.5 text-sm">
                    {(selected.timeline ?? []).map((t, i) => (
                      <li key={`${t.at}-${i}`} className="rounded-lg bg-white/5 px-3 py-2">
                        {t.text}
                        <span className="mt-0.5 block text-[11px] text-slate-500">
                          {formatWhen(t.at)}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </div>
          )}
        </section>
      </div>

      {lastPage > 1 ? (
        <div className="mt-4 flex gap-2 text-sm">
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => setPage((p) => p - 1)}
            className="rounded border border-white/20 px-3 py-1 disabled:opacity-40"
          >
            Prev
          </button>
          <span className="text-slate-400">
            Page {page} / {lastPage}
          </span>
          <button
            type="button"
            disabled={page >= lastPage}
            onClick={() => setPage((p) => p + 1)}
            className="rounded border border-white/20 px-3 py-1 disabled:opacity-40"
          >
            Next
          </button>
        </div>
      ) : null}
    </>
  );
}
