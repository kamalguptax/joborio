/** Client-side CSV / Excel export for admin tables (no extra npm deps). */

export type ExportColumn<T> = {
  key: string;
  label: string;
  value: (row: T) => string | number | boolean | null | undefined;
};

function cellText(value: string | number | boolean | null | undefined): string {
  if (value == null) return "";
  if (typeof value === "boolean") return value ? "yes" : "no";
  return String(value);
}

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

function stamp(): string {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}`;
}

function escapeCsv(value: string): string {
  if (/[",\n\r]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function exportRowsToCsv<T>(
  filenameBase: string,
  columns: ExportColumn<T>[],
  rows: T[],
): void {
  const header = columns.map((c) => escapeCsv(c.label)).join(",");
  const body = rows
    .map((row) =>
      columns.map((c) => escapeCsv(cellText(c.value(row)))).join(","),
    )
    .join("\r\n");
  // BOM so Excel opens UTF-8 correctly
  const csv = `\uFEFF${header}\r\n${body}`;
  downloadBlob(
    new Blob([csv], { type: "text/csv;charset=utf-8" }),
    `${filenameBase}-${stamp()}.csv`,
  );
}

/** SpreadsheetML .xls — opens in Excel / Google Sheets without xlsx deps. */
export function exportRowsToExcel<T>(
  filenameBase: string,
  columns: ExportColumn<T>[],
  rows: T[],
): void {
  const headerCells = columns
    .map(
      (c) =>
        `<Cell><Data ss:Type="String">${escapeXml(c.label)}</Data></Cell>`,
    )
    .join("");
  const dataRows = rows
    .map((row) => {
      const cells = columns
        .map((c) => {
          const raw = c.value(row);
          if (typeof raw === "number" && Number.isFinite(raw)) {
            return `<Cell><Data ss:Type="Number">${raw}</Data></Cell>`;
          }
          return `<Cell><Data ss:Type="String">${escapeXml(cellText(raw))}</Data></Cell>`;
        })
        .join("");
      return `<Row>${cells}</Row>`;
    })
    .join("");

  const xml = `<?xml version="1.0"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"
 xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
 <Worksheet ss:Name="Export">
  <Table>
   <Row>${headerCells}</Row>
   ${dataRows}
  </Table>
 </Worksheet>
</Workbook>`;

  downloadBlob(
    new Blob([xml], { type: "application/vnd.ms-excel" }),
    `${filenameBase}-${stamp()}.xls`,
  );
}
