"use client";

import { useEffect, useState } from "react";
import {
  adminListUsers,
  type AdminUserRow,
} from "@/lib/api/admin";
import {
  AdminAlert,
  AdminButton,
  AdminInput,
  AdminPageHeader,
  AdminTableWrap,
} from "@/components/admin/admin-ui";
import AdminDetailDrawer, {
  AdminPill,
} from "@/components/admin/AdminDetailDrawer";
import AdminPartnerDetail from "@/components/admin/details/AdminPartnerDetail";
import AdminCampaignDetail from "@/components/admin/details/AdminCampaignDetail";

type Detail =
  | { kind: "partner"; id: number }
  | { kind: "campaign"; id: number }
  | null;

export default function AdminBrandsPage() {
  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [lastPage, setLastPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [detail, setDetail] = useState<Detail>(null);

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

  return (
    <>
      <AdminPageHeader
        title="Brands"
        description="Click a brand for profile, campaigns, results and approval — Control Room style."
      />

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

      <p className="mt-4 text-sm text-[#626875]">{total} brands</p>

      <div className="mt-3">
        <AdminTableWrap>
          <thead className="border-b border-[#1e2128] text-[10.5px] uppercase tracking-[0.06em] text-[#9096a1]">
            <tr>
              <th className="px-3 py-2 text-left font-medium">Brand ID</th>
              <th className="px-3 py-2 text-left font-medium">Company</th>
              <th className="px-3 py-2 text-left font-medium">Contact</th>
              <th className="px-3 py-2 text-left font-medium">Status</th>
              <th className="px-3 py-2 text-left font-medium">Joined</th>
            </tr>
          </thead>
          <tbody>
            {users.map((u) => (
              <tr
                key={u.id}
                className="cursor-pointer border-t border-[#1e2128] hover:bg-[#111317]"
                onClick={() => setDetail({ kind: "partner", id: u.id })}
              >
                <td className="px-3 py-2.5 font-mono text-[12px] text-[#9096a1]">
                  {u.public_code || `BR-${u.id}`}
                </td>
                <td className="px-3 py-2.5 font-semibold text-[#ecedef]">
                  {u.employer?.company_name || u.name}
                </td>
                <td className="px-3 py-2.5 text-[13px] text-[#9096a1]">
                  {u.email}
                </td>
                <td className="px-3 py-2.5">
                  <AdminPill status={u.is_active ? "active" : "pending"} />
                </td>
                <td className="px-3 py-2.5 font-mono text-[12px] text-[#626875]">
                  {u.created_at?.slice(0, 10)}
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
          <span className="text-sm text-[#626875]">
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
    </>
  );
}
