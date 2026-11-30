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
} from "lucide-react";
import { TableSkeleton } from "@/components/Skeletons";
import AdminPagination, {
  type AdminTablePagination,
} from "@/components/ui/AdminPagination";

export type { AdminTablePagination };

export interface AdminColumnMeta {
  align?: "left" | "center" | "right";
  thClassName?: string;
  tdClassName?: string;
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
  onRowClick?: (row: TData) => void;
}

function getAlignClass(align?: "left" | "center" | "right") {
  if (align === "right") return "text-right";
  if (align === "center") return "text-center";
  return "text-left";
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
  onRowClick,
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
                          className={`py-3 px-3.5 first:pl-5 last:pr-5 text-xs font-semibold uppercase tracking-wider text-slate-500 whitespace-nowrap ${alignClass} ${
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
                    onClick={
                      onRowClick
                        ? (e) => {
                            const target = e.target as HTMLElement | null;
                            if (!target || !e.currentTarget.contains(target)) {
                              return;
                            }
                            if (
                              target.closest(
                                'button, a, input, label, select, textarea, [role="button"], [role="menu"], [role="menuitem"], [data-no-row-click="true"]'
                              )
                            ) {
                              return;
                            }
                            onRowClick(row.original);
                          }
                        : undefined
                    }
                    className={`transition-colors ${
                      onRowClick
                        ? "hover:bg-blue-50/40 cursor-pointer"
                        : "hover:bg-slate-50/80"
                    }`}
                  >
                    {row.getVisibleCells().map((cell) => {
                      const meta = cell.column.columnDef.meta as
                        | AdminColumnMeta
                        | undefined;
                      const alignClass = getAlignClass(meta?.align);
                      return (
                        <td
                          key={cell.id}
                          className={`py-3.5 px-3.5 first:pl-5 last:pr-5 text-sm text-slate-700 align-middle ${alignClass} ${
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
        <AdminPagination pagination={pagination} loading={loading} />
      )}

      {footer && (
        <div className="px-5 py-3 bg-slate-50/60 border-t border-slate-100">
          {footer}
        </div>
      )}
    </div>
  );
}
