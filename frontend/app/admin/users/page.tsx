"use client";

import ClickGeoPanel from "@/components/admin/ClickGeoPanel";
import AdminViewTabs, { type PartnerView } from "@/components/admin/AdminViewTabs";
import ColumnPicker, { useColumnPicker, type PickerColumn } from "@/components/admin/ColumnPicker";
import CountryClicksCell from "@/components/admin/CountryClicksCell";
import { useClickCountries } from "@/lib/admin/useClickCountries";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { Ban, CheckCircle2, Eye, Trash2 } from "lucide-react";
import { toast } from "@/components/ui/Toast";
import { ApiClientError } from "@/lib/api/client";
import {
  adminBulkApproveUsers,
  adminDeleteUser,
  adminListUsers,
  adminUpdateUser,
  type AdminUserRow,
} from "@/lib/api/admin";
import {
  AdminPageHeader,
  AdminButton,
  AdminIconAction,
  AdminInput,
  AdminSelect,
  AdminAlert,
  AdminTableWrap,
} from "@/components/admin/admin-ui";
import AdminExportButtons from "@/components/admin/AdminExportButtons";
import { adminUserPath } from "@/lib/staticExport";
import { formatMoney } from "@/lib/money";
import type { ExportColumn } from "@/lib/admin/tableExport";
import AdminDetailDrawer from "@/components/admin/AdminDetailDrawer";
import AdminPartnerDetail from "@/components/admin/details/AdminPartnerDetail";
import AdminCampaignDetail from "@/components/admin/details/AdminCampaignDetail";
import DisableAccountModal from "@/components/admin/DisableAccountModal";

type ActiveFilter = "" | "1" | "0";
type DirectoryMode = "creators" | "staff";
type Detail =
  | { kind: "partner"; id: number }
  | { kind: "campaign"; id: number }
  | null;

const STAFF_ROLES = ["admin", "sub_admin"] as const;

const PARTNER_COLUMNS: PickerColumn[] = [
  { key: "rank", label: "Rank", index: 2 },
  { key: "earnings", label: "Earnings", index: 4 },
  { key: "month", label: "This month", index: 5 },
  { key: "week", label: "This week", index: 6 },
  { key: "today", label: "Today", index: 7 },
  { key: "today_clicks", label: "Today clicks", index: 8 },
  { key: "yesterday", label: "Yesterday", index: 9 },
  { key: "clicks", label: "Clicks", index: 10 },
  { key: "country", label: "Clicks by country", index: 11 },
  { key: "handle", label: "Handle", index: 12 },
  { key: "status", label: "Status", index: 13 },
  { key: "approval", label: "Approval", index: 14 },
  { key: "joined", label: "Joined", index: 15 },
];
const PARTNER_DEFAULT_COLUMNS = ["rank", "earnings", "clicks", "status", "approval"];

const COUNTRY_DAY_OPTIONS = [
  { value: 7, label: "Last 7 days" },
  { value: 30, label: "Last 30 days" },
  { value: 90, label: "Last 90 days" },
  { value: 365, label: "Last 12 months" },
];

function formatRoleLabel(name: string): string {
  if (name === "sub_admin") return "sub-admin";
  return name;
}

export default function AdminUsersPage() {
  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [search, setSearch] = useState("");
  const [mode, setMode] = useState<DirectoryMode>("staff");
  const [view, setView] = useState<PartnerView>("list");
  const [role, setRole] = useState("admin");
  const [approval, setApproval] = useState("");
  const [activeFilter, setActiveFilter] = useState<ActiveFilter>("");
  const [filtersReady, setFiltersReady] = useState(false);
  const [page, setPage] = useState(1);
  const [lastPage, setLastPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [disabling, setDisabling] = useState<AdminUserRow | null>(null);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [selected, setSelected] = useState<number[]>([]);
  const [perPage, setPerPage] = useState(25);
  const [sort, setSort] = useState("earnings_desc");
  const [detail, setDetail] = useState<Detail>(null);
  // Delete confirmation: blockers is filled when the server says the account has open items.
  const [deleting, setDeleting] = useState<AdminUserRow | null>(null);
  const [deleteBlockers, setDeleteBlockers] = useState<string[]>([]);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const isCreators = mode === "creators";
  const cols = useColumnPicker(
    "upclift_admin_cols_creators",
    PARTNER_COLUMNS,
    PARTNER_DEFAULT_COLUMNS,
    "partner-cols",
  );
  const [countryDays, setCountryDays] = useState(30);
  const countryClicks = useClickCountries(
    "creator",
    isCreators && cols.has("country"),
    countryDays,
  );

  const pendingOnPage = useMemo(
    () =>
      users.filter(
        (u) => u.creator && (u.creator.approval_status ?? "") === "pending",
      ),
    [users],
  );

  const selectablePendingIds = useMemo(
    () => pendingOnPage.map((u) => u.id),
    [pendingOnPage],
  );
  const selectedPendingCount = selected.filter((id) =>
    selectablePendingIds.includes(id),
  ).length;

  const load = () => {
    setError(null);
    adminListUsers({
      search: search || undefined,
      ...(isCreators
        ? { role: "creator", sort }
        : { roles: [...STAFF_ROLES] }),
      approval_status: isCreators ? approval || undefined : undefined,
      is_active:
        activeFilter === ""
          ? undefined
          : activeFilter === "1",
      page,
      per_page: perPage,
    })
      .then(({ data, meta }) => {
        setUsers(data);
        setLastPage(Number(meta.last_page ?? 1));
        setTotal(Number(meta.total ?? data.length));
        setSelected((prev) =>
          prev.filter((id) => data.some((u) => u.id === id)),
        );
      })
      .catch(() => setError("Failed to load users"));
  };

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const initial = (params.get("role") ?? "").toLowerCase();
    const rolesParam = (params.get("roles") ?? "").toLowerCase();
    const approvalParam = params.get("approval") ?? "";

    const wantsCreators =
      initial === "creator" ||
      rolesParam.split(",").map((r) => r.trim()).includes("creator") ||
      approvalParam === "pending" ||
      approvalParam === "incomplete" ||
      approvalParam === "approved" ||
      approvalParam === "rejected";

    if (wantsCreators) {
      setMode("creators");
      setRole("creator");
      setApproval(approvalParam === "pending" ? "pending" : "approved");
    } else {
      setMode("staff");
      setRole("admin");
      setApproval("");
    }

    const activeParam = params.get("active") ?? "";
    if (activeParam === "1" || activeParam === "0") {
      setActiveFilter(activeParam);
      if (activeParam === "1") setPerPage(100);
    }
    setFiltersReady(true);
  }, []);

  useEffect(() => {
    if (!filtersReady) return;
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, mode, approval, activeFilter, perPage, sort, filtersReady]);

  const toggleSelected = (id: number) => {
    setSelected((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  const toggleSelectAllPending = () => {
    if (
      selectablePendingIds.length > 0 &&
      selectablePendingIds.every((id) => selected.includes(id))
    ) {
      setSelected((prev) => prev.filter((id) => !selectablePendingIds.includes(id)));
      return;
    }
    setSelected((prev) => Array.from(new Set([...prev, ...selectablePendingIds])));
  };

  const showFullActives = () => {
    setActiveFilter("1");
    setPerPage(100);
    setPage(1);
    const url = new URL(window.location.href);
    url.searchParams.set("active", "1");
    window.history.replaceState({}, "", `${url.pathname}${url.search}`);
  };

  const showCreators = (next: "approved" | "pending") => {
    setApproval(next);
    setActiveFilter("");
    setSelected([]);
    setPerPage(25);
    setPage(1);
    const url = new URL(window.location.href);
    url.searchParams.set("role", "creator");
    if (next === "pending") url.searchParams.set("approval", "pending");
    else url.searchParams.delete("approval");
    url.searchParams.delete("roles");
    url.searchParams.delete("active");
    window.history.replaceState({}, "", `${url.pathname}${url.search}`);
  };

  const bulkApprove = async () => {
    const ids = selected.filter((id) => selectablePendingIds.includes(id));
    if (ids.length === 0) {
      toast.error("Select pending creators to approve.");
      return;
    }
    setBulkBusy(true);
    try {
      const result = await adminBulkApproveUsers(ids);
      toast.success(result.message ?? `Approved ${result.approved} creator(s).`);
      setSelected([]);
      load();
    } catch {
      toast.error("Bulk approve failed.");
    } finally {
      setBulkBusy(false);
    }
  };

  const setActive = async (u: AdminUserRow, next: boolean) => {
    setBusyId(u.id);
    try {
      await adminUpdateUser(u.id, { is_active: next });
      toast.success(next ? "Account enabled." : "Account disabled.");
      load();
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Could not update account status.",
      );
    } finally {
      setBusyId(null);
    }
  };

  const closeDelete = () => {
    if (deleteBusy) return;
    setDeleting(null);
    setDeleteBlockers([]);
  };

  const confirmDelete = async (force: boolean) => {
    if (!deleting) return;
    setDeleteBusy(true);
    try {
      await adminDeleteUser(deleting.id, { force });
      toast.success("Account deleted.");
      setDeleting(null);
      setDeleteBlockers([]);
      setSelected((ids) => ids.filter((id) => id !== deleting.id));
      load();
    } catch (err) {
      if (err instanceof ApiClientError && err.code === "ACCOUNT_HAS_OPEN_ITEMS") {
        const details = err.details as { blockers?: string[] } | undefined;
        setDeleteBlockers(details?.blockers?.length ? details.blockers : [err.message]);
      } else {
        toast.error(err instanceof Error ? err.message : "Could not delete the account.");
      }
    } finally {
      setDeleteBusy(false);
    }
  };

  const exportColumns: ExportColumn<AdminUserRow>[] = isCreators
    ? [
        { key: "rank", label: "Rank", value: (u) => u.earnings_rank ?? "" },
        { key: "name", label: "Name", value: (u) => u.name },
        { key: "email", label: "Email", value: (u) => u.email },
        { key: "handle", label: "Handle", value: (u) => u.creator?.handle ?? "" },
        {
          key: "earnings",
          label: "Earnings USD",
          value: (u) => Number(u.earnings_net_usd ?? 0),
        },
        {
          key: "month",
          label: "This month USD",
          value: (u) => Number(u.earnings_month_usd ?? 0),
        },
        {
          key: "week",
          label: "This week USD",
          value: (u) => Number(u.earnings_week_usd ?? 0),
        },
        {
          key: "today",
          label: "Today USD",
          value: (u) => Number(u.earnings_today_usd ?? 0),
        },
        {
          key: "clicks_today",
          label: "Today clicks",
          value: (u) => Number(u.clicks_today ?? 0),
        },
        {
          key: "yesterday",
          label: "Yesterday USD",
          value: (u) => Number(u.earnings_yesterday_usd ?? 0),
        },
        {
          key: "clicks",
          label: "Clicks",
          value: (u) => Number(u.clicks_total ?? 0),
        },
        {
          key: "approval",
          label: "Approval",
          value: (u) => u.creator?.approval_status ?? "",
        },
        {
          key: "status",
          label: "Status",
          value: (u) => (u.is_active ? "enabled" : "disabled"),
        },
        {
          key: "joined",
          label: "Joined",
          value: (u) => u.created_at?.slice(0, 10) ?? "",
        },
      ]
    : [
        { key: "name", label: "Name", value: (u) => u.name },
        { key: "email", label: "Email", value: (u) => u.email },
        {
          key: "roles",
          label: "Roles",
          value: (u) =>
            (u.roles ?? []).map((r) => formatRoleLabel(r.name)).join(", "),
        },
        {
          key: "status",
          label: "Status",
          value: (u) => (u.is_active ? "enabled" : "disabled"),
        },
        {
          key: "joined",
          label: "Joined",
          value: (u) => u.created_at?.slice(0, 10) ?? "",
        },
      ];

  return (
    <>
      <AdminPageHeader
        title={isCreators ? "Creators" : "Users"}
        description={
          isCreators
            ? "Creator accounts only. Click a row for profile, KPIs, campaigns, and approval actions."
            : "Admin and sub-admin accounts only. Click a row for profile and access actions."
        }
        actions={
          <AdminExportButtons
            filename={isCreators ? "creators" : "admin-users"}
            columns={exportColumns}
            rows={users}
          />
        }
      />

      {isCreators ? (
        <AdminViewTabs
          value={view}
          onChange={setView}
          labels={{
            list: "Creators",
            countries: "Creator clicks by country",
            clicks: "Clicks per creator",
          }}
        />
      ) : null}

      <div className={isCreators && view !== "list" ? "hidden" : undefined}>
      <div className="mt-6 flex flex-wrap gap-2">
        {isCreators ? (
          <>
            <AdminButton
              variant={approval === "pending" ? "secondary" : "primary"}
              onClick={() => showCreators("approved")}
            >
              All creators
            </AdminButton>
            <AdminButton
              variant={approval === "pending" ? "primary" : "secondary"}
              onClick={() => showCreators("pending")}
            >
              Pending creators
            </AdminButton>
          </>
        ) : (
          <AdminButton variant="primary" onClick={showFullActives}>
            Show all actives
          </AdminButton>
        )}
        {isCreators &&
          (approval === "pending" || selectablePendingIds.length > 0) && (
          <AdminButton
            variant="primary"
            disabled={bulkBusy || selectedPendingCount === 0}
            title={selectedPendingCount === 0 ? "Tick the creators you want to approve" : undefined}
            onClick={bulkApprove}
          >
            {bulkBusy
              ? "Approving…"
              : `Bulk approve${selectedPendingCount ? ` (${selectedPendingCount})` : ""}`}
          </AdminButton>
        )}
      </div>

      <div className="mt-4 flex flex-nowrap items-center gap-2 overflow-x-auto pb-1">
        <AdminInput
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search name or email…"
          className="!w-[min(220px,40vw)] min-w-[140px] flex-1"
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              setPage(1);
              load();
            }
          }}
        />
        <AdminSelect
          value={isCreators ? "creator" : "staff"}
          disabled
          className="!w-auto min-w-[7.5rem] shrink-0"
        >
          {isCreators ? (
            <option value="creator">Creator</option>
          ) : (
            <option value="staff">Admin & sub-admin</option>
          )}
        </AdminSelect>
        <AdminSelect
          value={activeFilter}
          className="!w-auto min-w-[8rem] shrink-0"
          onChange={(e) => {
            const next = e.target.value as ActiveFilter;
            setActiveFilter(next);
            if (next === "1") setPerPage(100);
            else setPerPage(25);
            setPage(1);
          }}
        >
          <option value="">All statuses</option>
          <option value="1">Active only</option>
          <option value="0">Deactivated only</option>
        </AdminSelect>
        {isCreators ? (
          <AdminSelect
            value={sort}
            className="!w-auto min-w-[10rem] shrink-0"
            onChange={(e) => {
              setSort(e.target.value);
              setPage(1);
            }}
          >
            <option value="earnings_desc">Rank: highest earnings</option>
            <option value="earnings_asc">Rank: lowest earnings</option>
            <option value="joined_desc">Newest joined</option>
            <option value="joined_asc">Oldest joined</option>
          </AdminSelect>
        ) : null}
        {isCreators ? (
          <>
            <ColumnPicker
              columns={PARTNER_COLUMNS}
              selected={cols.selected}
              onToggle={cols.toggle}
              onSelectAll={cols.selectAll}
              onReset={cols.reset}
            />
            {cols.has("country") ? (
              <AdminSelect
                value={countryDays}
                onChange={(e) => setCountryDays(Number(e.target.value))}
                aria-label="Clicks by country period"
                className="!w-auto min-w-[8rem] shrink-0"
              >
                {COUNTRY_DAY_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </AdminSelect>
            ) : null}
          </>
        ) : null}
        <AdminButton
          variant="primary"
          className="shrink-0"
          onClick={() => {
            setPage(1);
            load();
          }}
        >
          Search
        </AdminButton>
      </div>

      <p className="mt-3 text-xs text-zinc-500">
        Showing {users.length} of {total}{" "}
        {isCreators ? "creator" : "user"}
        {total === 1 ? "" : "s"}
        {activeFilter === "1" ? " · active filter on" : ""}
        {isCreators && approval === "pending" ? " · pending creators" : ""}
      </p>

      {error ? (
        <div className="mt-4">
          <AdminAlert tone="error">{error}</AdminAlert>
        </div>
      ) : null}

      <div className={isCreators ? "partner-cols mt-6" : "mt-6"}>
        {isCreators ? <style>{cols.css}</style> : null}
        <AdminTableWrap>
          <thead className="border-b border-zinc-800 bg-zinc-900/80 text-xs uppercase text-zinc-500">
            <tr>
              <th className="px-3 py-2.5 font-semibold">
                {approval === "pending" || selectablePendingIds.length > 0 ? (
                  <input
                    type="checkbox"
                    aria-label="Select all pending on this page"
                    checked={
                      selectablePendingIds.length > 0 &&
                      selectablePendingIds.every((id) => selected.includes(id))
                    }
                    onChange={toggleSelectAllPending}
                  />
                ) : (
                  "#"
                )}
              </th>
              {isCreators ? (
                <th className="px-4 py-2.5 font-semibold">Rank</th>
              ) : null}
              <th className="px-4 py-2.5 font-semibold">
                {isCreators ? "Creator" : "User"}
              </th>
              {isCreators ? (
                <>
                  <th className="px-4 py-2.5 font-semibold">Earnings</th>
                  <th className="px-4 py-2.5 font-semibold text-emerald-400/80">
                    This month
                  </th>
                  <th className="px-4 py-2.5 font-semibold text-violet-300/80">
                    This week
                  </th>
                  <th className="px-4 py-2.5 font-semibold">Today</th>
                  <th className="px-4 py-2.5 font-semibold">Today clicks</th>
                  <th className="px-4 py-2.5 font-semibold">Yesterday</th>
                  <th className="px-4 py-2.5 font-semibold">Clicks</th>
                  <th className="px-4 py-2.5 font-semibold">Clicks by country</th>
                </>
              ) : (
                <th className="px-4 py-2.5 font-semibold">Roles</th>
              )}
              {!isCreators ? (
                <th className="px-4 py-2.5 font-semibold">Profile</th>
              ) : (
                <th className="px-4 py-2.5 font-semibold">Handle</th>
              )}
              <th className="px-4 py-2.5 font-semibold">Status</th>
              {isCreators ? (
                <th className="px-4 py-2.5 font-semibold">Approval</th>
              ) : null}
              <th className="px-4 py-2.5 font-semibold">Joined</th>
              <th className="px-4 py-2.5 font-semibold">Actions</th>
            </tr>
          </thead>
          <tbody>
            {users.map((u) => {
              const isPending =
                !!u.creator && u.creator.approval_status === "pending";
              const rank = u.earnings_rank;
              return (
                <tr
                  key={u.id}
                  className="cursor-pointer border-t border-zinc-800 hover:bg-[#1c1b27]"
                  onClick={() => {
                    if (isCreators) {
                      window.location.href = adminUserPath(u.id, "activity");
                      return;
                    }
                    setDetail({ kind: "partner", id: u.id });
                  }}
                >
                  <td
                    className="px-3 py-3"
                    onClick={(e) => e.stopPropagation()}
                  >
                    {isPending ? (
                      <input
                        type="checkbox"
                        checked={selected.includes(u.id)}
                        onChange={() => toggleSelected(u.id)}
                        aria-label={`Select ${u.name}`}
                      />
                    ) : (
                      <span className="text-zinc-600">—</span>
                    )}
                  </td>
                  {isCreators ? (
                    <td className="px-4 py-3">
                      {rank != null ? (
                        <span
                          className={`inline-flex min-w-[2.25rem] items-center justify-center rounded-full px-2 py-0.5 text-xs font-bold tabular-nums ${
                            rank === 1
                              ? "bg-amber-500/20 text-amber-200"
                              : rank === 2
                                ? "bg-slate-300/15 text-slate-200"
                                : rank === 3
                                  ? "bg-orange-500/15 text-orange-200"
                                  : "bg-white/5 text-zinc-300"
                          }`}
                        >
                          #{rank}
                        </span>
                      ) : (
                        <span className="text-zinc-600">—</span>
                      )}
                    </td>
                  ) : null}
                  <td className="px-4 py-3">
                    <button
                      type="button"
                      className="text-left font-semibold text-[#aeabe8] hover:underline"
                      onClick={(e) => {
                        e.stopPropagation();
                        if (isCreators) {
                          window.location.href = adminUserPath(u.id, "activity");
                          return;
                        }
                        setDetail({ kind: "partner", id: u.id });
                      }}
                    >
                      {u.name}
                    </button>
                    <div className="text-xs text-zinc-500">{u.email}</div>
                  </td>
                  {isCreators ? (
                    <>
                      <td className="px-4 py-3 font-semibold tabular-nums text-emerald-300">
                        {formatMoney(Number(u.earnings_net_usd ?? 0))}
                      </td>
                      <td className="bg-emerald-500/5 px-4 py-3 font-semibold tabular-nums text-emerald-200">
                        {formatMoney(Number(u.earnings_month_usd ?? 0))}
                      </td>
                      <td className="bg-violet-500/5 px-4 py-3 font-semibold tabular-nums text-violet-200">
                        {formatMoney(Number(u.earnings_week_usd ?? 0))}
                      </td>
                      <td className="px-4 py-3 tabular-nums text-zinc-200">
                        {formatMoney(Number(u.earnings_today_usd ?? 0))}
                      </td>
                      <td className="px-4 py-3 font-semibold tabular-nums text-amber-200">
                        {Number(u.clicks_today ?? 0).toLocaleString()}
                      </td>
                      <td className="px-4 py-3 tabular-nums text-zinc-400">
                        {formatMoney(Number(u.earnings_yesterday_usd ?? 0))}
                      </td>
                      <td className="px-4 py-3 font-semibold tabular-nums text-zinc-100">
                        {Number(u.clicks_total ?? 0).toLocaleString()}
                      </td>
                      <td className="px-4 py-3">
                        <CountryClicksCell
                          rows={countryClicks.map.get(u.id)}
                          loading={countryClicks.loading}
                        />
                      </td>
                    </>
                  ) : (
                    <td className="px-4 py-3">
                      {(u.roles ?? [])
                        .map((r) => r.name)
                        .filter((name) =>
                          STAFF_ROLES.includes(
                            name as (typeof STAFF_ROLES)[number],
                          ),
                        )
                        .map(formatRoleLabel)
                        .join(", ") || "—"}
                    </td>
                  )}
                  <td className="px-4 py-3 text-zinc-400">
                    {u.creator
                      ? `@${u.creator.handle}`
                      : (u.employer?.company_name ?? "—")}
                  </td>
                  <td className="px-4 py-3">
                    {u.is_active ? (
                      <span className="text-emerald-500">Enabled</span>
                    ) : (
                      <span className="text-red-400">Disabled</span>
                    )}
                  </td>
                  {isCreators ? (
                    <td
                      className="px-4 py-3"
                      onClick={(e) => e.stopPropagation()}
                    >
                      {u.creator ? (
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`rounded-full px-2 py-0.5 text-[11px] font-bold uppercase tracking-wide ${
                              u.creator.approval_status === "approved"
                                ? "bg-emerald-500/15 text-emerald-300"
                                : u.creator.approval_status === "rejected"
                                  ? "bg-red-500/15 text-red-300"
                                  : u.creator.approval_status === "incomplete"
                                    ? "bg-white/5 text-slate-400"
                                    : "bg-amber-500/15 text-amber-200"
                            }`}
                          >
                            {u.creator.approval_status === "incomplete"
                              ? "Incomplete"
                              : (u.creator.approval_status ?? "pending")}
                          </span>
                          {u.creator.approval_status === "pending" ? (
                            <AdminButton
                              variant="primary"
                              disabled={busyId === u.id}
                              onClick={async () => {
                                setBusyId(u.id);
                                try {
                                  await adminUpdateUser(u.id, {
                                    creator_approval_status: "approved",
                                  });
                                  toast.success("Creator approved.");
                                  load();
                                } catch {
                                  toast.error("Could not approve the creator.");
                                } finally {
                                  setBusyId(null);
                                }
                              }}
                            >
                              Approve
                            </AdminButton>
                          ) : null}
                        </div>
                      ) : (
                        "—"
                      )}
                    </td>
                  ) : null}
                  <td className="px-4 py-3 text-zinc-500">
                    {u.created_at?.slice(0, 10)}
                  </td>
                  <td
                    className="px-4 py-3"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <div className="flex items-center gap-2">
                      {isCreators ? (
                        <AdminIconAction
                          label="View details"
                          tone="view"
                          href={adminUserPath(u.id, "activity")}
                        >
                          <Eye size={16} />
                        </AdminIconAction>
                      ) : (
                        <AdminIconAction
                          label="View details"
                          tone="view"
                          href={adminUserPath(u.id, "activity")}
                        >
                          <Eye size={16} />
                        </AdminIconAction>
                      )}
                      {u.is_active ? (
                        <AdminIconAction
                          label="Disable"
                          tone="secondary"
                          disabled={busyId === u.id}
                          onClick={() => setDisabling(u)}
                        >
                          <Ban size={16} />
                        </AdminIconAction>
                      ) : (
                        <AdminIconAction
                          label="Enable"
                          tone="success"
                          disabled={busyId === u.id}
                          onClick={() => setActive(u, true)}
                        >
                          <CheckCircle2 size={16} />
                        </AdminIconAction>
                      )}
                      {u.roles?.some((r) => r.name === "admin") ? null : (
                        <AdminIconAction
                          label="Delete"
                          tone="danger"
                          disabled={busyId === u.id}
                          onClick={() => {
                            setDeleteBlockers([]);
                            setDeleting(u);
                          }}
                        >
                          <Trash2 size={16} />
                        </AdminIconAction>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </AdminTableWrap>
      </div>

      {lastPage > 1 ? (
        <div className="mt-6 flex items-center gap-3">
          <AdminButton
            variant="secondary"
            disabled={page <= 1}
            onClick={() => setPage((p) => p - 1)}
          >
            Prev
          </AdminButton>
          <span className="text-sm text-zinc-500">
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
      </div>

      {isCreators && view !== "list" ? (
        <div className="mt-6">
          <ClickGeoPanel
            role="creator"
            view={view === "countries" ? "countries" : "users"}
            onOpenUsers={() => setView("clicks")}
          />
        </div>
      ) : null}

      <AdminDetailDrawer open={!!detail} onClose={() => setDetail(null)}>
        {detail?.kind === "partner" ? (
          <AdminPartnerDetail
            userId={detail.id}
            onOpenCampaign={(id) => setDetail({ kind: "campaign", id })}
            onChanged={load}
          />
        ) : null}
        {detail?.kind === "campaign" ? (
          <AdminCampaignDetail
            programId={detail.id}
            onOpenBrand={(id) => setDetail({ kind: "partner", id })}
            onChanged={load}
          />
        ) : null}
      </AdminDetailDrawer>
      {disabling ? (
        <DisableAccountModal
          target={disabling}
          onClose={() => setDisabling(null)}
          onDone={load}
        />
      ) : null}
      {deleting ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Delete account"
        >
          <button
            type="button"
            aria-label="Close"
            className="absolute inset-0 bg-black/70"
            onClick={closeDelete}
          />
          <div className="relative w-full max-w-md rounded-xl border border-zinc-700 bg-zinc-900 p-5 shadow-2xl">
            <h2 className="text-lg font-bold text-zinc-100">Delete this account?</h2>
            <p className="mt-2 text-sm text-zinc-400">
              <span className="font-semibold text-zinc-200">{deleting.name}</span> ({deleting.email})
              will be signed out everywhere and their personal data removed. Earnings and payout
              history are kept. This cannot be undone.
            </p>
            {deleteBlockers.length > 0 ? (
              <div className="mt-4 space-y-2">
                <AdminAlert tone="warn">This account has open items:</AdminAlert>
                <ul className="list-disc space-y-1 pl-5 text-sm text-amber-100">
                  {deleteBlockers.map((b) => (
                    <li key={b}>{b}</li>
                  ))}
                </ul>
              </div>
            ) : null}
            <div className="mt-5 flex flex-wrap justify-end gap-2">
              <AdminButton variant="secondary" disabled={deleteBusy} onClick={closeDelete}>
                Cancel
              </AdminButton>
              <AdminButton
                variant="danger"
                disabled={deleteBusy}
                onClick={() => void confirmDelete(deleteBlockers.length > 0)}
              >
                {deleteBusy
                  ? "Deleting…"
                  : deleteBlockers.length > 0
                    ? "Delete anyway"
                    : "Delete account"}
              </AdminButton>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
