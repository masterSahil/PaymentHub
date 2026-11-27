"use client";

import React, { useState } from "react";
import {
  useReactTable,
  getCoreRowModel,
  getSortedRowModel,
  flexRender,
  type ColumnDef,
  type SortingState,
  type Updater,
} from "@tanstack/react-table";
import {
  ArrowUp,
  ArrowDown,
  Inbox,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
} from "lucide-react";
import { TableSkeleton } from "@/components/Skeletons";
import FilterSelect from "@/components/ui/FilterSelect";

export interface AdminColumnMeta {
  align?: "left" | "center" | "right";
  thClassName?: string;
  tdClassName?: string;
}

export interface AdminTablePagination {
  page: number;
  limit: number;
  totalCount: number;
  totalPages: number;
  onPageChange: (page: number) => void;
  onLimitChange?: (limit: number) => void;
  itemLabel?: string;
}

interface AdminDataTableProps<TData> {
  data: TData[];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  columns: ColumnDef<TData, any>[];
  title?: string;
  badgeCount?: number;
  subtitle?: string;
  headerRight?: React.ReactNode;
  toolbar?: React.ReactNode;
  footer?: React.ReactNode;
  pagination?: AdminTablePagination;
  loading?: boolean;
  skeletonRows?: number;
  skeletonCols?: number;
  emptyTitle?: string;
  emptyDescription?: string;
  emptyIcon?: React.ReactNode;
  emptyAction?: React.ReactNode;
  minBodyHeightClass?: string;
  maxBodyHeightClass?: string;
  initialSorting?: SortingState;
  manualSorting?: boolean;
  sorting?: SortingState;
  onSortingChange?: (sorting: SortingState) => void;
  getRowId?: (row: TData, index: number) => string;
}

function getAlignClass(align?: "left" | "center" | "right") {
  if (align === "right") return "text-right";
  if (align === "center") return "text-center";
  return "text-left";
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

function SortIndicator({ direction }: { direction: false | "asc" | "desc" }) {
  if (direction === "asc") {
    return (
      <ArrowUp
        aria-hidden="true"
        className="w-3 h-3 text-blue-600 stroke-[2.25] shrink-0"
      />
    );
  }
  if (direction === "desc") {
    return (
      <ArrowDown
        aria-hidden="true"
        className="w-3 h-3 text-blue-600 stroke-[2.25] shrink-0"
      />
    );
  }
  return (
    <svg
      viewBox="0 0 10 12"
      fill="currentColor"
      aria-hidden="true"
      className="w-2.5 h-3 text-slate-300 group-hover:text-slate-400 transition-colors shrink-0"
    >
      <path d="M5 1.25L8.25 4.75H1.75L5 1.25Z" />
      <path d="M5 10.75L1.75 7.25H8.25L5 10.75Z" />
    </svg>
  );
}

/** Shared TanStack-powered data table card used across all admin views. */
export default function AdminDataTable<TData>({
  data,
  columns,
  title,
  badgeCount,
  subtitle,
  headerRight,
  toolbar,
  footer,
  pagination,
  loading = false,
  skeletonRows = 5,
  skeletonCols,
  emptyTitle = "No records found",
  emptyDescription = "There are no items matching this view right now.",
  emptyIcon,
  emptyAction,
  minBodyHeightClass = "",
  maxBodyHeightClass = "",
  initialSorting = [],
  manualSorting = false,
  sorting: controlledSorting,
  onSortingChange,
  getRowId,
}: AdminDataTableProps<TData>) {
  const [internalSorting, setInternalSorting] =
    useState<SortingState>(initialSorting);

  const activeSorting =
    manualSorting && controlledSorting !== undefined
      ? controlledSorting
      : internalSorting;

  const handleSortingChange = (updater: Updater<SortingState>) => {
    const next =
      typeof updater === "function" ? updater(activeSorting) : updater;
    if (manualSorting && onSortingChange) {
      onSortingChange(next);
    } else {
      setInternalSorting(next);
    }
  };

  // eslint-disable-next-line react-hooks/incompatible-library
  const table = useReactTable({
    data,
    columns,
    state: { sorting: activeSorting },
    onSortingChange: handleSortingChange,
    manualSorting,
    enableSortingRemoval: false,
    getCoreRowModel: getCoreRowModel(),
    ...(manualSorting ? {} : { getSortedRowModel: getSortedRowModel() }),
    getRowId,
  });

  const colCount = skeletonCols ?? columns.length;
  const hasHeader = Boolean(
    title || subtitle || headerRight || badgeCount !== undefined
  );

  const startItem =
    pagination && pagination.totalCount > 0
      ? (pagination.page - 1) * pagination.limit + 1
      : 0;
  const endItem = pagination
    ? Math.min(pagination.page * pagination.limit, pagination.totalCount)
    : 0;
  const pageNumbers = pagination
    ? getPageNumbers(pagination.page, pagination.totalPages)
    : [];

  return (
    <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs flex flex-col overflow-hidden">
      {hasHeader && (
        <div className="px-5 py-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2.5 flex-wrap">
              {title && (
                <h2 className="text-base sm:text-lg font-bold text-slate-900 tracking-tight">
                  {title}
                </h2>
              )}
              {badgeCount !== undefined && (
                <span className="inline-flex items-center justify-center min-w-[24px] h-6 px-2.5 rounded-lg text-xs font-bold bg-blue-50 text-blue-700 border border-blue-200/80 tabular-nums">
                  {badgeCount}
                </span>
              )}
            </div>
            {subtitle && (
              <p className="text-sm text-slate-500 mt-0.5">{subtitle}</p>
            )}
          </div>
          {headerRight && <div className="shrink-0">{headerRight}</div>}
        </div>
      )}

      {toolbar && (
        <div
          className={`px-5 py-3.5 border-b border-slate-100 ${
            hasHeader ? "bg-slate-50/40" : "bg-white"
          }`}
        >
          {toolbar}
        </div>
      )}

      <div className={`flex-1 flex flex-col ${minBodyHeightClass}`}>
        {loading ? (
          <div className="p-5">
            <TableSkeleton rows={skeletonRows} cols={colCount} />
          </div>
        ) : data.length === 0 ? (
          <div className="flex-1 flex flex-col items-center justify-center text-center px-6 py-12">
            <div className="w-12 h-12 rounded-2xl bg-slate-100 border border-slate-200/70 text-slate-400 flex items-center justify-center mb-3">
              {emptyIcon ?? <Inbox className="w-5 h-5" />}
            </div>
            <p className="text-base font-semibold text-slate-800">{emptyTitle}</p>
            <p className="text-sm text-slate-500 mt-1 max-w-sm">
              {emptyDescription}
            </p>
            {emptyAction && <div className="mt-4">{emptyAction}</div>}
          </div>
        ) : (
          <div className={`overflow-x-auto flex-1 ${maxBodyHeightClass}`}>
            <table className="w-full text-sm border-collapse">
              <thead className="bg-slate-50/80 border-b border-slate-200/70">
                {table.getHeaderGroups().map((headerGroup) => (
                  <tr key={headerGroup.id}>
                    {headerGroup.headers.map((header) => {
                      const meta = header.column.columnDef.meta as
                        | AdminColumnMeta
                        | undefined;
                      const alignClass = getAlignClass(meta?.align);
                      const canSort = header.column.getCanSort();
                      const sorted = header.column.getIsSorted();

                      return (
                        <th
                          key={header.id}
                          className={`py-3 px-4 first:pl-5 last:pr-5 text-xs font-semibold uppercase tracking-wider text-slate-500 whitespace-nowrap ${alignClass} ${
                            meta?.thClassName ?? ""
                          }`}
                        >
                          {header.isPlaceholder ? null : canSort ? (
                            <button
                              type="button"
                              onClick={header.column.getToggleSortingHandler()}
                              className={`group inline-flex items-center gap-1.5 hover:text-slate-900 transition-colors cursor-pointer ${
                                sorted ? "text-slate-900" : ""
                              } ${
                                meta?.align === "right"
                                  ? "flex-row-reverse"
                                  : ""
                              }`}
                            >
                              <span>
                                {flexRender(
                                  header.column.columnDef.header,
                                  header.getContext()
                                )}
                              </span>
                              <SortIndicator direction={sorted} />
                            </button>
                          ) : (
                            flexRender(
                              header.column.columnDef.header,
                              header.getContext()
                            )
                          )}
                        </th>
                      );
                    })}
                  </tr>
                ))}
              </thead>
              <tbody className="divide-y divide-slate-100">
                {table.getRowModel().rows.map((row) => (
                  <tr
                    key={row.id}
                    className="hover:bg-slate-50/80 transition-colors"
                  >
                    {row.getVisibleCells().map((cell) => {
                      const meta = cell.column.columnDef.meta as
                        | AdminColumnMeta
                        | undefined;
                      const alignClass = getAlignClass(meta?.align);
                      return (
                        <td
                          key={cell.id}
                          className={`py-3.5 px-4 first:pl-5 last:pr-5 text-sm text-slate-700 align-middle ${alignClass} ${
                            meta?.tdClassName ?? ""
                          }`}
                        >
                          {flexRender(
                            cell.column.columnDef.cell,
                            cell.getContext()
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {pagination && (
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
      )}

      {footer && (
        <div className="px-5 py-3 bg-slate-50/60 border-t border-slate-100">
          {footer}
        </div>
      )}
    </div>
  );
}
