"use client";

import { useEffect, useState } from "react";
import {
  adminLedger,
  type AdminLedgerOverview,
  type AdminLedgerRange,
  type AdminLedgerRow,
} from "@/lib/api/admin";
import {
  AdminAlert,
  AdminButton,
  AdminInput,
  AdminLinkButton,
  AdminPageHeader,
  AdminSelect,
  AdminStatCard,
  AdminTableWrap,
} from "@/components/admin/admin-ui";
import AdminExportButtons from "@/components/admin/AdminExportButtons";
import { adminPath } from "@/lib/adminNav";
import { formatMoney } from "@/lib/money";
import { PageSkeleton } from "@/components/ui/Skeleton";

const DATE_OPTIONS: Array<{ id: AdminLedgerRange; label: string }> = [
  { id: "today", label: "Today" },
  { id: "yesterday", label: "Yesterday" },
  { id: "week", label: "1 week" },
  { id: "month", label: "1 month" },
  { id: "all", label: "All time" },
  { id: "custom", label: "Custom" },
];

function stateClass(state: string): string {
  switch (state) {
    case "paid":
      return "text-emerald-400";
    case "payable":
    case "approved":
      return "text-[#aeabe8]";
    case "pending":
    case "held":
      return "text-amber-300";
    case "reversed":
      return "text-red-400";
    default:
      return "text-[#b4b2c6]";
  }
}

export default function AdminLedgerPage() {
  const [data, setData] = useState<AdminLedgerOverview | null>(null);
  const [items, setItems] = useState<AdminLedgerRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [state, setState] = useState("");
  const [range, setRange] = useState<AdminLedgerRange>("today");
  const [customFrom, setCustomFrom] = useState("");
  const [customTo, setCustomTo] = useState("");
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [lastPage, setLastPage] = useState(1);
  const [total, setTotal] = useState(0);

  const load = () => {
    setError(null);
    adminLedger({
      state: state || undefined,
      search: query || undefined,
      range,
      date_from: range === "custom" ? customFrom || undefined : undefined,
      date_to: range === "custom" ? customTo || undefined : undefined,
      page,
      per_page: 40,
    })
      .then(({ data: res, meta }) => {
        setData(res);
        setItems(res.items ?? []);
        setLastPage(Number(meta.last_page ?? 1));
        setTotal(Number(meta.total ?? res.items?.length ?? 0));
      })
      .catch(() => setError("Could not load the earning ledger."));
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, state, query, range, customFrom, customTo]);

  if (error && !data) {
    return <AdminAlert tone="error">{error}</AdminAlert>;
  }

  if (!data) {
    return <PageSkeleton />;
  }

  const t = data.totals;
  const periodLabel =
    data.filters?.label ??
    DATE_OPTIONS.find((o) => o.id === range)?.label ??
    "Today";

  return (
    <>
      <AdminPageHeader
        title="Earning ledger"
        description={`Row-level creator earnings: gross, platform fee, net, and payout state. Showing ${periodLabel}.`}
        actions={
          <>
            <AdminExportButtons
              filename="earning-ledger"
              columns={[
                { key: "id", label: "ID", value: (r) => r.id },
                {
                  key: "creator",
                  label: "Creator",
                  value: (r) =>
                    r.creator?.handle
                      ? `@${r.creator.handle}`
                      : r.creator?.name || "",
                },
                {
                  key: "type",
                  label: "Type",
                  value: (r) => r.earning_type ?? "",
                },
                { key: "state", label: "State", value: (r) => r.state ?? "" },
                {
                  key: "gross",
                  label: "Gross USD",
                  value: (r) => Number(r.gross_usd ?? 0),
                },
                {
                  key: "fee",
                  label: "Fee USD",
                  value: (r) => Number(r.platform_fee_usd ?? 0),
                },
                {
                  key: "net",
                  label: "Net USD",
                  value: (r) => Number(r.net_usd ?? 0),
                },
                {
                  key: "created",
                  label: "Created",
                  value: (r) => r.created_at ?? "",
                },
              ]}
              rows={items}
            />
            <AdminLinkButton href={adminPath("/admin/campaign-earnings")}>
              Campaign earnings
            </AdminLinkButton>
            <AdminLinkButton href={adminPath("/admin/payouts")} variant="primary">
              Payouts
            </AdminLinkButton>
          </>
        }
      />

      <div className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7">
        <AdminStatCard label="Rows" value={t.count} />
        <AdminStatCard label="Gross" value={formatMoney(t.gross_usd)} />
        <AdminStatCard
          label="Platform fee"
          value={formatMoney(t.platform_fee_usd)}
        />
        <AdminStatCard label="Creator net" value={formatMoney(t.net_usd)} />
        <AdminStatCard label="Pending" value={formatMoney(t.pending_usd)} />
        <AdminStatCard label="Payable" value={formatMoney(t.payable_usd)} />
        <AdminStatCard
          label="Paid"
          value={formatMoney(t.paid_usd)}
          href={adminPath("/admin/payouts")}
        />
      </div>

      <form
        className="mt-6 flex flex-wrap items-end justify-end gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          setPage(1);
          setQuery(search.trim());
        }}
      >
        <div className="min-w-[220px] flex-1">
          <AdminInput
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search creator handle, name, email…"
          />
        </div>
        <label className="flex min-w-[9rem] flex-col gap-1">
          <span className="text-[11.5px] font-medium uppercase tracking-wide text-[#8e8ca3]">
            Date
          </span>
          <AdminSelect
            value={range}
            onChange={(e) => {
              const next = e.target.value as AdminLedgerRange;
              if (next === "custom" && (!customFrom || !customTo)) {
                const to = new Date();
                const from = new Date();
                from.setDate(from.getDate() - 29);
                const iso = (d: Date) => d.toISOString().slice(0, 10);
                setCustomFrom(iso(from));
                setCustomTo(iso(to));
              }
              setRange(next);
              setPage(1);
            }}
            className="w-auto min-w-[9rem]"
            aria-label="Date range"
          >
            {DATE_OPTIONS.map((opt) => (
              <option key={opt.id} value={opt.id}>
                {opt.label}
              </option>
            ))}
          </AdminSelect>
        </label>
        {range === "custom" ? (
          <>
            <label className="flex flex-col gap-1">
              <span className="text-[11.5px] font-medium uppercase tracking-wide text-[#8e8ca3]">
                From
              </span>
              <input
                type="date"
                value={customFrom}
                onChange={(e) => {
                  setCustomFrom(e.target.value);
                  setPage(1);
                }}
                className="rounded-[10px] border border-[#34324a] bg-[#0f0e16] px-3 py-2.5 text-sm text-[#f4f3fa]"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-[11.5px] font-medium uppercase tracking-wide text-[#8e8ca3]">
                To
              </span>
              <input
                type="date"
                value={customTo}
                onChange={(e) => {
                  setCustomTo(e.target.value);
                  setPage(1);
                }}
                className="rounded-[10px] border border-[#34324a] bg-[#0f0e16] px-3 py-2.5 text-sm text-[#f4f3fa]"
              />
            </label>
          </>
        ) : null}
        <label className="flex min-w-[9rem] flex-col gap-1">
          <span className="text-[11.5px] font-medium uppercase tracking-wide text-[#8e8ca3]">
            State
          </span>
          <AdminSelect
            value={state}
            onChange={(e) => {
              setState(e.target.value);
              setPage(1);
            }}
            className="w-auto min-w-[9rem]"
          >
            <option value="">All states</option>
            <option value="pending">Pending</option>
            <option value="approved">Approved</option>
            <option value="payable">Payable</option>
            <option value="paid">Paid</option>
            <option value="held">Held</option>
            <option value="reversed">Reversed</option>
          </AdminSelect>
        </label>
        <AdminButton type="submit" variant="secondary">
          Search
        </AdminButton>
      </form>

      {error ? (
        <div className="mt-4">
          <AdminAlert tone="error">{error}</AdminAlert>
        </div>
      ) : null}

      <p className="mt-4 text-sm text-[#8e8ca3]">
        Showing {items.length} of {total} ledger row{total === 1 ? "" : "s"}
        {periodLabel ? ` · ${periodLabel}` : ""}
      </p>

      <div className="mt-3">
        <AdminTableWrap>
          <thead className="border-b border-[#2a2839] text-[10.5px] uppercase tracking-[0.06em] text-[#b4b2c6]">
            <tr>
              <th className="px-3 py-2 text-left font-medium">ID</th>
              <th className="px-3 py-2 text-left font-medium">Creator</th>
              <th className="px-3 py-2 text-left font-medium">Type</th>
              <th className="px-3 py-2 text-left font-medium">Listing</th>
              <th className="px-3 py-2 text-left font-medium">Gross</th>
              <th className="px-3 py-2 text-left font-medium">Fee</th>
              <th className="px-3 py-2 text-left font-medium">Net</th>
              <th className="px-3 py-2 text-left font-medium">State</th>
              <th className="px-3 py-2 text-left font-medium">Created</th>
            </tr>
          </thead>
          <tbody>
            {items.length === 0 ? (
              <tr>
                <td
                  colSpan={9}
                  className="px-3 py-8 text-center text-sm text-[#8e8ca3]"
                >
                  No ledger rows for this filter.
                </td>
              </tr>
            ) : (
              items.map((row) => (
                <tr
                  key={row.id}
                  className="border-t border-[#2a2839] hover:bg-[#1c1b27]"
                >
                  <td className="px-3 py-2.5 font-mono text-[12px] text-[#8e8ca3]">
                    #{row.id}
                  </td>
                  <td className="px-3 py-2.5">
                    <div className="font-semibold text-[#f4f3fa]">
                      {row.creator?.handle
                        ? `@${row.creator.handle}`
                        : row.creator?.name || "—"}
                    </div>
                    <div className="text-[12px] text-[#8e8ca3]">
                      {row.creator?.email || ""}
                    </div>
                  </td>
                  <td className="px-3 py-2.5 uppercase text-[12px] text-[#b4b2c6]">
                    {row.earning_type || "—"}
                  </td>
                  <td className="px-3 py-2.5 text-[13px] text-[#b4b2c6]">
                    {row.listing?.title || "—"}
                    {row.listing?.company_name ? (
                      <span className="block text-[11px] text-[#8e8ca3]">
                        {row.listing.company_name}
                      </span>
                    ) : null}
                  </td>
                  <td className="px-3 py-2.5 font-mono text-[13px] text-[#f4f3fa]">
                    {formatMoney(row.gross_usd)}
                  </td>
                  <td className="px-3 py-2.5 font-mono text-[13px] text-amber-300/90">
                    {formatMoney(row.platform_fee_usd)}
                  </td>
                  <td className="px-3 py-2.5 font-mono text-[13px] font-semibold text-[#aeabe8]">
                    {formatMoney(row.net_usd)}
                  </td>
                  <td className={`px-3 py-2.5 text-[13px] font-medium ${stateClass(row.state)}`}>
                    {row.state}
                  </td>
                  <td className="px-3 py-2.5 font-mono text-[12px] text-[#8e8ca3]">
                    {row.created_at?.slice(0, 10) || "—"}
                  </td>
                </tr>
              ))
            )}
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
    </>
  );
}
