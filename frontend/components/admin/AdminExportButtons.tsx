"use client";

import { toast } from "@/components/ui/Toast";
import {
  exportRowsToCsv,
  exportRowsToExcel,
  type ExportColumn,
} from "@/lib/admin/tableExport";

export default function AdminExportButtons<T>({
  filename,
  columns,
  rows,
  disabled,
  label = "Export",
}: {
  filename: string;
  columns: ExportColumn<T>[];
  rows: T[];
  disabled?: boolean;
  label?: string;
}) {
  const empty = disabled || rows.length === 0;

  const run = (format: "csv" | "excel") => {
    if (empty) {
      toast.error("Nothing to export on this page.");
      return;
    }
    try {
      if (format === "csv") exportRowsToCsv(filename, columns, rows);
      else exportRowsToExcel(filename, columns, rows);
      toast.success(
        format === "csv" ? "CSV download started." : "Excel download started.",
      );
    } catch {
      toast.error("Could not export the file.");
    }
  };

  return (
    <div className="flex flex-wrap gap-2">
      <button
        type="button"
        disabled={empty}
        onClick={() => run("csv")}
        className="rounded-lg border border-white/20 px-3 py-2 text-sm font-semibold text-slate-200 disabled:opacity-40"
        title={`${label} as CSV`}
      >
        Download CSV
      </button>
      <button
        type="button"
        disabled={empty}
        onClick={() => run("excel")}
        className="rounded-lg border border-emerald-400/40 bg-emerald-500/10 px-3 py-2 text-sm font-semibold text-emerald-300 disabled:opacity-40"
        title={`${label} as Excel`}
      >
        Download Excel
      </button>
    </div>
  );
}
