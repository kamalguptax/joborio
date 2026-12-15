"use client";

import { useEffect, useRef, useState } from "react";
import {
  adminCreateBrand,
  adminListUsers,
  adminUpdateUser,
  adminUploadBrandLogo,
  type AdminUserRow,
} from "@/lib/api/admin";
import {
  AdminAlert,
  AdminButton,
  AdminInput,
  AdminLinkButton,
  AdminPageHeader,
  AdminSelect,
  AdminTableWrap,
} from "@/components/admin/admin-ui";
import AdminDetailDrawer, {
  AdminPill,
} from "@/components/admin/AdminDetailDrawer";
import AdminDetailModal from "@/components/admin/AdminDetailModal";
import AdminBrandDetail from "@/components/admin/details/AdminBrandDetail";
import AdminCampaignDetail from "@/components/admin/details/AdminCampaignDetail";
import { BrandLogo } from "@/components/campaigns/CampaignMedia";
import { toast } from "@/components/ui/Toast";
import { formatMoney } from "@/lib/money";
import { adminPath } from "@/lib/adminNav";
import { isValidGstin, isValidPan } from "@/lib/validation";
import AdminExportButtons from "@/components/admin/AdminExportButtons";

type Detail =
  | { kind: "brand"; employerId: number; edit?: boolean }
  | { kind: "campaign"; id: number }
  | null;

const ENTITY_REGIONS = [
  { value: "IN", label: "India (Domestic)" },
  { value: "US", label: "United States" },
  { value: "UK", label: "United Kingdom" },
  { value: "AE", label: "United Arab Emirates" },
  { value: "OTHER", label: "Other International" },
] as const;

const emptyForm = {
  company_name: "",
  trading_name: "",
  email: "",
  password: "",
  website: "",
  primary_contact: "",
  phone: "",
  entity_region: "IN",
  gst_number: "",
  pan_number: "",
  tax_id: "",
  billing_address: "",
  initial_wallet_usd: "",
};

const LOGO_MAX_BYTES = 2 * 1024 * 1024;
const LOGO_TYPES = ["image/jpeg", "image/png", "image/webp"];

const COUNTRY_LABELS: Record<string, string> = {
  IN: "India",
  US: "United States",
  GB: "United Kingdom",
  UK: "United Kingdom",
  AE: "UAE",
  AU: "Australia",
  CA: "Canada",
  SG: "Singapore",
  DE: "Germany",
  FR: "France",
  OTHER: "Other",
  XX: "Other",
};

function countryLabel(code: string): string {
  const key = code.trim().toUpperCase();
  if (!key) return "";
  return COUNTRY_LABELS[key] ?? key;
}

function brandTrafficCountries(u: AdminUserRow): string {
  const prefs = u.employer?.job_preferences?.countries ?? [];
  const fromPrefs = prefs
    .map((c) => countryLabel(String(c)))
    .filter(Boolean);
  if (fromPrefs.length > 0) return fromPrefs.join(", ");

  const fallback =
    u.employer?.country_code ||
    u.employer?.entity_region ||
    "";
  return countryLabel(fallback) || "—";
}

function brandJoinedAt(u: AdminUserRow): string {
  const raw = u.employer?.created_at || u.created_at || "";
  return raw.slice(0, 10) || "—";
}

export default function AdminBrandsPage() {
  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [lastPage, setLastPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [detail, setDetail] = useState<Detail>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [creating, setCreating] = useState(false);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [logoPreview, setLogoPreview] = useState<string | null>(null);
  const logoInputRef = useRef<HTMLInputElement>(null);

  const clearLogo = () => {
    setLogoFile(null);
    if (logoInputRef.current) logoInputRef.current.value = "";
  };

  const onLogoPicked = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] ?? null;
    if (!file) {
      clearLogo();
      return;
    }
    if (!LOGO_TYPES.includes(file.type)) {
      toast.error("Choose a JPG, PNG or WebP image.");
      clearLogo();
      return;
    }
    if (file.size > LOGO_MAX_BYTES) {
      toast.error("Logo must be 2 MB or smaller.");
      clearLogo();
      return;
    }
    setLogoFile(file);
  };

  // Local preview of the chosen logo (revoked when it changes / on unmount).
  useEffect(() => {
    if (!logoFile) {
      setLogoPreview(null);
      return;
    }
    const url = URL.createObjectURL(logoFile);
    setLogoPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [logoFile]);

  const load = () => {
    setError(null);
    adminListUsers({
      role: "employer",
      search: query || undefined,
      page,
      per_page: 25,
    })
      .then(({ data, meta }) => {
        setUsers(data);
        setLastPage(Number(meta.last_page ?? 1));
        setTotal(Number(meta.total ?? data.length));
      })
      .catch(() => setError("Failed to load brands"));
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, query]);

  const openBrand = (u: AdminUserRow, edit = false) => {
    const employerId = u.employer?.id;
    if (!employerId) {
      toast.error("This brand has no employer profile.");
      return;
    }
    setDetail({ kind: "brand", employerId, edit });
  };

  const setAccountEnabled = async (u: AdminUserRow, enabled: boolean) => {
    setBusyId(u.id);
    try {
      await adminUpdateUser(u.id, { is_active: enabled });
      toast.success(enabled ? "Account enabled." : "Account disabled.");
      load();
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Could not update account status.",
      );
    } finally {
      setBusyId(null);
    }
  };

  const india = form.entity_region === "IN";

  const submitCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.company_name.trim() || !form.email.trim()) {
      toast.error("Company name and email are required.");
      return;
    }
    if (!form.trading_name.trim()) {
      toast.error("Brand / trading name is required.");
      return;
    }
    if (india) {
      if (!isValidGstin(form.gst_number)) {
        toast.error("Enter a valid 15-character GSTIN.");
        return;
      }
      if (!isValidPan(form.pan_number)) {
        toast.error("Enter a valid 10-character company PAN.");
        return;
      }
    } else {
      if (form.tax_id.trim().length < 4) {
        toast.error("Tax ID / EIN / VAT is required.");
        return;
      }
      if (form.billing_address.trim().length < 10) {
        toast.error("Enter the full billing address, including the country.");
        return;
      }
    }
    setCreating(true);
    try {
      const wallet = Number(form.initial_wallet_usd);
      const res = await adminCreateBrand({
        company_name: form.company_name.trim(),
        trading_name: form.trading_name.trim(),
        email: form.email.trim(),
        password: form.password.trim() || undefined,
        website: form.website.trim() || undefined,
        primary_contact: form.primary_contact.trim() || undefined,
        phone: form.phone.trim() || undefined,
        entity_region: form.entity_region || "IN",
        gst_number: india ? form.gst_number.trim().toUpperCase() : undefined,
        pan_number: india ? form.pan_number.trim().toUpperCase() : undefined,
        tax_id: india ? undefined : form.tax_id.trim(),
        billing_address: form.billing_address.trim() || undefined,
        initial_wallet_usd:
          Number.isFinite(wallet) && wallet > 0 ? wallet : undefined,
      });
      toast.success(
        res.temporary_password
          ? `Brand created. Temp password: ${res.temporary_password}`
          : "Brand created.",
      );
      if (logoFile && res.employer?.id) {
        try {
          await adminUploadBrandLogo(res.employer.id, logoFile);
        } catch (err) {
          toast.error(
            err instanceof Error
              ? `Brand created, but logo upload failed: ${err.message}`
              : "Brand created, but logo upload failed. Add it again from the brand.",
          );
        }
      }
      clearLogo();
      setForm(emptyForm);
      setShowCreate(false);
      load();
      if (res.employer?.id) {
        setDetail({ kind: "brand", employerId: res.employer.id });
      }
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Could not create brand.";
      toast.error(msg);
    } finally {
      setCreating(false);
    }
  };

  return (
    <>
      <AdminPageHeader
        title="Brands"
        description="Onboard brands, fund wallets, and open each brand dashboard with campaigns and conversions."
        actions={
          <>
            <AdminExportButtons
              filename="brands"
              columns={[
                { key: "id", label: "User ID", value: (r) => r.id },
                { key: "name", label: "Name", value: (r) => r.name },
                { key: "email", label: "Email", value: (r) => r.email },
                {
                  key: "company",
                  label: "Company",
                  value: (r) => r.employer?.company_name ?? "",
                },
                {
                  key: "balance",
                  label: "Prepaid USD",
                  value: (r) =>
                    Number(r.employer?.prepaid_balance_usd ?? 0),
                },
                {
                  key: "active",
                  label: "Active",
                  value: (r) => r.is_active,
                },
                {
                  key: "created",
                  label: "Joined",
                  value: (r) => r.created_at ?? "",
                },
              ]}
              rows={users}
            />
            <AdminLinkButton
              href={adminPath("/admin/campaigns/?launch=1")}
              variant="secondary"
            >
              Launch campaign
            </AdminLinkButton>
            <AdminButton
              variant="primary"
              onClick={() => setShowCreate((v) => !v)}
            >
              {showCreate ? "Close form" : "Create brand"}
            </AdminButton>
          </>
        }
      />

      {showCreate ? (
        <form
          onSubmit={submitCreate}
          className="mt-4 space-y-5 rounded-xl border border-[#2a2839] bg-[#15141e] p-4"
        >
          <section>
            <h2 className="text-sm font-semibold text-[#f4f3fa]">
              1. Company & entity
            </h2>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <label className="block text-xs text-[#b4b2c6]">
                Company full legal name *
                <AdminInput
                  required
                  className="mt-1"
                  placeholder="e.g. Vigyapanam Media Private Limited"
                  value={form.company_name}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, company_name: e.target.value }))
                  }
                />
              </label>
              <label className="block text-xs text-[#b4b2c6]">
                Brand / trading name *
                <AdminInput
                  required
                  className="mt-1"
                  placeholder="e.g. Vigyapanam"
                  value={form.trading_name}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, trading_name: e.target.value }))
                  }
                />
              </label>
              <label className="block text-xs text-[#b4b2c6]">
                Entity / country of incorporation *
                <AdminSelect
                  className="mt-1"
                  value={form.entity_region}
                  onChange={(e) =>
                    setForm((f) => ({
                      ...f,
                      entity_region: e.target.value,
                      gst_number: "",
                      pan_number: "",
                      tax_id: "",
                    }))
                  }
                >
                  {ENTITY_REGIONS.map((r) => (
                    <option key={r.value} value={r.value}>
                      {r.label}
                    </option>
                  ))}
                </AdminSelect>
              </label>
              <label className="block text-xs text-[#b4b2c6]">
                Website
                <AdminInput
                  className="mt-1"
                  placeholder="https://company.com"
                  value={form.website}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, website: e.target.value }))
                  }
                />
              </label>
              <div className="block text-xs text-[#b4b2c6] sm:col-span-2">
                Brand logo
                <div className="mt-1 flex flex-wrap items-center gap-3">
                  {logoPreview ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={logoPreview}
                      alt="Logo preview"
                      className="h-14 w-14 shrink-0 rounded-xl border border-zinc-500/25 bg-white object-contain p-1"
                    />
                  ) : (
                    <BrandLogo
                      src={null}
                      name={form.trading_name || form.company_name || "Brand"}
                      size={56}
                    />
                  )}
                  <div className="flex flex-col gap-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        ref={logoInputRef}
                        id="brand-logo-input"
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        onChange={onLogoPicked}
                        className="hidden"
                      />
                      <AdminButton
                        type="button"
                        variant="secondary"
                        onClick={() => logoInputRef.current?.click()}
                      >
                        {logoFile ? "Change logo" : "Upload logo"}
                      </AdminButton>
                      {logoFile ? (
                        <AdminButton
                          type="button"
                          variant="secondary"
                          onClick={clearLogo}
                        >
                          Remove
                        </AdminButton>
                      ) : null}
                    </div>
                    <span className="text-[11px] text-[#8e8ca3]">
                      {logoFile
                        ? logoFile.name
                        : "Optional. JPG, PNG or WebP, up to 2 MB."}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </section>

          <section>
            <h2 className="text-sm font-semibold text-[#f4f3fa]">
              2. Tax & compliance
            </h2>
            <p className="mt-1 text-xs text-[#8e8ca3]">
              Fields follow the selected country, same as public brand signup.
            </p>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              {india ? (
                <>
                  <label className="block text-xs text-[#b4b2c6]">
                    GSTIN *
                    <AdminInput
                      required
                      className="mt-1"
                      placeholder="15-digit GSTIN"
                      maxLength={15}
                      value={form.gst_number}
                      onChange={(e) =>
                        setForm((f) => ({
                          ...f,
                          gst_number: e.target.value.toUpperCase(),
                        }))
                      }
                    />
                  </label>
                  <label className="block text-xs text-[#b4b2c6]">
                    PAN *
                    <AdminInput
                      required
                      className="mt-1"
                      placeholder="Company PAN"
                      maxLength={10}
                      value={form.pan_number}
                      onChange={(e) =>
                        setForm((f) => ({
                          ...f,
                          pan_number: e.target.value.toUpperCase(),
                        }))
                      }
                    />
                  </label>
                  <label className="block text-xs text-[#b4b2c6] sm:col-span-2">
                    Billing address
                    <textarea
                      value={form.billing_address}
                      onChange={(e) =>
                        setForm((f) => ({
                          ...f,
                          billing_address: e.target.value,
                        }))
                      }
                      rows={3}
                      placeholder="Street, city, state, PIN (optional for India)"
                      className="mt-1 w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100"
                    />
                  </label>
                </>
              ) : (
                <>
                  <label className="block text-xs text-[#b4b2c6] sm:col-span-2">
                    Tax ID / EIN / VAT *
                    <AdminInput
                      required
                      className="mt-1"
                      placeholder="Local tax identification number"
                      value={form.tax_id}
                      onChange={(e) =>
                        setForm((f) => ({ ...f, tax_id: e.target.value }))
                      }
                    />
                  </label>
                  <label className="block text-xs text-[#b4b2c6] sm:col-span-2">
                    Billing address & country *
                    <textarea
                      required
                      value={form.billing_address}
                      onChange={(e) =>
                        setForm((f) => ({
                          ...f,
                          billing_address: e.target.value,
                        }))
                      }
                      rows={3}
                      placeholder="Street, city, state/province, postal code, country"
                      className="mt-1 w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100"
                    />
                  </label>
                </>
              )}
            </div>
          </section>

          <section>
            <h2 className="text-sm font-semibold text-[#f4f3fa]">
              3. Contact & login
            </h2>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <label className="block text-xs text-[#b4b2c6]">
                Login email *
                <AdminInput
                  required
                  className="mt-1"
                  type="email"
                  placeholder="finance@company.com"
                  value={form.email}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, email: e.target.value }))
                  }
                />
              </label>
              <label className="block text-xs text-[#b4b2c6]">
                Password
                <AdminInput
                  className="mt-1"
                  type="password"
                  placeholder="Auto-generated if blank"
                  value={form.password}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, password: e.target.value }))
                  }
                />
              </label>
              <label className="block text-xs text-[#b4b2c6]">
                Primary contact
                <AdminInput
                  className="mt-1"
                  placeholder="Full name"
                  value={form.primary_contact}
                  onChange={(e) =>
                    setForm((f) => ({
                      ...f,
                      primary_contact: e.target.value,
                    }))
                  }
                />
              </label>
              <label className="block text-xs text-[#b4b2c6]">
                Phone
                <AdminInput
                  className="mt-1"
                  placeholder="+91…"
                  value={form.phone}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, phone: e.target.value }))
                  }
                />
              </label>
              <label className="block text-xs text-[#b4b2c6]">
                Initial wallet USD
                <AdminInput
                  className="mt-1"
                  type="number"
                  min="0"
                  step="0.01"
                  placeholder="0.00"
                  value={form.initial_wallet_usd}
                  onChange={(e) =>
                    setForm((f) => ({
                      ...f,
                      initial_wallet_usd: e.target.value,
                    }))
                  }
                />
              </label>
            </div>
          </section>

          <div className="flex flex-wrap items-center gap-2">
            <AdminButton type="submit" disabled={creating}>
              {creating ? "Creating…" : "Create profile"}
            </AdminButton>
            {form.initial_wallet_usd ? (
              <span className="text-sm text-[#b4b2c6]">
                Wallet seed:{" "}
                {formatMoney(Number(form.initial_wallet_usd) || 0)}
              </span>
            ) : null}
          </div>
        </form>
      ) : null}

      <form
        className="mt-4 flex flex-wrap gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          setPage(1);
          setQuery(search.trim());
        }}
      >
        <div className="min-w-[220px]">
          <AdminInput
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search brand, email…"
          />
        </div>
        <AdminButton type="submit" variant="secondary">
          Search
        </AdminButton>
      </form>

      {error ? (
        <div className="mt-4">
          <AdminAlert tone="error">{error}</AdminAlert>
        </div>
      ) : null}

      <p className="mt-4 text-sm text-[#8e8ca3]">{total} brands</p>

      <div className="mt-3">
        <AdminTableWrap>
          <thead className="border-b border-[#2a2839] text-[10.5px] uppercase tracking-[0.06em] text-[#b4b2c6]">
            <tr>
              <th className="px-3 py-2 text-left font-medium">Brand ID</th>
              <th className="px-3 py-2 text-left font-medium">Company</th>
              <th className="px-3 py-2 text-left font-medium">Contact</th>
              <th className="px-3 py-2 text-left font-medium">Traffic country</th>
              <th className="px-3 py-2 text-left font-medium">Wallet</th>
              <th className="px-3 py-2 text-left font-medium">Status</th>
              <th className="px-3 py-2 text-left font-medium">Joined</th>
              <th className="px-3 py-2 text-left font-medium">Campaign</th>
              <th className="px-3 py-2 text-left font-medium">Account</th>
            </tr>
          </thead>
          <tbody>
            {users.map((u) => (
              <tr
                key={u.id}
                className="cursor-pointer border-t border-[#2a2839] hover:bg-[#1c1b27]"
                onClick={() => openBrand(u)}
              >
                <td className="px-3 py-2.5 font-mono text-[12px] text-[#b4b2c6]">
                  <div className="flex items-center gap-2.5">
                    <BrandLogo
                      src={u.employer?.logo_url}
                      name={u.employer?.company_name || u.name}
                      size={34}
                    />
                    <span>
                      {u.employer?.id
                        ? `EMP-${u.employer.id}`
                        : u.public_code || `BR-${u.id}`}
                    </span>
                  </div>
                </td>
                <td className="px-3 py-2.5 font-semibold text-[#f4f3fa]">
                  {u.employer?.company_name || u.name}
                </td>
                <td className="px-3 py-2.5 text-[13px] text-[#b4b2c6]">
                  {u.email}
                </td>
                <td className="px-3 py-2.5 text-[13px] text-[#f4f3fa]">
                  {brandTrafficCountries(u)}
                </td>
                <td className="px-3 py-2.5 font-mono text-[13px] font-semibold text-[#aeabe8]">
                  {formatMoney(Number(u.employer?.prepaid_balance_usd ?? 0))}
                </td>
                <td className="px-3 py-2.5">
                  <AdminPill
                    status={u.is_active ? "enabled" : "disabled"}
                  />
                </td>
                <td className="px-3 py-2.5 font-mono text-[12px] text-[#8e8ca3]">
                  {brandJoinedAt(u)}
                </td>
                <td
                  className="px-3 py-2.5"
                  onClick={(e) => e.stopPropagation()}
                >
                  {u.employer?.id ? (
                    <AdminLinkButton
                      href={adminPath(
                        `/admin/campaigns/?launch=1&employer_id=${u.employer.id}`,
                      )}
                      variant="secondary"
                    >
                      Launch
                    </AdminLinkButton>
                  ) : (
                    <span className="text-[12px] text-[#8e8ca3]">—</span>
                  )}
                </td>
                <td
                  className="px-3 py-2.5"
                  onClick={(e) => e.stopPropagation()}
                >
                  <div className="flex items-center gap-2">
                    <AdminButton
                      variant="secondary"
                      onClick={() => openBrand(u, true)}
                    >
                      Edit
                    </AdminButton>
                    {u.is_active ? (
                      <AdminButton
                        variant="secondary"
                        disabled={busyId === u.id}
                        onClick={() => setAccountEnabled(u, false)}
                      >
                        Disable
                      </AdminButton>
                    ) : (
                      <AdminButton
                        variant="primary"
                        disabled={busyId === u.id}
                        onClick={() => setAccountEnabled(u, true)}
                      >
                        Enable
                      </AdminButton>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </AdminTableWrap>
      </div>

      {lastPage > 1 ? (
        <div className="mt-4 flex items-center gap-2">
          <AdminButton
            variant="secondary"
            disabled={page <= 1}
            onClick={() => setPage((p) => p - 1)}
          >
            Prev
          </AdminButton>
          <span className="text-sm text-[#8e8ca3]">
            Page {page} / {lastPage}
          </span>
          <AdminButton
            variant="secondary"
            disabled={page >= lastPage}
            onClick={() => setPage((p) => p + 1)}
          >
            Next
          </AdminButton>
        </div>
      ) : null}

      <AdminDetailModal
        open={detail?.kind === "brand"}
        onClose={() => setDetail(null)}
      >
        {detail?.kind === "brand" ? (
          <AdminBrandDetail
            key={`${detail.employerId}-${detail.edit ? "edit" : "view"}`}
            employerId={detail.employerId}
            startInEdit={!!detail.edit}
            onOpenCampaign={(id) => setDetail({ kind: "campaign", id })}
            onChanged={load}
          />
        ) : null}
      </AdminDetailModal>

      <AdminDetailDrawer
        open={detail?.kind === "campaign"}
        onClose={() => setDetail(null)}
      >
        {detail?.kind === "campaign" ? (
          <AdminCampaignDetail
            programId={detail.id}
            onOpenBrand={(userId) => {
              const match = users.find((u) => u.id === userId);
              if (match?.employer?.id) {
                setDetail({ kind: "brand", employerId: match.employer.id });
                return;
              }
              toast.error("Open this brand from the brands list.");
            }}
            onChanged={load}
          />
        ) : null}
      </AdminDetailDrawer>
    </>
  );
}
