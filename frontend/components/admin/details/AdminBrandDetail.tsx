"use client";
import { SkeletonText } from "@/components/ui/Skeleton";

import { Fragment, useEffect, useRef, useState } from "react";
import {
  adminCreditBrandWallet,
  adminGetBrand,
  adminRemoveBrandLogo,
  adminUpdateBrand,
  adminUpdateUser,
  adminUploadBrandLogo,
  type AdminBrandDetail as BrandPayload,
} from "@/lib/api/admin";
import { BrandLogo } from "@/components/campaigns/CampaignMedia";
import { formatMoney } from "@/lib/money";
import { toast } from "@/components/ui/Toast";
import {
  AdminDrawerActions,
  AdminDrawerKpis,
  AdminDrawerRow,
  AdminDrawerSection,
  AdminDrawerTitle,
  AdminPill,
} from "@/components/admin/AdminDetailDrawer";
import {
  AdminButton,
  AdminInput,
  AdminSelect,
} from "@/components/admin/admin-ui";
import { isValidGstin, isValidPan } from "@/lib/validation";

const ENTITY_REGIONS = [
  { value: "IN", label: "India (Domestic)" },
  { value: "US", label: "United States" },
  { value: "UK", label: "United Kingdom" },
  { value: "AE", label: "United Arab Emirates" },
  { value: "OTHER", label: "Other International" },
] as const;

const LOGO_MAX_BYTES = 2 * 1024 * 1024;
const LOGO_TYPES = ["image/jpeg", "image/png", "image/webp"];

type EditForm = {
  company_name: string;
  trading_name: string;
  email: string;
  website: string;
  primary_contact: string;
  phone: string;
  business_email: string;
  entity_region: string;
  gst_number: string;
  pan_number: string;
  tax_id: string;
  billing_address: string;
};

function formFrom(p: BrandPayload): EditForm {
  const e = p.employer;
  const region = (e.entity_region || e.country_code || "IN").toUpperCase();
  return {
    company_name: e.company_name || "",
    trading_name: e.trading_name || "",
    email: p.user?.email || e.business_email || "",
    website: e.website || "",
    primary_contact: e.primary_contact || "",
    phone: e.phone || "",
    business_email: e.business_email || "",
    entity_region: region === "GB" ? "UK" : region,
    gst_number: e.gst_number || "",
    pan_number: e.pan_number || "",
    tax_id: e.tax_id || "",
    billing_address: e.billing_address || "",
  };
}

type DetailRow = {
  label: string;
  value?: string | null;
  mono?: boolean;
  href?: boolean;
};

function BrandDetailsTable({
  groups,
}: {
  groups: Array<{ title: string; rows: DetailRow[] }>;
}) {
  return (
    <div className="my-4 overflow-hidden rounded-xl border border-[#2a2839]">
      <table className="w-full border-collapse text-left">
        <tbody>
          {groups.map((g) => (
            <Fragment key={g.title}>
              <tr className="bg-[#1c1b27]">
                <th
                  colSpan={2}
                  className="border-b border-[#2a2839] px-3.5 py-2 text-[10.5px] font-semibold uppercase tracking-[0.08em] text-[#aeabe8]"
                >
                  {g.title}
                </th>
              </tr>
              {g.rows.map((r) => {
                const v = (r.value ?? "").toString().trim();
                const link = r.href && v
                  ? /^https?:\/\//i.test(v)
                    ? v
                    : `https://${v}`
                  : null;
                return (
                  <tr
                    key={`${g.title}-${r.label}`}
                    className="border-b border-[#2a2839] last:border-b-0"
                  >
                    <td className="w-[38%] border-r border-[#2a2839] px-3.5 py-2.5 align-top text-[13px] text-[#b4b2c6]">
                      {r.label}
                    </td>
                    <td
                      className={`break-words px-3.5 py-2.5 align-top text-[13px] ${
                        r.mono ? "font-mono text-[12.5px]" : ""
                      } ${v ? "text-[#f4f3fa]" : "text-[#6f6d85]"}`}
                    >
                      {link ? (
                        <a
                          href={link}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-[#aeabe8] underline-offset-2 hover:underline"
                        >
                          {v}
                        </a>
                      ) : (
                        v || "—"
                      )}
                    </td>
                  </tr>
                );
              })}
            </Fragment>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function money(n?: number | string | null) {
  return formatMoney(Number(n) || 0);
}

function creatorLabel(row: Record<string, unknown>) {
  const creator = row.creator as { handle?: string } | undefined;
  if (creator?.handle) return `@${creator.handle}`;
  if (row.creator_id != null) return `Creator #${row.creator_id}`;
  return "—";
}

export default function AdminBrandDetail({
  employerId,
  onOpenCampaign,
  onChanged,
  startInEdit = false,
}: {
  employerId: number;
  onOpenCampaign?: (id: number) => void;
  onChanged?: () => void;
  /** Open straight into the edit form (Edit button in the brands list). */
  startInEdit?: boolean;
}) {
  const [payload, setPayload] = useState<BrandPayload | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [creditAmount, setCreditAmount] = useState("");
  const [creditNote, setCreditNote] = useState("");
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState<EditForm | null>(null);
  const [saving, setSaving] = useState(false);
  const [logoBusy, setLogoBusy] = useState(false);
  const logoInputRef = useRef<HTMLInputElement>(null);
  const autoEditedRef = useRef(false);

  const load = () => {
    setError(null);
    adminGetBrand(employerId)
      .then(setPayload)
      .catch(() => setError("Could not load this brand."));
  };

  useEffect(() => {
    setPayload(null);
    setEditing(false);
    autoEditedRef.current = false;
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [employerId]);

  useEffect(() => {
    if (startInEdit && payload && !autoEditedRef.current) {
      autoEditedRef.current = true;
      setForm(formFrom(payload));
      setEditing(true);
    }
  }, [startInEdit, payload]);

  if (error) {
    return <p className="text-sm text-[#e5484d]">{error}</p>;
  }
  if (!payload) {
    return <SkeletonText lines={6} />;
  }

  const { employer, user, kpis, programs, conversions, ledger } = payload;
  const status =
    user && !user.is_active
      ? "disabled"
      : employer.verified_at
        ? "enabled"
        : "pending";

  const toggleActive = async () => {
    if (!user?.id) return;
    setBusy(true);
    try {
      await adminUpdateUser(user.id, { is_active: !user.is_active });
      toast.success(user.is_active ? "Account disabled." : "Account enabled.");
      load();
      onChanged?.();
    } catch {
      toast.error("Could not update account status.");
    } finally {
      setBusy(false);
    }
  };

  const creditWallet = async () => {
    const amount = Number(creditAmount);
    if (!Number.isFinite(amount) || amount <= 0) {
      toast.error("Enter a valid wallet amount.");
      return;
    }
    setBusy(true);
    try {
      await adminCreditBrandWallet(employerId, {
        amount_usd: amount,
        note: creditNote.trim() || undefined,
      });
      toast.success(`Added ${money(amount)} to wallet.`);
      setCreditAmount("");
      setCreditNote("");
      load();
      onChanged?.();
    } catch {
      toast.error("Could not credit wallet.");
    } finally {
      setBusy(false);
    }
  };

  const startEdit = () => {
    setForm(formFrom(payload));
    setEditing(true);
  };

  const india = form?.entity_region === "IN";
  const setF = (patch: Partial<EditForm>) =>
    setForm((f) => (f ? { ...f, ...patch } : f));

  const saveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form) return;
    if (!form.company_name.trim() || !form.email.trim()) {
      toast.error("Company name and login email are required.");
      return;
    }
    if (!form.trading_name.trim()) {
      toast.error("Brand / trading name is required.");
      return;
    }
    if (form.gst_number.trim() && !isValidGstin(form.gst_number)) {
      toast.error("Enter a valid 15-character GSTIN.");
      return;
    }
    if (form.pan_number.trim() && !isValidPan(form.pan_number)) {
      toast.error("Enter a valid 10-character company PAN.");
      return;
    }
    setSaving(true);
    try {
      await adminUpdateBrand(employerId, {
        company_name: form.company_name.trim(),
        trading_name: form.trading_name.trim(),
        email: form.email.trim(),
        website: form.website.trim(),
        primary_contact: form.primary_contact.trim(),
        phone: form.phone.trim(),
        business_email: form.business_email.trim() || undefined,
        entity_region: form.entity_region,
        gst_number: india ? form.gst_number.trim().toUpperCase() : "",
        pan_number: india ? form.pan_number.trim().toUpperCase() : "",
        tax_id: india ? "" : form.tax_id.trim(),
        billing_address: form.billing_address.trim(),
      });
      toast.success("Brand updated.");
      setEditing(false);
      load();
      onChanged?.();
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Could not update brand.",
      );
    } finally {
      setSaving(false);
    }
  };

  const onLogoPicked = async (ev: React.ChangeEvent<HTMLInputElement>) => {
    const file = ev.target.files?.[0];
    if (logoInputRef.current) logoInputRef.current.value = "";
    if (!file) return;
    if (!LOGO_TYPES.includes(file.type)) {
      toast.error("Choose a JPG, PNG or WebP image.");
      return;
    }
    if (file.size > LOGO_MAX_BYTES) {
      toast.error("Logo must be 2 MB or smaller.");
      return;
    }
    setLogoBusy(true);
    try {
      await adminUploadBrandLogo(employerId, file);
      toast.success("Logo updated.");
      load();
      onChanged?.();
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Could not upload logo.",
      );
    } finally {
      setLogoBusy(false);
    }
  };

  const removeLogo = async () => {
    setLogoBusy(true);
    try {
      await adminRemoveBrandLogo(employerId);
      toast.success("Logo removed.");
      load();
      onChanged?.();
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Could not remove logo.",
      );
    } finally {
      setLogoBusy(false);
    }
  };

  const ppa = conversions.ppa ?? [];
  const ppr = conversions.ppr ?? [];
  const events = conversions.events ?? [];
  const brandName = employer.trading_name || employer.company_name;
  const regionCode = (employer.entity_region || employer.country_code || "")
    .toUpperCase()
    .replace(/^GB$/, "UK");
  const isIndia = regionCode === "IN";
  const regionLabel =
    ENTITY_REGIONS.find((r) => r.value === regionCode)?.label || regionCode;
  const countryCode = (employer.country_code || "")
    .toUpperCase()
    .replace(/^GB$/, "UK");
  const regionText =
    regionLabel && countryCode && countryCode !== regionCode
      ? `${regionLabel} · ${countryCode}`
      : regionLabel;

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center gap-4">
        <BrandLogo src={employer.logo_url} name={brandName} size={72} />
        <div className="min-w-0 flex-1">
          <AdminDrawerTitle
            title={employer.company_name}
            status={status}
            subtitle={
              <span className="font-mono">
                EMP-{employer.id}
                {user?.email ? ` · ${user.email}` : ""}
              </span>
            }
          />
        </div>
        {!editing ? (
          <AdminButton variant="secondary" onClick={startEdit}>
            Edit brand
          </AdminButton>
        ) : null}
      </div>

      {editing && form ? (
        <form
          onSubmit={saveEdit}
          className="mb-5 space-y-4 rounded-xl border border-[#2a2839] bg-[#1c1b27] p-4"
        >
          <div className="flex flex-wrap items-center gap-3">
            <input
              ref={logoInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={onLogoPicked}
              className="hidden"
            />
            <AdminButton
              type="button"
              variant="secondary"
              disabled={logoBusy}
              onClick={() => logoInputRef.current?.click()}
            >
              {logoBusy ? "Working…" : "Change logo"}
            </AdminButton>
            {employer.logo_url ? (
              <AdminButton
                type="button"
                variant="secondary"
                disabled={logoBusy}
                onClick={removeLogo}
              >
                Remove logo
              </AdminButton>
            ) : null}
            <span className="text-[11px] text-[#8e8ca3]">
              JPG, PNG or WebP, up to 2 MB. Saved immediately.
            </span>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block text-xs text-[#b4b2c6]">
              Company full legal name *
              <AdminInput
                required
                className="mt-1"
                value={form.company_name}
                onChange={(e) => setF({ company_name: e.target.value })}
              />
            </label>
            <label className="block text-xs text-[#b4b2c6]">
              Brand / trading name *
              <AdminInput
                required
                className="mt-1"
                value={form.trading_name}
                onChange={(e) => setF({ trading_name: e.target.value })}
              />
            </label>
            <label className="block text-xs text-[#b4b2c6]">
              Login email *
              <AdminInput
                required
                type="email"
                className="mt-1"
                value={form.email}
                onChange={(e) => setF({ email: e.target.value })}
              />
            </label>
            <label className="block text-xs text-[#b4b2c6]">
              Business email
              <AdminInput
                type="email"
                className="mt-1"
                value={form.business_email}
                onChange={(e) => setF({ business_email: e.target.value })}
              />
            </label>
            <label className="block text-xs text-[#b4b2c6]">
              Primary contact
              <AdminInput
                className="mt-1"
                value={form.primary_contact}
                onChange={(e) => setF({ primary_contact: e.target.value })}
              />
            </label>
            <label className="block text-xs text-[#b4b2c6]">
              Phone
              <AdminInput
                className="mt-1"
                value={form.phone}
                onChange={(e) => setF({ phone: e.target.value })}
              />
            </label>
            <label className="block text-xs text-[#b4b2c6]">
              Website
              <AdminInput
                className="mt-1"
                value={form.website}
                onChange={(e) => setF({ website: e.target.value })}
              />
            </label>
            <label className="block text-xs text-[#b4b2c6]">
              Entity / country of incorporation
              <AdminSelect
                className="mt-1"
                value={form.entity_region}
                onChange={(e) => setF({ entity_region: e.target.value })}
              >
                {ENTITY_REGIONS.map((r) => (
                  <option key={r.value} value={r.value}>
                    {r.label}
                  </option>
                ))}
              </AdminSelect>
            </label>
            {india ? (
              <>
                <label className="block text-xs text-[#b4b2c6]">
                  GSTIN
                  <AdminInput
                    className="mt-1"
                    maxLength={15}
                    value={form.gst_number}
                    onChange={(e) =>
                      setF({ gst_number: e.target.value.toUpperCase() })
                    }
                  />
                </label>
                <label className="block text-xs text-[#b4b2c6]">
                  PAN
                  <AdminInput
                    className="mt-1"
                    maxLength={10}
                    value={form.pan_number}
                    onChange={(e) =>
                      setF({ pan_number: e.target.value.toUpperCase() })
                    }
                  />
                </label>
              </>
            ) : (
              <label className="block text-xs text-[#b4b2c6] sm:col-span-2">
                Tax ID / EIN / VAT
                <AdminInput
                  className="mt-1"
                  value={form.tax_id}
                  onChange={(e) => setF({ tax_id: e.target.value })}
                />
              </label>
            )}
            <label className="block text-xs text-[#b4b2c6] sm:col-span-2">
              Billing address
              <textarea
                rows={3}
                value={form.billing_address}
                onChange={(e) => setF({ billing_address: e.target.value })}
                className="mt-1 w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100"
              />
            </label>
          </div>

          <div className="flex flex-wrap gap-2">
            <AdminButton type="submit" disabled={saving}>
              {saving ? "Saving…" : "Save changes"}
            </AdminButton>
            <AdminButton
              type="button"
              variant="secondary"
              disabled={saving}
              onClick={() => setEditing(false)}
            >
              Cancel
            </AdminButton>
          </div>
        </form>
      ) : null}

      <AdminDrawerKpis
        items={[
          { label: "Wallet", value: money(kpis.wallet_usd) },
          { label: "Clicks", value: kpis.clicks },
          { label: "Conversions", value: kpis.conversions },
          { label: "Campaigns", value: `${kpis.active_campaigns}/${kpis.campaigns}` },
        ]}
      />

      <BrandDetailsTable
        groups={[
          {
            title: "Company",
            rows: [
              { label: "Legal name", value: employer.company_name },
              { label: "Brand / trading name", value: employer.trading_name },
              { label: "Website", value: employer.website, href: true },
              { label: "Region", value: regionText },
              {
                label: "Joined",
                value:
                  employer.created_at?.slice(0, 10) ||
                  user?.created_at?.slice(0, 10),
                mono: true,
              },
            ],
          },
          {
            title: "Contact",
            rows: [
              { label: "Primary contact", value: employer.primary_contact },
              {
                label: "Login email",
                value: user?.email,
                mono: true,
              },
              {
                label: "Business email",
                value: employer.business_email || user?.email,
                mono: true,
              },
              { label: "Phone", value: employer.phone, mono: true },
            ],
          },
          {
            title: "Tax & billing",
            rows: [
              ...(isIndia
                ? [
                    { label: "GSTIN", value: employer.gst_number, mono: true },
                    { label: "PAN", value: employer.pan_number, mono: true },
                  ]
                : [{ label: "Tax ID", value: employer.tax_id, mono: true }]),
              { label: "Billing address", value: employer.billing_address },
            ],
          },
          {
            title: "Performance",
            rows: [
              { label: "Budget total", value: money(kpis.budget_total_usd) },
              {
                label: "Approved spend",
                value: money(kpis.approved_spend_usd),
              },
              {
                label: "PPA",
                value: `${kpis.ppa_pending} pending · ${kpis.ppa_approved} approved · ${kpis.ppa_rejected} rejected`,
              },
              { label: "PPR", value: String(kpis.ppr_total) },
            ],
          },
        ]}
      />

      <AdminDrawerSection title="Add wallet funds">
        <div className="flex flex-col gap-2 sm:flex-row">
          <AdminInput
            type="number"
            min="0.01"
            step="0.01"
            placeholder="Amount USD"
            value={creditAmount}
            onChange={(e) => setCreditAmount(e.target.value)}
          />
          <AdminInput
            placeholder="Note (optional)"
            value={creditNote}
            onChange={(e) => setCreditNote(e.target.value)}
          />
          <AdminButton variant="primary" disabled={busy} onClick={creditWallet}>
            Credit
          </AdminButton>
        </div>
      </AdminDrawerSection>

      {programs.length > 0 ? (
        <AdminDrawerSection title="Campaigns">
          {programs.map((p) => (
            <AdminDrawerRow
              key={p.id}
              left={p.title}
              mid={p.pricing_model || p.promotion_type || undefined}
              right={<AdminPill status={p.status} />}
              onClick={
                onOpenCampaign ? () => onOpenCampaign(p.id) : undefined
              }
            />
          ))}
        </AdminDrawerSection>
      ) : (
        <AdminDrawerSection title="Campaigns">
          <p className="text-[13px] text-[#8e8ca3]">No campaigns yet.</p>
        </AdminDrawerSection>
      )}

      {ppa.length > 0 ? (
        <AdminDrawerSection title="PPA conversions">
          {ppa.map((row, i) => (
            <AdminDrawerRow
              key={String(row.id ?? i)}
              left={creatorLabel(row)}
              mid={String(
                (row.program as { title?: string } | undefined)?.title ||
                  `App #${row.id ?? i}`,
              )}
              right={<AdminPill status={String(row.status ?? "pending")} />}
            />
          ))}
        </AdminDrawerSection>
      ) : null}

      {ppr.length > 0 ? (
        <AdminDrawerSection title="PPR registrations">
          {ppr.map((row, i) => (
            <AdminDrawerRow
              key={String(row.id ?? i)}
              left={creatorLabel(row)}
              mid={String(
                (row.listing as { title?: string } | undefined)?.title ||
                  `Reg #${row.id ?? i}`,
              )}
              right={
                <span className="font-mono text-[12px] text-[#8e8ca3]">
                  {String(row.created_at ?? "").slice(0, 10) || "—"}
                </span>
              }
            />
          ))}
        </AdminDrawerSection>
      ) : null}

      {events.length > 0 ? (
        <AdminDrawerSection title="Recent attribution">
          {events.slice(0, 20).map((ev, i) => (
            <AdminDrawerRow
              key={String(ev.id ?? i)}
              left={
                <span className="font-mono text-[12px]">
                  #{String(ev.id ?? i)}
                </span>
              }
              mid={String(ev.event_type ?? "event")}
              right={
                <AdminPill
                  status={
                    ev.is_counted === false
                      ? String(ev.fraud_status || "rejected")
                      : "counted"
                  }
                />
              }
            />
          ))}
        </AdminDrawerSection>
      ) : null}

      {ledger.length > 0 ? (
        <AdminDrawerSection title="Wallet ledger">
          {ledger.map((entry) => (
            <AdminDrawerRow
              key={entry.id}
              left={
                <span className="font-mono text-[12px]">{entry.code}</span>
              }
              mid={entry.entry_type}
              right={
                <span className="font-mono text-[12px] text-[#3ee08f]">
                  +{money(entry.credit_usd)}
                  {Number(entry.debit_usd) > 0
                    ? ` / −${money(entry.debit_usd)}`
                    : ""}
                </span>
              }
            />
          ))}
        </AdminDrawerSection>
      ) : null}

      <AdminDrawerActions>
        {user?.id ? (
          user.is_active ? (
            <AdminButton variant="secondary" disabled={busy} onClick={toggleActive}>
              Disable account
            </AdminButton>
          ) : (
            <AdminButton variant="primary" disabled={busy} onClick={toggleActive}>
              Enable account
            </AdminButton>
          )
        ) : null}
      </AdminDrawerActions>
    </>
  );
}
