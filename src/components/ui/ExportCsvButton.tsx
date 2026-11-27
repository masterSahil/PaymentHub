"use client";

import React, { useState } from "react";
import { Download, Loader2 } from "lucide-react";
import { getErrorMessage } from "@/lib/utils";

interface ExportCsvButtonProps {
  onExport: () => Promise<void>;
  disabled?: boolean;
  label?: string;
  title?: string;
  onError?: (message: string) => void;
}

/** Reusable top-right CSV export button with built-in loading and error handling. */
export default function ExportCsvButton({
  onExport,
  disabled = false,
  label = "Export CSV",
  title,
  onError,
}: ExportCsvButtonProps) {
  const [exporting, setExporting] = useState(false);

  const handleClick = async () => {
    if (disabled || exporting) return;
    setExporting(true);
    try {
      await onExport();
    } catch (err: unknown) {
      onError?.(getErrorMessage(err, "Failed to export CSV file."));
    } finally {
      setExporting(false);
    }
  };

  const isDisabled = disabled || exporting;

  return (
    <button
      type="button"
      disabled={isDisabled}
      onClick={() => void handleClick()}
      title={title ?? (disabled ? "No records to export" : "Export matching records to CSV")}
      className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 hover:border-slate-300 text-sm font-semibold text-slate-700 shadow-2xs transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed shrink-0"
    >
      {exporting ? (
        <Loader2 className="w-4 h-4 animate-spin text-blue-600" />
      ) : (
        <Download className="w-4 h-4 text-slate-500" />
      )}
      <span>{exporting ? "Exporting..." : label}</span>
    </button>
  );
}

