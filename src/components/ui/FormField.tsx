import React from "react";
import { AlertCircle, CheckCircle2, X } from "lucide-react";

interface FormFieldProps {
  label: string;
  requiredMark?: boolean;
  error?: string;
  hint?: string;
  children: React.ReactNode;
}

export function getInputClassName(hasError?: boolean, extra = "") {
  const base =
    "w-full px-3.5 py-2.5 rounded-xl border bg-white text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 transition-colors";
  const stateClass = hasError
    ? "border-rose-400 focus:border-rose-500 focus:ring-rose-500/20"
    : "border-slate-200 focus:border-blue-500 focus:ring-blue-500/20";
  return `${base} ${stateClass} ${extra}`.trim();
}

export function FormField({
  label,
  requiredMark = false,
  error,
  hint,
  children,
}: FormFieldProps) {
  return (
    <div className="space-y-1.5">
      <label className="block text-sm font-semibold text-slate-700">
        {label}
        {requiredMark && <span className="text-rose-500 ml-0.5">*</span>}
      </label>
      {children}
      {error ? (
        <p className="text-xs font-medium text-rose-600 flex items-center gap-1.5">
          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
          <span>{error}</span>
        </p>
      ) : hint ? (
        <p className="text-xs text-slate-500">{hint}</p>
      ) : null}
    </div>
  );
}

export function FormAlert({
  type = "error",
  message,
  onDismiss,
}: {
  type?: "error" | "success";
  message: string;
  onDismiss?: () => void;
}) {
  const isError = type === "error";
  return (
    <div
      role={isError ? "alert" : "status"}
      className={`p-3.5 rounded-xl border text-sm flex items-start justify-between gap-2.5 ${
        isError
          ? "bg-rose-50 border-rose-200 text-rose-700"
          : "bg-emerald-50 border-emerald-200 text-emerald-800"
      }`}
    >
      <div className="flex items-start gap-2.5 min-w-0 flex-1">
        {isError ? (
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
        ) : (
          <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
        )}
        <span className="font-medium min-w-0 break-words [overflow-wrap:anywhere]">
          {message}
        </span>
      </div>
      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss message"
          className={`shrink-0 p-0.5 rounded-md transition-colors cursor-pointer ${
            isError
              ? "text-rose-600 hover:text-rose-900"
              : "text-emerald-700 hover:text-emerald-900"
          }`}
        >
          <X className="w-4 h-4" />
        </button>
      )}
    </div>
  );
}
