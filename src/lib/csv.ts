export type CsvCellValue = string | number | boolean | Date | null | undefined;

export interface CsvColumn<T> {
  header: string;
  accessor: (row: T) => CsvCellValue;
}

const FORMULA_PREFIX_RE = /^[=+\-@\t\r]/;

/**
 * Formats and escapes a single CSV cell according to RFC 4180 with
 * spreadsheet formula-injection neutralization for untrusted string values.
 */
function formatCsvCell(value: CsvCellValue): string {
  if (value === null || value === undefined) return "";

  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? "" : value.toISOString();
  }

  if (typeof value === "number" || typeof value === "boolean") {
    return String(value);
  }

  let str = String(value);
  if (FORMULA_PREFIX_RE.test(str)) {
    str = `'${str}`;
  }

  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/** Builds a UTF-8 BOM-prefixed CSV string from typed rows and column definitions. */
export function buildCsvContent<T>(
  rows: readonly T[],
  columns: readonly CsvColumn<T>[]
): string {
  const headerLine = columns.map((col) => formatCsvCell(col.header)).join(",");
  const dataLines = rows.map((row) =>
    columns.map((col) => formatCsvCell(col.accessor(row))).join(",")
  );
  return `\uFEFF${[headerLine, ...dataLines].join("\r\n")}`;
}

/** Triggers a browser CSV file download with a dated filename. */
export function downloadCsvFile<T>(
  filenamePrefix: string,
  rows: readonly T[],
  columns: readonly CsvColumn<T>[]
): void {
  const csvContent = buildCsvContent(rows, columns);
  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);

  const dateStamp = new Date().toISOString().slice(0, 10);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `${filenamePrefix}-${dateStamp}.csv`;
  anchor.style.display = "none";
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);

  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

