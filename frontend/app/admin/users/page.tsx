"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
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
  AdminInput,
  AdminSelect,
  AdminAlert,
  AdminTableWrap,
} from "@/components/admin/admin-ui";
import { adminUserPath } from "@/lib/staticExport";
import AdminDetailDrawer from "@/components/admin/AdminDetailDrawer";
import AdminPartnerDetail from "@/components/admin/details/AdminPartnerDetail";
import AdminCampaignDetail from "@/components/admin/details/AdminCampaignDetail";

type ActiveFilter = "" | "1" | "0";
type DirectoryMode = "creators" | "staff";
type Detail =
  | { kind: "partner"; id: number }
  | { kind: "campaign"; id: number }
  | null;

const STAFF_ROLES = ["admin", "sub_admin"] as const;

function formatRoleLabel(name: string): string {
  if (name === "sub_admin") return "sub-admin";
  return name;
}

export default function AdminUsersPage() {
  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [search, setSearch] = useState("");
  const [mode, setMode] = useState<DirectoryMode>("staff");
  const [role, setRole] = useState("admin");
  const [approval, setApproval] = useState("");
  const [activeFilter, setActiveFilter] = useState<ActiveFilter>("");
  const [filtersReady, setFiltersReady] = useState(false);
  const [page, setPage] = useState(1);
  const [lastPage, setLastPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [selected, setSelected] = useState<number[]>([]);
  const [perPage, setPerPage] = useState(25);
  const [detail, setDetail] = useState<Detail>(null);
  // Delete confirmation: blockers is filled when the server says the account has open items.
  const [deleting, setDeleting] = useState<AdminUserRow | null>(null);
  const [deleteBlockers, setDeleteBlockers] = useState<string[]>([]);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const isCreators = mode === "creators";

  const pendingOnPage = useMemo(
    () =>
      users.filter(
        (u) =>
          u.creator &&
          (u.creator.approval_status ?? "pending") !== "approved" &&
          (u.creator.approval_status ?? "pending") !== "rejected",
      ),
    [users],
  );

  const selectablePendingIds = useMemo(
    () => pendingOnPage.map((u) => u.id),
    [pendingOnPage],
  );

  const load = () => {
    setError(null);
    adminListUsers({
      search: search || undefined,
      ...(isCreators
        ? { role: "creator" }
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
      approvalParam === "approved" ||
      approvalParam === "rejected";

    if (wantsCreators) {
      setMode("creators");
      setRole("creator");
      if (
        approvalParam === "pending" ||
        approvalParam === "approved" ||
        approvalParam === "rejected"
      ) {
        setApproval(approvalParam);
      }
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
  }, [page, mode, approval, activeFilter, perPage, filtersReady]);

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
    setApproval("");
    setPerPage(100);
    setPage(1);
    const url = new URL(window.location.href);
    url.searchParams.set("active", "1");
    url.searchParams.delete("approval");
    window.history.replaceState({}, "", `${url.pathname}${url.search}`);
  };

  const showPendingCreators = () => {
    setMode("creators");
    setRole("creator");
    setApproval("pending");
    setActiveFilter("");
    setPerPage(100);
    setPage(1);
    const url = new URL(window.location.href);
    url.searchParams.set("role", "creator");
    url.searchParams.set("approval", "pending");
    url.searchParams.delete("roles");
    url.searchParams.delete("active");
    window.history.replaceState({}, "", `${url.pathname}${url.search}`);
  };

  const bulkApprove = async () => {
    const ids =
      selected.length > 0
        ? selected
        : selectablePendingIds;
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

  return (
    <>
      <AdminPageHeader
        title={isCreators ? "Creators" : "Users"}
        description={
          isCreators
            ? "Creator accounts only. Click a row for profile, KPIs, campaigns, and approval actions."
            : "Admin and sub-admin accounts only. Click a row for profile and access actions."
        }
      />

      <div className="mt-6 flex flex-wrap gap-2">
        <AdminButton variant="primary" onClick={showFullActives}>
          Show all actives
        </AdminButton>
        {isCreators ? (
          <AdminButton variant="secondary" onClick={showPendingCreators}>
            Pending creators
          </AdminButton>
        ) : null}
        {isCreators &&
          (approval === "pending" || selectablePendingIds.length > 0) && (
          <AdminButton
            variant="primary"
            disabled={bulkBusy}
            onClick={bulkApprove}
          >
            {bulkBusy
              ? "Approving…"
              : `Bulk approve${selected.length ? ` (${selected.length})` : pendingOnPage.length ? ` (${pendingOnPage.length})` : ""}`}
          </AdminButton>
        )}
      </div>

      <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
        <AdminInput
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search name or email…"
          className="flex-1"
        />
        <AdminSelect value={isCreators ? "creator" : "staff"} disabled>
          {isCreators ? (
            <option value="creator">Creator</option>
          ) : (
            <option value="staff">Admin & sub-admin</option>
          )}
        </AdminSelect>
        <AdminSelect
          value={activeFilter}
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
            value={approval}
            onChange={(e) => {
              setApproval(e.target.value);
              setPage(1);
            }}
          >
            <option value="">All approvals</option>
            <option value="pending">Pending approval</option>
            <option value="approved">Approved</option>
            <option value="rejected">Rejected</option>
          </AdminSelect>
        ) : null}
        <AdminButton
          variant="primary"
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

      <div className="mt-6">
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
              <th className="px-4 py-2.5 font-semibold">User</th>
              <th className="px-4 py-2.5 font-semibold">Roles</th>
              <th className="px-4 py-2.5 font-semibold">Profile</th>
              <th className="px-4 py-2.5 font-semibold">Status</th>
              <th className="px-4 py-2.5 font-semibold">Approval</th>
              <th className="px-4 py-2.5 font-semibold">Joined</th>
              <th className="px-4 py-2.5 font-semibold">Actions</th>
            </tr>
          </thead>
          <tbody>
            {users.map((u) => {
              const isPending =
                !!u.creator &&
                (u.creator.approval_status ?? "pending") !== "approved" &&
                (u.creator.approval_status ?? "pending") !== "rejected";
              return (
                <tr
                  key={u.id}
                  className="cursor-pointer border-t border-zinc-800 hover:bg-[#0b131d]"
                  onClick={() => setDetail({ kind: "partner", id: u.id })}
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
                  <td className="px-4 py-3">
                    <button
                      type="button"
                      className="text-left font-semibold text-[#8bb7ec] hover:underline"
                      onClick={(e) => {
                        e.stopPropagation();
                        setDetail({ kind: "partner", id: u.id });
                      }}
                    >
                      {u.name}
                    </button>
                    <div className="text-xs text-zinc-500">{u.email}</div>
                  </td>
                  <td className="px-4 py-3">
                    {isCreators
                      ? "creator"
                      : (u.roles ?? [])
                          .map((r) => r.name)
                          .filter((name) =>
                            STAFF_ROLES.includes(
                              name as (typeof STAFF_ROLES)[number],
                            ),
                          )
                          .map(formatRoleLabel)
                          .join(", ") || "—"}
                  </td>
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
                  <td
                    className="px-4 py-3"
                    onClick={(e) => e.stopPropagation()}
                  >
                    {u.creator ? (
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={
                            u.creator.approval_status === "approved"
                              ? "text-emerald-400"
                              : u.creator.approval_status === "rejected"
                                ? "text-red-400"
                                : "text-amber-300"
                          }
                        >
                          {u.creator.approval_status ?? "pending"}
                        </span>
                        {u.creator.approval_status !== "approved" ? (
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
                  <td className="px-4 py-3 text-zinc-500">
                    {u.created_at?.slice(0, 10)}
                  </td>
                  <td
                    className="px-4 py-3"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <div className="flex flex-wrap gap-2 text-xs font-semibold">
                      {u.is_active ? (
                        <AdminButton
                          variant="secondary"
                          disabled={busyId === u.id}
                          onClick={() => setActive(u, false)}
                        >
                          Disable
                        </AdminButton>
                      ) : (
                        <AdminButton
                          variant="primary"
                          disabled={busyId === u.id}
                          onClick={() => setActive(u, true)}
                        >
                          Enable
                        </AdminButton>
                      )}
                      {u.roles?.some((r) => r.name === "admin") ? null : (
                        <AdminButton
                          variant="danger"
                          disabled={busyId === u.id}
                          onClick={() => {
                            setDeleteBlockers([]);
                            setDeleting(u);
                          }}
                        >
                          Delete
                        </AdminButton>
                      )}
                      <button
                        type="button"
                        className="self-center text-[#8bb7ec] hover:underline"
                        onClick={() => setDetail({ kind: "partner", id: u.id })}
                      >
                        Detail
                      </button>
                      <Link
                        href={adminUserPath(u.id, "activity")}
                        className="self-center text-emerald-400 hover:text-emerald-300"
                      >
                        Full page
                      </Link>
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
