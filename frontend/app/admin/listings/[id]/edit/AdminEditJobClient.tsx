"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useResolvedParam } from "@/lib/hooks/useResolvedParam";
import { STATIC_EXPORT_PLACEHOLDER } from "@/lib/staticExport";
import {
  adminGetListing,
  adminUpdateListing,
  type AdminListingInput,
} from "@/lib/api/admin";
import { toast } from "@/components/ui/Toast";
import {
  AdminAlert,
  AdminButton,
  AdminField,
  AdminFormSection,
  AdminInput,
  AdminLinkButton,
  AdminPageHeader,
  AdminSelect,
  AdminTextarea,
} from "@/components/admin/admin-ui";
import { adminPath } from "@/lib/adminNav";
import { PageSkeleton } from "@/components/ui/Skeleton";

export default function AdminEditJobClient() {
  const router = useRouter();
  const pathId = useResolvedParam("id", /^\/admin\/listings\/([^/]+)\/edit/);
  const [queryId, setQueryId] = useState<string | null>(null);
  const id = Number(
    pathId && pathId !== STATIC_EXPORT_PLACEHOLDER ? pathId : queryId,
  );
  const [form, setForm] = useState<AdminListingInput | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setQueryId(
      new URLSearchParams(window.location.search).get("id")?.trim() ?? "",
    );
  }, []);

  useEffect(() => {
    if (queryId === null) return;
    if (!Number.isFinite(id) || id <= 0) {
      setError("Invalid job listing.");
      setLoading(false);
      return;
    }
    setLoading(true);
    adminGetListing(id)
      .then((listing) => {
        setForm({
          type: "job",
          title: listing.title ?? "",
          company_name: listing.company_name ?? "",
          destination_url: listing.destination_url ?? "",
          location_label: listing.location_label ?? "",
          country_code: listing.country_code ?? "",
          is_remote: Boolean(listing.is_remote),
          category: listing.category ?? "",
          description: listing.description ?? "",
          ppc_rate_usd: Number(listing.ppc_rate_usd ?? 0),
          ppr_rate_usd: Number(listing.ppr_rate_usd ?? 0),
          status: listing.status ?? "active",
          source: listing.source ?? "manual",
        });
        setError(null);
      })
      .catch(() => setError("Could not load this job listing."))
      .finally(() => setLoading(false));
  }, [id, queryId]);

  const patch = <K extends keyof AdminListingInput>(
    key: K,
    value: AdminListingInput[K],
  ) => setForm((p) => (p ? { ...p, [key]: value } : p));

  const submitJob = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form) return;
    const title = String(form.title ?? "").trim();
    const destination = String(form.destination_url ?? "").trim();
    if (!title || !destination) {
      toast.error("Title and destination URL (job link) are required.");
      return;
    }
    setSaving(true);
    try {
      await adminUpdateListing(id, {
        ...form,
        type: "job",
        title,
        destination_url: destination,
        company_name: String(form.company_name ?? "").trim() || undefined,
        location_label: String(form.location_label ?? "").trim() || undefined,
        country_code:
          String(form.country_code ?? "")
            .trim()
            .toUpperCase()
            .slice(0, 2) || undefined,
        category: String(form.category ?? "").trim() || undefined,
        description: String(form.description ?? "").trim() || undefined,
      });
      toast.success("Job listing updated.");
      router.push(adminPath("/admin/listings"));
    } catch {
      toast.error("Could not update the job listing.");
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <PageSkeleton />;

  if (error || !form) {
    return (
      <>
        <AdminPageHeader
          title="Edit job"
          actions={
            <AdminLinkButton
              href={adminPath("/admin/listings")}
              variant="secondary"
            >
              Back to listings
            </AdminLinkButton>
          }
        />
        <div className="mt-4">
          <AdminAlert tone="error">{error || "Job not found."}</AdminAlert>
        </div>
      </>
    );
  }

  return (
    <>
      <AdminPageHeader
        title="Edit job"
        description={`Update job #${id}. Destination URL is the apply / careers link.`}
        actions={
          <AdminLinkButton
            href={adminPath("/admin/listings")}
            variant="secondary"
          >
            Back to listings
          </AdminLinkButton>
        }
      />

      <form
        onSubmit={(e) => void submitJob(e)}
        className="mt-6 rounded-2xl border border-zinc-800 bg-[#15141e] p-4 sm:p-5"
      >
        <AdminFormSection
          title="Job details"
          description="Save changes to update this listing for creators and publishers."
        >
          <AdminField required label="Job title" wide>
            <AdminInput
              value={String(form.title ?? "")}
              onChange={(e) => patch("title", e.target.value)}
              required
            />
          </AdminField>
          <AdminField label="Company">
            <AdminInput
              value={String(form.company_name ?? "")}
              onChange={(e) => patch("company_name", e.target.value)}
            />
          </AdminField>
          <AdminField required label="Job link (destination URL)" wide>
            <AdminInput
              type="url"
              value={String(form.destination_url ?? "")}
              onChange={(e) => patch("destination_url", e.target.value)}
              required
            />
          </AdminField>
          <AdminField label="Location">
            <AdminInput
              value={String(form.location_label ?? "")}
              onChange={(e) => patch("location_label", e.target.value)}
            />
          </AdminField>
          <AdminField label="Country code">
            <AdminInput
              value={String(form.country_code ?? "")}
              onChange={(e) => patch("country_code", e.target.value)}
              maxLength={2}
            />
          </AdminField>
          <AdminField label="Category">
            <AdminInput
              value={String(form.category ?? "")}
              onChange={(e) => patch("category", e.target.value)}
            />
          </AdminField>
          <AdminField label="Work mode">
            <AdminSelect
              value={form.is_remote ? "remote" : "onsite"}
              onChange={(e) =>
                patch("is_remote", e.target.value === "remote")
              }
            >
              <option value="onsite">On-site / hybrid</option>
              <option value="remote">Remote</option>
            </AdminSelect>
          </AdminField>
          <AdminField
            label="Status"
            hint="Disabled jobs stay in the list but are not shown as live."
          >
            <AdminSelect
              value={String(form.status ?? "active")}
              onChange={(e) => patch("status", e.target.value)}
            >
              <option value="active">Active (enabled)</option>
              <option value="paused">Disabled</option>
              <option value="expired">Expired</option>
            </AdminSelect>
          </AdminField>
          <AdminField label="PPC rate (USD)">
            <AdminInput
              type="number"
              min={0}
              step="0.001"
              value={String(form.ppc_rate_usd ?? "")}
              onChange={(e) =>
                patch(
                  "ppc_rate_usd",
                  e.target.value ? Number(e.target.value) : 0,
                )
              }
            />
          </AdminField>
          <AdminField label="PPR rate (USD)">
            <AdminInput
              type="number"
              min={0}
              step="0.01"
              value={String(form.ppr_rate_usd ?? "")}
              onChange={(e) =>
                patch(
                  "ppr_rate_usd",
                  e.target.value ? Number(e.target.value) : 0,
                )
              }
            />
          </AdminField>
          <AdminField label="Description" wide>
            <AdminTextarea
              rows={4}
              value={String(form.description ?? "")}
              onChange={(e) => patch("description", e.target.value)}
            />
          </AdminField>
          <div className="flex flex-wrap gap-2 sm:col-span-2">
            <AdminButton type="submit" variant="primary" disabled={saving}>
              {saving ? "Saving…" : "Save changes"}
            </AdminButton>
            <AdminLinkButton
              href={adminPath("/admin/listings")}
              variant="secondary"
            >
              Cancel
            </AdminLinkButton>
          </div>
        </AdminFormSection>
      </form>
    </>
  );
}
