"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Download, Loader2, Search, X } from "lucide-react";
import { toast } from "@/components/ui/Toast";
import StatusBadge from "@/components/wallet/StatusBadge";
import {
  fetchWalletStatement,
  type AccountWallet,
  type WalletStatementPage,
  type WalletStatementQuery,
  type WalletStatementRow,
} from "@/lib/api/wallet";

/** Fixed page size: the statement always shows 10 rows at a time. */
const PER_PAGE = 10;

const control =
  "min-h-0 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-sm font-semibold text-[#2a4570] outline-none transition focus:border-purple-400 focus:ring-2 focus:ring-purple-500/10";

function money(n: number | null | undefined, maxFraction = 2) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
    maximumFractionDigits: maxFraction,
  }).format(Number(n) || 0);
}

function when(iso?: string | null) {
  if (!iso) return "—";
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "—" : d.toLocaleString();
}

function titleCase(s?: string | null) {
  return (s ?? "").replace(/_/g, " ").replace(/^\w/, (c) => c.toUpperCase());
}

/** Page numbers with gaps, e.g. 1 … 4 5 6 … 20 */
function pageList(current: number, last: number): Array<number | "gap"> {
  if (last <= 7) return Array.from({ length: last }, (_, i) => i + 1);
  const set = new Set([1, last, current, current - 1, current + 1]);
  const nums = [...set].filter((n) => n >= 1 && n <= last).sort((a, b) => a - b);
  const out: Array<number | "gap"> = [];
  nums.forEach((n, i) => {
    if (i > 0 && n - nums[i - 1] > 1) out.push("gap");
    out.push(n);
  });
  return out;
}

/** jsPDF's built-in fonts only cover basic Latin: keep the text printable. */
function pdfText(s: unknown) {
  return String(s ?? "")
    .replace(/[\u202f\u00a0]/g, " ")
    .replace(/[·•]/g, "-")
    .replace(/[−–—]/g, "-")
    .replace(/[^\x20-\x7E]/g, "");
}

type Filters = {
  q: string;
  from: string;
  to: string;
};

const EMPTY_FILTERS: Filters = { q: "", from: "", to: "" };

export default function WalletStatement({
  role,
  accountLabel,
  initialRows,
}: {
  role: AccountWallet["role"];
  /** Shown on the PDF, e.g. "Creator wallet". */
  accountLabel: string;
  /** Latest rows the wallet already loaded: shown while the first page loads. */
  initialRows?: WalletStatementRow[];
}) {
  const [filters, setFilters] = useState<Filters>(EMPTY_FILTERS);
  const [debouncedQ, setDebouncedQ] = useState("");
  const [page, setPage] = useState(1);
  const perPage = PER_PAGE;
  const [result, setResult] = useState<WalletStatementPage | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [pdfBusy, setPdfBusy] = useState(false);
  const reqId = useRef(0);

  // Search box: wait for the creator to stop typing.
  useEffect(() => {
    const t = setTimeout(() => setDebouncedQ(filters.q), 350);
    return () => clearTimeout(t);
  }, [filters.q]);

  const query = useMemo<WalletStatementQuery>(
    () => ({
      from: filters.from,
      to: filters.to,
      q: debouncedQ,
    }),
    [filters.from, filters.to, debouncedQ],
  );

  // Any filter change goes back to page 1.
  useEffect(() => {
    setPage(1);
  }, [query]);

  useEffect(() => {
    const id = ++reqId.current;
    setLoading(true);
    setFailed(false);
    fetchWalletStatement(role, { ...query, page, per_page: perPage })
      .then((res) => {
        if (id !== reqId.current) return;
        setResult(res);
        if (res.page !== page) setPage(res.page);
      })
      .catch(() => {
        if (id === reqId.current) setFailed(true);
      })
      .finally(() => {
        if (id === reqId.current) setLoading(false);
      });
  }, [role, query, page, perPage]);

  const hasFilters = !!filters.q || !!filters.from || !!filters.to;

  const rows: WalletStatementRow[] = result?.rows ?? (loading && !failed ? (initialRows ?? []).slice(0, perPage) : []);
  const total = result?.total ?? 0;
  const lastPage = result?.lastPage ?? 1;
  const shownFrom = total === 0 ? 0 : (page - 1) * perPage + 1;
  const shownTo = Math.min(total, page * perPage);

  const setFilter = <K extends keyof Filters>(key: K, value: Filters[K]) =>
    setFilters((f) => ({ ...f, [key]: value }));

  const downloadPdf = useCallback(async () => {
    if (pdfBusy) return;
    setPdfBusy(true);
    try {
      // Every row that matches the filters, not just the visible page.
      const full = await fetchWalletStatement(role, { ...query, all: true });
      if (full.rows.length === 0) {
        toast.error("No transactions to download for these filters.");
        return;
      }

      const [{ jsPDF }, { default: autoTable }] = await Promise.all([
        import("jspdf"),
        import("jspdf-autotable"),
      ]);

      const doc = new jsPDF({ unit: "mm", format: "a4" });
      const pageW = doc.internal.pageSize.getWidth();
      const margin = 14;

      doc.setFont("helvetica", "bold");
      doc.setFontSize(18);
      doc.setTextColor(42, 69, 112);
      doc.text("Transaction statement", margin, 18);

      doc.setFont("helvetica", "normal");
      doc.setFontSize(10);
      doc.setTextColor(100, 116, 139);
      doc.text(pdfText(accountLabel), margin, 24.5);
      doc.text(
        pdfText(`Generated ${new Date().toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" })}`),
        pageW - margin,
        24.5,
        { align: "right" },
      );

      const filterBits: string[] = [];
      if (filters.from || filters.to) {
        filterBits.push(`Dates: ${filters.from || "start"} to ${filters.to || "today"}`);
      }
      if (debouncedQ.trim()) filterBits.push(`Search: "${debouncedQ.trim()}"`);
      doc.text(pdfText(filterBits.length ? `Filters: ${filterBits.join("  |  ")}` : "Filters: none (all transactions)"), margin, 30.5);

      // Summary strip
      const boxY = 35;
      const boxW = (pageW - margin * 2 - 8) / 3;
      const boxes: Array<[string, string, [number, number, number]]> = [
        ["Total credits", `+${money(full.totals.credit_usd, 4)}`, [4, 120, 87]],
        ["Total debits", `-${money(full.totals.debit_usd, 4)}`, [190, 18, 60]],
        ["Transactions", String(full.totals.count), [42, 69, 112]],
      ];
      boxes.forEach(([label, value, color], i) => {
        const x = margin + i * (boxW + 4);
        doc.setDrawColor(226, 232, 240);
        doc.setFillColor(248, 250, 252);
        doc.roundedRect(x, boxY, boxW, 15, 2, 2, "FD");
        doc.setFontSize(8.5);
        doc.setFont("helvetica", "normal");
        doc.setTextColor(100, 116, 139);
        doc.text(label, x + 3.5, boxY + 5.5);
        doc.setFontSize(12);
        doc.setFont("helvetica", "bold");
        doc.setTextColor(color[0], color[1], color[2]);
        doc.text(pdfText(value), x + 3.5, boxY + 11.8);
      });

      const directions = full.rows.map((r) => r.direction);
      autoTable(doc, {
        startY: boxY + 21,
        margin: { left: margin, right: margin, bottom: 16 },
        head: [["Date", "Description", "Type", "Status", "Reference", "Amount"]],
        body: full.rows.map((r) => [
          pdfText(when(r.occurred_at)),
          pdfText(r.label),
          pdfText(titleCase(r.kind)),
          pdfText(titleCase(r.status) || "-"),
          pdfText(r.reference || "-"),
          pdfText(`${r.direction === "debit" ? "-" : "+"}${money(r.amount_usd, 4)}`),
        ]),
        theme: "striped",
        styles: { font: "helvetica", fontSize: 8.5, cellPadding: 2.2, textColor: [30, 41, 59], overflow: "linebreak" },
        headStyles: { fillColor: [42, 69, 112], textColor: 255, fontStyle: "bold" },
        alternateRowStyles: { fillColor: [248, 250, 252] },
        columnStyles: {
          0: { cellWidth: 36 },
          2: { cellWidth: 20 },
          3: { cellWidth: 22 },
          5: { halign: "right", fontStyle: "bold", cellWidth: 28 },
        },
        didParseCell: (d) => {
          if (d.section === "head" && d.column.index === 5) {
            d.cell.styles.halign = "right";
          }
          if (d.section === "body" && d.column.index === 5) {
            d.cell.styles.textColor =
              directions[d.row.index] === "debit" ? [190, 18, 60] : [4, 120, 87];
          }
        },
      });

      const pages = doc.getNumberOfPages();
      const pageH = doc.internal.pageSize.getHeight();
      for (let i = 1; i <= pages; i++) {
        doc.setPage(i);
        doc.setFont("helvetica", "normal");
        doc.setFontSize(8);
        doc.setTextColor(148, 163, 184);
        doc.text(`Page ${i} of ${pages}`, pageW - margin, pageH - 8, { align: "right" });
        doc.text("Computer-generated statement", margin, pageH - 8);
      }

      const day = new Date().toISOString().slice(0, 10);
      doc.save(`statement-${role}-${day}.pdf`);
      toast.success(`Statement downloaded (${full.rows.length} transaction${full.rows.length === 1 ? "" : "s"}).`);
    } catch {
      toast.error("Could not create the PDF. Please try again.");
    } finally {
      setPdfBusy(false);
    }
  }, [accountLabel, debouncedQ, filters.from, filters.to, pdfBusy, query, role]);

  const today = new Date().toISOString().slice(0, 10);

  return (
    <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold">Transaction statement</h2>
          <p className="mt-1 text-sm text-slate-500">
            Credits, settlements, and withdrawals on this account.
          </p>
        </div>
        <button
          type="button"
          onClick={downloadPdf}
          disabled={pdfBusy || (!loading && total === 0)}
          className="inline-flex items-center gap-2 rounded-full bg-[#2a4570] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#1f3556] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-purple-500 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {pdfBusy ? <Loader2 size={16} className="animate-spin" aria-hidden="true" /> : <Download size={16} aria-hidden="true" />}
          {pdfBusy ? "Preparing PDF…" : "Download PDF"}
        </button>
      </div>

      {/* Filters */}
      <div className="mt-5 flex flex-wrap items-center gap-2.5">
        <label className="relative min-w-[200px] flex-1 sm:max-w-xs">
          <span className="sr-only">Search transactions</span>
          <Search size={15} aria-hidden="true" className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={filters.q}
            onChange={(e) => setFilter("q", e.target.value)}
            placeholder="Search description or reference"
            className={`${control} w-full pl-9 font-medium`}
          />
        </label>
        <label className="flex items-center gap-1.5">
          <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">From</span>
          <input
            type="date"
            value={filters.from}
            max={filters.to || today}
            onChange={(e) => setFilter("from", e.target.value)}
            className={control}
          />
        </label>
        <label className="flex items-center gap-1.5">
          <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">To</span>
          <input
            type="date"
            value={filters.to}
            min={filters.from || undefined}
            max={today}
            onChange={(e) => setFilter("to", e.target.value)}
            className={control}
          />
        </label>
        {hasFilters ? (
          <button
            type="button"
            onClick={() => setFilters(EMPTY_FILTERS)}
            className="inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-sm font-semibold text-purple-700 transition hover:bg-purple-50"
          >
            <X size={14} aria-hidden="true" />
            Clear
          </button>
        ) : null}
      </div>

      {/* Summary of the filtered set */}
      {result && result.totals.count > 0 ? (
        <p className="mt-4 text-xs text-slate-500">
          {hasFilters ? "Matching: " : "All time: "}
          <span className="font-semibold text-emerald-700">+{money(result.totals.credit_usd, 4)}</span> in
          {" · "}
          <span className="font-semibold text-rose-700">−{money(result.totals.debit_usd, 4)}</span> out
          {" · "}
          {result.totals.count} transaction{result.totals.count === 1 ? "" : "s"}
        </p>
      ) : null}

      {/* List */}
      <div className={loading && result ? "opacity-60 transition-opacity" : "transition-opacity"} aria-busy={loading}>
        {failed ? (
          <p className="mt-4 text-sm text-rose-700">Could not load the statement. Please try again.</p>
        ) : rows.length === 0 && !loading ? (
          <p className="mt-4 text-sm text-slate-500">
            {hasFilters ? "No transactions match these filters." : "No transactions yet."}
          </p>
        ) : (
          <ul className="mt-3 divide-y divide-slate-100">
            {rows.map((row) => {
              // A cancelled / rejected withdrawal never left the wallet: show it muted.
              const voided = row.status === "cancelled" || row.status === "rejected";
              return (
                <li key={row.id} className="flex flex-wrap items-start justify-between gap-3 py-3 text-sm">
                  <div className="min-w-0">
                    <p className="font-semibold text-[#2a4570]">{row.label}</p>
                    <p className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                      <StatusBadge status={row.status} />
                      {row.reference ? <span>Ref {row.reference}</span> : null}
                    </p>
                  </div>
                  <div className="text-right">
                    <p
                      className={`font-bold tabular-nums ${
                        voided
                          ? "text-slate-400 line-through"
                          : row.direction === "debit"
                            ? "text-rose-700"
                            : "text-emerald-700"
                      }`}
                    >
                      {row.direction === "debit" ? "−" : "+"}
                      {money(row.amount_usd)}
                    </p>
                    <p className="text-xs text-slate-400">{when(row.occurred_at)}</p>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {/* Pagination */}
      {total > 0 ? (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
          <div className="flex items-center gap-3 text-xs text-slate-500">
            <span>
              Showing <span className="font-semibold text-[#2a4570]">{shownFrom}–{shownTo}</span> of{" "}
              <span className="font-semibold text-[#2a4570]">{total}</span>
            </span>
          </div>

          {lastPage > 1 ? (
            <nav aria-label="Statement pages" className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={page <= 1 || loading}
                aria-label="Previous page"
                className="flex h-8 w-8 items-center justify-center rounded-full border border-slate-200 text-[#2a4570] transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <ChevronLeft size={16} aria-hidden="true" />
              </button>
              {pageList(page, lastPage).map((n, i) =>
                n === "gap" ? (
                  <span key={`gap-${i}`} className="px-1 text-slate-400" aria-hidden="true">
                    …
                  </span>
                ) : (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setPage(n)}
                    disabled={loading}
                    aria-current={n === page ? "page" : undefined}
                    className={`h-8 min-w-8 rounded-full px-2 text-sm font-semibold transition ${
                      n === page
                        ? "bg-[#2a4570] text-white"
                        : "text-[#2a4570] hover:bg-slate-100"
                    }`}
                  >
                    {n}
                  </button>
                ),
              )}
              <button
                type="button"
                onClick={() => setPage((p) => Math.min(lastPage, p + 1))}
                disabled={page >= lastPage || loading}
                aria-label="Next page"
                className="flex h-8 w-8 items-center justify-center rounded-full border border-slate-200 text-[#2a4570] transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <ChevronRight size={16} aria-hidden="true" />
              </button>
            </nav>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
