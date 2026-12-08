"use client";

import { useEffect, useState } from "react";
import {
  adminCreateBrand,
  adminListUsers,
  adminUpdateUser,
  type AdminUserRow,
} from "@/lib/api/admin";
import {
  AdminAlert,
  AdminButton,
  AdminInput,
  AdminPageHeader,
  AdminSelect,
  AdminTableWrap,
} from "@/components/admin/admin-ui";
import AdminDetailDrawer, {
  AdminPill,
} from "@/components/admin/AdminDetailDrawer";
import AdminBrandDetail from "@/components/admin/details/AdminBrandDetail";
import AdminCampaignDetail from "@/components/admin/details/AdminCampaignDetail";
import { toast } from "@/components/ui/Toast";
import { formatMoney } from "@/lib/money";

type Detail =
  | { kind: "brand"; employerId: number }
  | { kind: "campaign"; id: number }
  | null;

const emptyForm = {
  company_name: "",
  trading_name: "",
  email: "",
  password: "",
  website: "",
  primary_contact: "",
  phone: "",
  entity_region: "IN",
  initial_wallet_usd: "",
};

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

  const openBrand = (u: AdminUserRow) => {
    const employerId = u.employer?.id;
    if (!employerId) {
      toast.error("This brand has no employer profile.");
      return;
    }
    setDetail({ kind: "brand", employerId });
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

  const submitCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.company_name.trim() || !form.email.trim()) {
      toast.error("Company name and email are required.");
      return;
    }
    setCreating(true);
    try {
      const wallet = Number(form.initial_wallet_usd);
      const res = await adminCreateBrand({
        company_name: form.company_name.trim(),
        trading_name: form.trading_name.trim() || undefined,
        email: form.email.trim(),
        password: form.password.trim() || undefined,
        website: form.website.trim() || undefined,
        primary_contact: form.primary_contact.trim() || undefined,
        phone: form.phone.trim() || undefined,
        entity_region: form.entity_region || "IN",
        initial_wallet_usd:
          Number.isFinite(wallet) && wallet > 0 ? wallet : undefined,
      });
      toast.success(
        res.temporary_password
          ? `Brand created. Temp password: ${res.temporary_password}`
          : "Brand created.",
      );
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
          <AdminButton
            variant="primary"
            onClick={() => setShowCreate((v) => !v)}
          >
            {showCreate ? "Close form" : "Create brand"}
          </AdminButton>
        }
      />

      {showCreate ? (
        <form
          onSubmit={submitCreate}
          className="mt-4 grid gap-3 rounded-xl border border-[#182433] bg-[#070d15] p-4 sm:grid-cols-2"
        >
          <AdminInput
            required
            placeholder="Company name *"
            value={form.company_name}
            onChange={(e) =>
              setForm((f) => ({ ...f, company_name: e.target.value }))
            }
          />
          <AdminInput
            placeholder="Trading name"
            value={form.trading_name}
            onChange={(e) =>
              setForm((f) => ({ ...f, trading_name: e.target.value }))
            }
          />
          <AdminInput
            required
            type="email"
            placeholder="Login email *"
            value={form.email}
            onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
          />
          <AdminInput
            type="password"
            placeholder="Password (auto if blank)"
            value={form.password}
            onChange={(e) =>
              setForm((f) => ({ ...f, password: e.target.value }))
            }
          />
          <AdminInput
            placeholder="Primary contact"
            value={form.primary_contact}
            onChange={(e) =>
              setForm((f) => ({ ...f, primary_contact: e.target.value }))
            }
          />
          <AdminInput
            placeholder="Phone"
            value={form.phone}
            onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))}
          />
          <AdminInput
            placeholder="Website"
            value={form.website}
            onChange={(e) =>
              setForm((f) => ({ ...f, website: e.target.value }))
            }
          />
          <AdminInput
            type="number"
            min="0"
            step="0.01"
            placeholder="Initial wallet USD"
            value={form.initial_wallet_usd}
            onChange={(e) =>
              setForm((f) => ({ ...f, initial_wallet_usd: e.target.value }))
            }
          />
          <AdminSelect
            value={form.entity_region}
            onChange={(e) =>
              setForm((f) => ({ ...f, entity_region: e.target.value }))
            }
          >
            <option value="IN">India</option>
            <option value="UK">UK</option>
            <option value="US">US</option>
            <option value="OTHER">Other</option>
          </AdminSelect>
          <div className="flex items-end gap-2 sm:col-span-2">
            <AdminButton type="submit" disabled={creating}>
              {creating ? "Creating…" : "Create profile"}
            </AdminButton>
            {form.initial_wallet_usd ? (
              <span className="text-sm text-[#98a6b8]">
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

      <p className="mt-4 text-sm text-[#7b8899]">{total} brands</p>

      <div className="mt-3">
        <AdminTableWrap>
          <thead className="border-b border-[#182433] text-[10.5px] uppercase tracking-[0.06em] text-[#98a6b8]">
            <tr>
              <th className="px-3 py-2 text-left font-medium">Brand ID</th>
              <th className="px-3 py-2 text-left font-medium">Company</th>
              <th className="px-3 py-2 text-left font-medium">Contact</th>
              <th className="px-3 py-2 text-left font-medium">Traffic country</th>
              <th className="px-3 py-2 text-left font-medium">Wallet</th>
              <th className="px-3 py-2 text-left font-medium">Status</th>
              <th className="px-3 py-2 text-left font-medium">Joined</th>
              <th className="px-3 py-2 text-left font-medium">Account</th>
            </tr>
          </thead>
          <tbody>
            {users.map((u) => (
              <tr
                key={u.id}
                className="cursor-pointer border-t border-[#182433] hover:bg-[#0b131d]"
                onClick={() => openBrand(u)}
              >
                <td className="px-3 py-2.5 font-mono text-[12px] text-[#98a6b8]">
                  {u.employer?.id
                    ? `EMP-${u.employer.id}`
                    : u.public_code || `BR-${u.id}`}
                </td>
                <td className="px-3 py-2.5 font-semibold text-[#ecf0f5]">
                  {u.employer?.company_name || u.name}
                </td>
                <td className="px-3 py-2.5 text-[13px] text-[#98a6b8]">
                  {u.email}
                </td>
                <td className="px-3 py-2.5 text-[13px] text-[#ecf0f5]">
                  {brandTrafficCountries(u)}
                </td>
                <td className="px-3 py-2.5 font-mono text-[13px] font-semibold text-[#8bb7ec]">
                  {formatMoney(Number(u.employer?.prepaid_balance_usd ?? 0))}
                </td>
                <td className="px-3 py-2.5">
                  <AdminPill
                    status={u.is_active ? "enabled" : "disabled"}
                  />
                </td>
                <td className="px-3 py-2.5 font-mono text-[12px] text-[#7b8899]">
                  {brandJoinedAt(u)}
                </td>
                <td
                  className="px-3 py-2.5"
                  onClick={(e) => e.stopPropagation()}
                >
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
          <span className="text-sm text-[#7b8899]">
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

      <AdminDetailDrawer open={!!detail} onClose={() => setDetail(null)}>
        {detail?.kind === "brand" ? (
          <AdminBrandDetail
            employerId={detail.employerId}
            onOpenCampaign={(id) => setDetail({ kind: "campaign", id })}
            onChanged={load}
          />
        ) : null}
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
