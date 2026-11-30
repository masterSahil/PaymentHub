"use client";

import React from "react";
import { RefreshCw } from "lucide-react";

interface RefreshButtonProps {
  onClick: () => void;
  refreshing?: boolean;
  disabled?: boolean;
  ariaLabel?: string;
  title?: string;
  className?: string;
}

/**
 * Reusable icon-only table refresh button.
 * Automatically disables while a refresh/fetch request is in flight to prevent rapid duplicate calls.
 */
export default function RefreshButton({
  onClick,
  refreshing = false,
  disabled = false,
  ariaLabel = "Refresh data",
  title = "Refresh data",
  className = "",
}: RefreshButtonProps) {
  const isDisabled = refreshing || disabled;

  return (
    <button
      type="button"
      disabled={isDisabled}
      onClick={() => {
        if (!isDisabled) onClick();
      }}
      aria-label={ariaLabel}
      title={refreshing ? "Refreshing..." : title}
      className={`inline-flex items-center justify-center h-[38px] w-[38px] rounded-xl border border-slate-200 bg-slate-50/70 hover:bg-white hover:border-slate-300 text-slate-600 hover:text-blue-600 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed shrink-0 ${className}`}
    >
      <RefreshCw className={`w-4 h-4 ${refreshing ? "animate-spin text-blue-600" : ""}`} />
    </button>
  );
}

