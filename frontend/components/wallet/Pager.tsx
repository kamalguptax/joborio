"use client";

import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

/** Wallet lists never show more than this many rows at once. */
export const WALLET_PAGE_SIZE = 10;

/** Client-side paging for the short lists the wallet already loaded. */
export function usePaged<T>(rows: T[], perPage: number = WALLET_PAGE_SIZE) {
  const [page, setPage] = useState(1);
  const total = rows.length;
  const lastPage = Math.max(1, Math.ceil(total / perPage));

  // Rows can shrink (cancel / refresh): never sit on a page that no longer exists.
  useEffect(() => {
    if (page > lastPage) setPage(lastPage);
  }, [page, lastPage]);

  const current = Math.min(page, lastPage);
  const start = (current - 1) * perPage;

  return {
    rows: rows.slice(start, start + perPage),
    page: current,
    lastPage,
    total,
    perPage,
    setPage,
  };
}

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

export default function Pager({
  page,
  lastPage,
  total,
  perPage,
  onPage,
  label = "Pages",
}: {
  page: number;
  lastPage: number;
  total: number;
  perPage: number;
  onPage: (n: number) => void;
  label?: string;
}) {
  if (lastPage <= 1) return null;
  const from = (page - 1) * perPage + 1;
  const to = Math.min(total, page * perPage);

  return (
    <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
      <span className="text-xs text-slate-500">
        Showing <span className="font-semibold text-[#2a4570]">{from}–{to}</span> of{" "}
        <span className="font-semibold text-[#2a4570]">{total}</span>
      </span>
      <nav aria-label={label} className="flex items-center gap-1">
        <button
          type="button"
          onClick={() => onPage(Math.max(1, page - 1))}
          disabled={page <= 1}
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
              onClick={() => onPage(n)}
              aria-current={n === page ? "page" : undefined}
              className={`h-8 min-w-8 rounded-full px-2 text-sm font-semibold transition ${
                n === page ? "bg-[#2a4570] text-white" : "text-[#2a4570] hover:bg-slate-100"
              }`}
            >
              {n}
            </button>
          ),
        )}
        <button
          type="button"
          onClick={() => onPage(Math.min(lastPage, page + 1))}
          disabled={page >= lastPage}
          aria-label="Next page"
          className="flex h-8 w-8 items-center justify-center rounded-full border border-slate-200 text-[#2a4570] transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
        >
          <ChevronRight size={16} aria-hidden="true" />
        </button>
      </nav>
    </div>
  );
}
