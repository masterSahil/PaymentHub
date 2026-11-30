"use client";

import React from "react";
import {
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
} from "lucide-react";
import FilterSelect from "@/components/ui/FilterSelect";

export interface AdminTablePagination {
  page: number;
  limit: number;
  totalCount: number;
  totalPages: number;
  onPageChange: (page: number) => void;
  onLimitChange?: (limit: number) => void;
  itemLabel?: string;
}

function getPageNumbers(current: number, total: number): Array<number | "..."> {
  if (total <= 7) {
    return Array.from({ length: total }, (_, i) => i + 1);
  }
  const pages: Array<number | "..."> = [1];
  if (current > 3) pages.push("...");
  const start = Math.max(2, current - 1);
  const end = Math.min(total - 1, current + 1);
  for (let i = start; i <= end; i++) {
    pages.push(i);
  }
  if (current < total - 2) pages.push("...");
  pages.push(total);
  return pages;
}

/** Shared admin pagination bar with item range, rows-per-page selector, and numbered navigation. */
export default function AdminPagination({
  pagination,
  loading = false,
}: {
  pagination: AdminTablePagination;
  loading?: boolean;
}) {
  const startItem =
    pagination.totalCount === 0
      ? 0
      : (pagination.page - 1) * pagination.limit + 1;
  const endItem = Math.min(
    pagination.page * pagination.limit,
    pagination.totalCount
  );
  const pageNumbers = getPageNumbers(pagination.page, pagination.totalPages);

  return (
    <div className="px-5 py-3.5 bg-slate-50/60 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-sm text-slate-500">
      <div className="tabular-nums">
        Showing{" "}
        <span className="font-semibold text-slate-700">
          {startItem}-{endItem}
        </span>{" "}
        of{" "}
        <span className="font-semibold text-slate-700">
          {pagination.totalCount}
        </span>{" "}
        {pagination.itemLabel ?? "records"}
      </div>

      <div className="flex items-center gap-2 flex-wrap">
        {pagination.onLimitChange && (
          <div className="inline-flex items-center gap-1.5 mr-1 text-xs text-slate-500">
            <span>Rows</span>
            <FilterSelect
              ariaLabel="Rows per page"
              value={String(pagination.limit)}
              disabled={loading}
              compact
              menuMinWidth={76}
              onChange={(next) => pagination.onLimitChange?.(Number(next))}
              options={[10, 20, 50].map((size) => ({
                value: String(size),
                label: String(size),
              }))}
            />
          </div>
        )}

        <div className="flex items-center gap-1">
          <button
            type="button"
            disabled={pagination.page <= 1 || loading}
            onClick={() => pagination.onPageChange(1)}
            aria-label="First page"
            title="First page"
            className="w-8 h-8 inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed transition-colors"
          >
            <ChevronsLeft className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            disabled={pagination.page <= 1 || loading}
            onClick={() =>
              pagination.onPageChange(Math.max(1, pagination.page - 1))
            }
            aria-label="Previous page"
            title="Previous page"
            className="w-8 h-8 inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed transition-colors"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
          </button>

          {pageNumbers.map((pageNum, idx) =>
            pageNum === "..." ? (
              <span
                key={`ellipsis-${idx}`}
                className="px-1.5 text-slate-400 select-none"
              >
                …
              </span>
            ) : (
              <button
                key={pageNum}
                type="button"
                disabled={loading}
                aria-current={pageNum === pagination.page ? "page" : undefined}
                onClick={() => {
                  if (pageNum !== pagination.page) {
                    pagination.onPageChange(pageNum);
                  }
                }}
                className={`min-w-[32px] h-8 px-2 rounded-lg font-semibold tabular-nums cursor-pointer transition-colors ${
                  pageNum === pagination.page
                    ? "bg-blue-600 text-white shadow-2xs"
                    : "border border-slate-200 bg-white hover:bg-slate-50 text-slate-600"
                }`}
              >
                {pageNum}
              </button>
            )
          )}

          <button
            type="button"
            disabled={pagination.page >= pagination.totalPages || loading}
            onClick={() =>
              pagination.onPageChange(
                Math.min(pagination.totalPages, pagination.page + 1)
              )
            }
            aria-label="Next page"
            title="Next page"
            className="w-8 h-8 inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed transition-colors"
          >
            <ChevronRight className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            disabled={pagination.page >= pagination.totalPages || loading}
            onClick={() => pagination.onPageChange(pagination.totalPages)}
            aria-label="Last page"
            title="Last page"
            className="w-8 h-8 inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed transition-colors"
          >
            <ChevronsRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}

