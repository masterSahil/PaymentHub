import React from "react";

export type StatCardTone =
  | "blue"
  | "emerald"
  | "amber"
  | "rose"
  | "sky"
  | "indigo"
  | "purple"
  | "slate";

const TONE_CLASSES: Record<StatCardTone, string> = {
  blue: "bg-blue-50 text-blue-600",
  emerald: "bg-emerald-50 text-emerald-600",
  amber: "bg-amber-50 text-amber-600",
  rose: "bg-rose-50 text-rose-600",
  sky: "bg-sky-50 text-sky-600",
  indigo: "bg-indigo-50 text-indigo-600",
  purple: "bg-purple-50 text-purple-600",
  slate: "bg-slate-100 text-slate-600",
};

interface AdminStatCardProps {
  label: string;
  value: React.ReactNode;
  icon: React.ReactNode;
  tone?: StatCardTone;
  hint?: React.ReactNode;
}

/** Consistent horizontal-header stat card for all admin overview grids. */
export default function AdminStatCard({
  label,
  value,
  icon,
  tone = "blue",
  hint,
}: AdminStatCardProps) {
  return (
    <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-2xs hover:border-blue-300/90 transition-colors duration-150 flex flex-col justify-between gap-3">
      <div className="flex items-start justify-between gap-3">
        <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 pt-0.5 truncate">
          {label}
        </span>
        <div
          className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${TONE_CLASSES[tone]}`}
        >
          {icon}
        </div>
      </div>

      <div className="text-2xl sm:text-[28px] font-bold tracking-tight text-slate-900 tabular-nums leading-none">
        {value}
      </div>

      {hint && (
        <div className="text-sm font-medium text-slate-500 flex items-center flex-wrap gap-x-3 gap-y-1">
          {hint}
        </div>
      )}
    </div>
  );
}
