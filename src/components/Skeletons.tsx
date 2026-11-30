import React from "react";

export function ProductGridSkeleton({
  count = 6,
  compact = false,
}: {
  count?: number;
  compact?: boolean;
}) {
  return (
    <div className={`grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 ${compact ? "gap-5" : "gap-6"}`}>
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={idx}
          className={`bg-white rounded-2xl border border-slate-200/90 animate-pulse ${
            compact ? "p-4 space-y-2.5" : "p-5 space-y-4"
          }`}
        >
          <div className={`${compact ? "h-32" : "h-44"} w-full rounded-xl bg-slate-200/70`} />
          <div className="space-y-2">
            <div className="h-3 w-20 rounded bg-slate-200/70" />
            <div className="h-4 w-3/4 rounded bg-slate-200" />
            <div className="h-3 w-full rounded bg-slate-200/70" />
            <div className="h-3 w-2/3 rounded bg-slate-200/70" />
          </div>
          <div className="pt-3 border-t border-slate-100 flex items-center justify-between">
            <div className="h-5 w-24 rounded bg-slate-200" />
            <div className="h-8 w-24 rounded-xl bg-slate-200/80" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function StatCardsSkeleton({ count = 4 }: { count?: number }) {
  const colsClass =
    count === 5
      ? "grid-cols-1 sm:grid-cols-2 lg:grid-cols-5"
      : "grid-cols-1 sm:grid-cols-2 lg:grid-cols-4";
  return (
    <div className={`grid ${colsClass} gap-4`}>
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={idx}
          className="bg-white rounded-2xl border border-slate-200/90 p-5 flex flex-col justify-between gap-3 animate-pulse"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="h-3 w-24 rounded bg-slate-200/80 mt-1" />
            <div className="w-8 h-8 rounded-lg bg-slate-200/80 shrink-0" />
          </div>
          <div className="h-7 w-24 rounded bg-slate-200" />
          <div className="h-3.5 w-32 rounded bg-slate-200/70" />
        </div>
      ))}
    </div>
  );
}

export function TableSkeleton({
  rows = 6,
  cols = 6,
}: {
  rows?: number;
  cols?: number;
}) {
  return (
    <div className="space-y-3 animate-pulse">
      <div className="grid gap-4 pb-2 border-b border-slate-100" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
        {Array.from({ length: cols }).map((_, i) => (
          <div key={i} className="h-3 rounded bg-slate-200/80" />
        ))}
      </div>
      {Array.from({ length: rows }).map((_, r) => (
        <div
          key={r}
          className="grid gap-4 py-2.5 border-b border-slate-100/80 last:border-none"
          style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}
        >
          {Array.from({ length: cols }).map((_, c) => (
            <div key={c} className="h-4 rounded bg-slate-200/60" />
          ))}
        </div>
      ))}
    </div>
  );
}

export function ListRowsSkeleton({ rows = 5 }: { rows?: number }) {
  return (
    <div className="bg-white rounded-2xl border border-slate-200/90 divide-y divide-slate-100 overflow-hidden animate-pulse">
      {Array.from({ length: rows }).map((_, idx) => (
        <div key={idx} className="p-5 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="w-9 h-9 rounded-full bg-slate-200" />
            <div className="space-y-2">
              <div className="h-4 w-36 rounded bg-slate-200" />
              <div className="h-3 w-24 rounded bg-slate-200/70" />
            </div>
          </div>
          <div className="flex items-center gap-6">
            <div className="h-4 w-20 rounded bg-slate-200" />
            <div className="h-6 w-20 rounded-lg bg-slate-200/80" />
            <div className="h-8 w-24 rounded-lg bg-slate-200/80" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function ReceiptSkeleton() {
  return (
    <div className="max-w-4xl mx-auto px-4 py-6 sm:py-8 animate-pulse space-y-4">
      <div className="flex items-center justify-between">
        <div className="h-4 w-28 rounded bg-slate-200" />
        <div className="h-9 w-32 rounded-xl bg-slate-200" />
      </div>
      <div className="rounded-2xl bg-white border border-slate-200 p-6 sm:p-9 space-y-6">
        <div className="flex flex-col items-center space-y-3 py-4">
          <div className="w-20 h-20 rounded-full bg-slate-200" />
          <div className="h-6 w-48 rounded bg-slate-200" />
          <div className="h-4 w-64 rounded bg-slate-200/70" />
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="h-36 rounded-2xl bg-slate-100" />
          <div className="h-36 rounded-2xl bg-slate-100" />
        </div>
        <div className="h-40 rounded-2xl bg-slate-100" />
      </div>
    </div>
  );
}

export function CardSkeleton() {
  return (
    <div className="w-full max-w-md mx-auto rounded-2xl bg-white border border-slate-200 p-8 space-y-5 animate-pulse">
      <div className="flex items-center gap-3">
        <div className="w-12 h-12 rounded-2xl bg-slate-200" />
        <div className="space-y-2 flex-1">
          <div className="h-4 w-40 rounded bg-slate-200" />
          <div className="h-3 w-56 rounded bg-slate-200/70" />
        </div>
      </div>
      <div className="space-y-3">
        <div className="h-10 rounded-xl bg-slate-100" />
        <div className="h-10 rounded-xl bg-slate-100" />
        <div className="h-10 rounded-xl bg-slate-100" />
      </div>
      <div className="h-10 w-full rounded-xl bg-slate-200" />
    </div>
  );
}

export function AdminSettingsSkeleton() {
  return (
    <div className="space-y-6 animate-pulse">
      {/* Top Header Skeleton */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-slate-100">
        <div className="flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-2xl bg-slate-200 shrink-0" />
          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <div className="h-4 w-44 rounded bg-slate-200" />
              <div className="h-5 w-24 rounded-lg bg-slate-200/80" />
            </div>
            <div className="h-3.5 w-72 max-w-full rounded bg-slate-200/70" />
          </div>
        </div>
        <div className="h-9 w-24 rounded-xl bg-slate-200/80 shrink-0" />
      </div>

      {/* Side-by-Side Form & Store Settings Skeleton */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
        <div className="lg:col-span-7 space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-2">
              <div className="h-3.5 w-40 rounded bg-slate-200/80" />
              <div className="h-10 rounded-xl bg-slate-100" />
            </div>
            <div className="space-y-2">
              <div className="h-3.5 w-28 rounded bg-slate-200/80" />
              <div className="h-10 rounded-xl bg-slate-100" />
            </div>
          </div>

          <div className="pt-4 border-t border-slate-100 space-y-3">
            <div className="h-4 w-44 rounded bg-slate-200" />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-2">
                <div className="h-3.5 w-28 rounded bg-slate-200/80" />
                <div className="h-10 rounded-xl bg-slate-100" />
              </div>
              <div className="space-y-2">
                <div className="h-3.5 w-40 rounded bg-slate-200/80" />
                <div className="h-10 rounded-xl bg-slate-100" />
              </div>
            </div>
          </div>
        </div>

        <div className="lg:col-span-5 lg:border-l lg:border-slate-100 lg:pl-8 space-y-4 pt-5 border-t border-slate-100 lg:pt-0 lg:border-t-0">
          <div className="space-y-2">
            <div className="h-4 w-48 rounded bg-slate-200" />
            <div className="h-3 w-64 max-w-full rounded bg-slate-200/70" />
          </div>
          <div className="space-y-4">
            <div className="space-y-2">
              <div className="h-3.5 w-28 rounded bg-slate-200/80" />
              <div className="h-10 rounded-xl bg-slate-100" />
            </div>
            <div className="space-y-2">
              <div className="h-3.5 w-20 rounded bg-slate-200/80" />
              <div className="h-10 rounded-xl bg-slate-100" />
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Action Bar Skeleton */}
      <div className="pt-5 border-t border-slate-100 flex justify-end">
        <div className="h-10 w-32 rounded-xl bg-slate-200" />
      </div>
    </div>
  );
}

