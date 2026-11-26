import React from "react";
import { AlertCircle, CheckCircle2 } from "lucide-react";

interface FormFieldProps {
  label: string;
  requiredMark?: boolean;
  error?: string;
  hint?: string;
  children: React.ReactNode;
}

export function getInputClassName(hasError?: boolean, extra = "") {
  const base =
    "w-full px-3 py-2.5 rounded-xl border bg-white text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 transition-colors";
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
      <label className="block text-xs font-bold text-slate-700">
        {label}
        {requiredMark && <span className="text-rose-500 ml-0.5">*</span>}
      </label>
      {children}
      {error ? (
        <p className="text-[11px] font-medium text-rose-600 flex items-center gap-1">
          <AlertCircle className="w-3 h-3 shrink-0" />
          <span>{error}</span>
        </p>
      ) : hint ? (
        <p className="text-[11px] text-slate-500">{hint}</p>
      ) : null}
    </div>
  );
}

export function FormAlert({
  type = "error",
  message,
}: {
  type?: "error" | "success";
  message: string;
}) {
  const isError = type === "error";
  return (
    <div
      className={`p-3 rounded-xl border text-xs flex items-start gap-2 ${
        isError
          ? "bg-rose-50 border-rose-200 text-rose-700"
          : "bg-emerald-50 border-emerald-200 text-emerald-700"
      }`}
    >
      {isError ? (
        <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
      ) : (
        <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
      )}
      <span>{message}</span>
    </div>
  );
}
