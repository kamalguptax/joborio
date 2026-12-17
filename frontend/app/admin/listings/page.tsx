"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  adminDeleteListing,
  adminIngestListings,
  adminListListings,
  adminUpdateListing,
} from "@/lib/api/admin";
import type { Listing } from "@/lib/api/types";
import { toast } from "@/components/ui/Toast";
import AdminExportButtons from "@/components/admin/AdminExportButtons";
import {
  AdminAlert,
  AdminButton,
  AdminLinkButton,
  AdminPageHeader,
} from "@/components/admin/admin-ui";
import { adminPath } from "@/lib/adminNav";
import { adminListingEditPath } from "@/lib/staticExport";
import { PageSkeleton } from "@/components/ui/Skeleton";

function statusTone(status: string): string {
  const s = status.toLowerCase();
  if (s === "active") return "bg-emerald-500/15 text-emerald-300 ring-emerald-500/30";
  if (s === "paused") return "bg-amber-500/15 text-amber-300 ring-amber-500/30";
  if (s === "expired" || s === "budget_exhausted") {
    return "bg-zinc-700/40 text-zinc-300 ring-zinc-600/40";
  }
  return "bg-[#6664a8]/15 text-[#aeabe8] ring-[#6664a8]/30";
}

function statusLabel(status: string): string {
  const s = status.toLowerCase();
  if (s === "paused") return "Disabled";
  return s.replace(/_/g, " ") || "active";
}

export default function AdminListingsPage() {
  const [listings, setListings] = useState<Listing[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [ingestBusy, setIngestBusy] = useState(false);
  const [busyId, setBusyId] = useState<number | null>(null);

  const load = () => {
    setError(null);
    adminListListings({ type: "job", per_page: 100 })
      .then(({ data }) => setListings(data))
      .catch(() => setError("Could not load job listings."))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, []);

  const ingest = async () => {
    setIngestBusy(true);
    try {
      await adminIngestListings();
      toast.success("Ingest completed.");
      load();
    } catch {
      toast.error("Ingest failed.");
    } finally {
      setIngestBusy(false);
    }
  };

  const setJobStatus = async (
    id: number,
    status: "active" | "paused" | "expired",
    okMessage: string,
  ) => {
    setBusyId(id);
    try {
      if (status === "expired") {
        await adminDeleteListing(id);
      } else {
        await adminUpdateListing(id, { status });
      }
      toast.success(okMessage);
      load();
    } catch {
      toast.error("Could not update the job listing.");
    } finally {
      setBusyId(null);
    }
  };

  if (loading && listings.length === 0 && !error) {
    return <PageSkeleton />;
  }

  return (
    <>
      <AdminPageHeader
        title="Job listings"
        description="Real job rows only. PPC / branding / course campaigns stay under Campaigns."
        actions={
          <>
            <AdminExportButtons
              filename="job-listings"
              columns={[
                { key: "id", label: "ID", value: (r) => r.id },
                { key: "title", label: "Title", value: (r) => r.title },
                {
                  key: "company",
                  label: "Company",
                  value: (r) => r.company_name ?? "",
                },
                {
                  key: "country",
                  label: "Country",
                  value: (r) => r.country_code ?? "",
                },
                {
                  key: "category",
                  label: "Category",
                  value: (r) => r.category ?? "",
                },
                {
                  key: "ppc",
                  label: "PPC USD",
                  value: (r) => Number(r.ppc_rate_usd ?? 0),
                },
                {
                  key: "ppr",
                  label: "PPR USD",
                  value: (r) => Number(r.ppr_rate_usd ?? 0),
                },
              ]}
              rows={listings}
            />
            <AdminButton
              type="button"
              variant="secondary"
              disabled={ingestBusy}
              onClick={() => void ingest()}
            >
              {ingestBusy ? "Ingesting…" : "Run ingest"}
            </AdminButton>
            <AdminLinkButton
              href={adminPath("/admin/listings/new")}
              variant="primary"
            >
              Add job
            </AdminLinkButton>
          </>
        }
      />

      {error ? (
        <div className="mt-4">
          <AdminAlert tone="error">{error}</AdminAlert>
        </div>
      ) : null}

      <p className="mt-6 text-sm text-[#8e8ca3]">
        {listings.length} job listing{listings.length === 1 ? "" : "s"}
      </p>

      {listings.length === 0 ? (
        <div className="mt-3 rounded-2xl border border-dashed border-zinc-700 px-4 py-10 text-center text-sm text-[#8e8ca3]">
          No job listings yet.{" "}
          <Link
            href={adminPath("/admin/listings/new")}
            className="font-semibold text-[#aeabe8] hover:underline"
          >
            Add job
          </Link>{" "}
          to create one.
        </div>
      ) : (
        <ul className="mt-3 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {listings.map((l) => {
            const status = String(l.status ?? "active");
            return (
              <li
                key={l.id}
                className="flex flex-col rounded-2xl border border-zinc-800 bg-[#15141e] p-4 shadow-[0_8px_24px_-16px_rgba(0,0,0,0.6)]"
              >
                <div className="flex items-start justify-between gap-2">
                  <p className="min-w-0 font-semibold leading-snug text-[#f4f3fa]">
                    {l.title}
                  </p>
                  <span
                    className={`shrink-0 rounded-full px-2 py-0.5 text-[10.5px] font-semibold capitalize ring-1 ${statusTone(status)}`}
                  >
                    {statusLabel(status)}
                  </span>
                </div>

                <p className="mt-2 text-xs text-[#8e8ca3]">
                  #{l.id}
                  {l.company_name ? ` · ${l.company_name}` : ""}
                  {l.country_code ? ` · ${l.country_code}` : ""}
                  {l.is_remote ? " · Remote" : ""}
                  {l.source ? ` · ${l.source}` : ""}
                </p>

                {l.location_label ? (
                  <p className="mt-1 text-[12px] text-[#9c9ab0]">
                    {l.location_label}
                  </p>
                ) : null}

                {l.destination_url ? (
                  <a
                    href={l.destination_url}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-3 line-clamp-2 break-all text-[12px] text-[#aeabe8] hover:underline"
                  >
                    {l.destination_url}
                  </a>
                ) : (
                  <p className="mt-3 text-[12px] text-[#8e8ca3]">No job link</p>
                )}

                <div className="mt-auto flex flex-wrap gap-2 border-t border-zinc-800 pt-3">
                  <Link
                    href={adminPath(adminListingEditPath(l.id))}
                    className="rounded-lg border border-[#34324a] bg-[#1c1b27] px-3 py-1.5 text-[12px] font-semibold text-[#f4f3fa] transition hover:border-[#4a4870]"
                  >
                    Edit
                  </Link>
                  {status === "active" ? (
                    <button
                      type="button"
                      disabled={busyId === l.id}
                      className="rounded-lg border border-amber-500/30 px-3 py-1.5 text-[12px] font-semibold text-amber-300 transition hover:bg-amber-500/10 disabled:opacity-50"
                      onClick={() =>
                        void setJobStatus(l.id, "paused", "Job disabled.")
                      }
                    >
                      {busyId === l.id ? "…" : "Disable"}
                    </button>
                  ) : null}
                  {status === "paused" || status === "expired" ? (
                    <button
                      type="button"
                      disabled={busyId === l.id}
                      className="rounded-lg border border-emerald-500/30 px-3 py-1.5 text-[12px] font-semibold text-emerald-300 transition hover:bg-emerald-500/10 disabled:opacity-50"
                      onClick={() =>
                        void setJobStatus(l.id, "active", "Job enabled.")
                      }
                    >
                      {busyId === l.id ? "…" : "Enable"}
                    </button>
                  ) : null}
                  {status !== "expired" ? (
                    <button
                      type="button"
                      disabled={busyId === l.id}
                      className="rounded-lg px-3 py-1.5 text-[12px] font-semibold text-red-300 transition hover:bg-red-500/10 hover:text-red-200 disabled:opacity-50"
                      onClick={() =>
                        void setJobStatus(
                          l.id,
                          "expired",
                          "Job marked as expired.",
                        )
                      }
                    >
                      Expire
                    </button>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
