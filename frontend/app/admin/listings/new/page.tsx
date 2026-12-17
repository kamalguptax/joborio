"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  adminCreateListing,
  type AdminListingInput,
} from "@/lib/api/admin";
import { toast } from "@/components/ui/Toast";
import {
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

const EMPTY_FORM: AdminListingInput = {
  type: "job",
  title: "",
  company_name: "",
  destination_url: "",
  location_label: "",
  country_code: "",
  is_remote: false,
  category: "",
  description: "",
  ppc_rate_usd: 0.03,
  ppr_rate_usd: 0.3,
  status: "active",
  source: "manual",
};

export default function AdminAddJobPage() {
  const router = useRouter();
  const [form, setForm] = useState<AdminListingInput>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);

  const patch = <K extends keyof AdminListingInput>(
    key: K,
    value: AdminListingInput[K],
  ) => setForm((p) => ({ ...p, [key]: value }));

  const submitJob = async (e: React.FormEvent) => {
    e.preventDefault();
    const title = String(form.title ?? "").trim();
    const destination = String(form.destination_url ?? "").trim();
    if (!title || !destination) {
      toast.error("Title and destination URL (job link) are required.");
      return;
    }
    setSaving(true);
    try {
      await adminCreateListing({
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
        source: "manual",
        status: "active",
      });
      toast.success("Job listing added.");
      router.push(adminPath("/admin/listings"));
    } catch {
      toast.error("Could not add the job listing.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <AdminPageHeader
        title="Add job"
        description="Create a custom job listing with a destination link. It will appear on Job listings."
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
          description="Title and destination URL are required. The destination URL is the apply / careers link creators share."
        >
          <AdminField required label="Job title" wide>
            <AdminInput
              value={String(form.title ?? "")}
              onChange={(e) => patch("title", e.target.value)}
              placeholder="e.g. Senior Frontend Engineer"
              required
            />
          </AdminField>
          <AdminField label="Company">
            <AdminInput
              value={String(form.company_name ?? "")}
              onChange={(e) => patch("company_name", e.target.value)}
              placeholder="Employer / brand name"
            />
          </AdminField>
          <AdminField required label="Job link (destination URL)" wide>
            <AdminInput
              type="url"
              value={String(form.destination_url ?? "")}
              onChange={(e) => patch("destination_url", e.target.value)}
              placeholder="https://careers.example.com/job/123"
              required
            />
          </AdminField>
          <AdminField label="Location">
            <AdminInput
              value={String(form.location_label ?? "")}
              onChange={(e) => patch("location_label", e.target.value)}
              placeholder="City, region"
            />
          </AdminField>
          <AdminField label="Country code">
            <AdminInput
              value={String(form.country_code ?? "")}
              onChange={(e) => patch("country_code", e.target.value)}
              placeholder="IN, US…"
              maxLength={2}
            />
          </AdminField>
          <AdminField label="Category">
            <AdminInput
              value={String(form.category ?? "")}
              onChange={(e) => patch("category", e.target.value)}
              placeholder="technology, sales…"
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
              placeholder="Short job summary for creators and publishers"
            />
          </AdminField>
          <div className="flex flex-wrap gap-2 sm:col-span-2">
            <AdminButton type="submit" variant="primary" disabled={saving}>
              {saving ? "Saving…" : "Save job"}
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
