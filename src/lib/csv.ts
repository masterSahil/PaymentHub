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

function triggerCsvDownload(filenamePrefix: string, csvContent: string): void {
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

/** Triggers a browser CSV file download with a dated filename. */
export function downloadCsvFile<T>(
  filenamePrefix: string,
  rows: readonly T[],
  columns: readonly CsvColumn<T>[]
): void {
  const csvContent = buildCsvContent(rows, columns);
  triggerCsvDownload(filenamePrefix, csvContent);
}

/** Triggers a browser CSV file download from raw matrix rows (useful for multi-section reports). */
export function downloadRawCsvRows(
  filenamePrefix: string,
  rows: readonly (readonly CsvCellValue[])[]
): void {
  const lines = rows.map((row) => row.map((cell) => formatCsvCell(cell)).join(","));
  const csvContent = `\uFEFF${lines.join("\r\n")}`;
  triggerCsvDownload(filenamePrefix, csvContent);
}

/**
 * Parses RFC 4180 CSV text (supporting quoted fields, escaped quotes,
 * CRLF/LF line endings, and UTF-8 BOM) into a 2D array of trimmed rows.
 */
export function parseCsvText(rawText: string): string[][] {
  const text = rawText.replace(/^\uFEFF/, "");
  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentCell = "";
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];

    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          currentCell += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        currentCell += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      currentRow.push(currentCell);
      currentCell = "";
    } else if (ch === "\r") {
      if (text[i + 1] === "\n") i += 1;
      currentRow.push(currentCell);
      rows.push(currentRow);
      currentRow = [];
      currentCell = "";
    } else if (ch === "\n") {
      currentRow.push(currentCell);
      rows.push(currentRow);
      currentRow = [];
      currentCell = "";
    } else {
      currentCell += ch;
    }
  }

  if (currentCell.length > 0 || currentRow.length > 0) {
    currentRow.push(currentCell);
    rows.push(currentRow);
  }

  return rows.filter((row) => row.some((cell) => cell.trim().length > 0));
}

