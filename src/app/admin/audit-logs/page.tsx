"use client";

import React, { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import type { ColumnDef } from "@tanstack/react-table";
import {
  ScrollText,
  Activity,
  ShieldCheck,
  AlertTriangle,
  Eye,
} from "lucide-react";
import { StatCardsSkeleton } from "@/components/Skeletons";
import AdminStatCard from "@/components/ui/AdminStatCard";
import AdminDataTable, {
  type AdminColumnMeta,
} from "@/components/ui/AdminDataTable";
import SearchInput from "@/components/ui/SearchInput";
import FilterSelect from "@/components/ui/FilterSelect";
import ActionMenu from "@/components/ui/ActionMenu";
import CopyButton from "@/components/ui/CopyButton";
import DateRangeFilter from "@/components/ui/DateRangeFilter";
import ExportCsvButton from "@/components/ui/ExportCsvButton";
import RefreshButton from "@/components/ui/RefreshButton";
import { FormAlert } from "@/components/ui/FormField";
import AuditLogDetailDrawer from "@/components/admin/AuditLogDetailDrawer";
import {
  appendDateRangeParams,
  useAdminTableState,
} from "@/hooks/useAdminTableState";
import { useNotificationDeepLink } from "@/hooks/useNotificationDeepLink";
import { useToast } from "@/context/ToastContext";
import {
  AUDIT_CATEGORY_BADGE_CLASS,
  AUDIT_CATEGORY_OPTIONS,
  AUDIT_STATUS_BADGE_CLASS,
  AUDIT_STATUS_OPTIONS,
  getAuditActionInfo,
  type AuditLogRow,
} from "@/lib/audit-presenter";
import { downloadCsvFile } from "@/lib/csv";
import { fetchJsonWithTimeout, isAbortError } from "@/lib/fetch-utils";
import { formatDate, formatDateParts, getErrorMessage } from "@/lib/utils";

export const dynamic = "force-dynamic";

const VALID_SORT_KEYS = new Set([
  "createdAt",
  "action",
  "category",
  "status",
  "actorEmail",
]);

function AuditLogsContent() {
  const searchParams = useSearchParams();
  const [categoryFilter, setCategoryFilter] = useState(
    (searchParams.get("category") || "all").toLowerCase()
  );
  const [statusFilter, setStatusFilter] = useState(
    (searchParams.get("status") || "all").toLowerCase()
  );

  const extraParams = useMemo(
    () => ({
      ...(categoryFilter !== "all" ? { category: categoryFilter } : {}),
      ...(statusFilter !== "all" ? { status: statusFilter } : {}),
    }),
    [categoryFilter, statusFilter]
  );

  const {
    page,
    setPage,
    limit,
    search,
    setSearch,
    debouncedSearch,
    dateRange,
    onDateRangeChange,
    sorting,
    sortBy,
    sortOrder,
    pagination,
    applyPagination,
    loading,
    setLoading,
    refreshing,
    setRefreshing,
    refreshKey,
    triggerRefresh,
    onSortingChange,
    onPageChange,
    onLimitChange,
  } = useAdminTableState({
    validSortKeys: VALID_SORT_KEYS,
    extraParams,
  });

  const [logs, setLogs] = useState<AuditLogRow[]>([]);
  const [summary, setSummary] = useState({
    totalLogs: 0,
    todayLogs: 0,
    authEvents: 0,
    alertEvents: 0,
  });
  const [statsLoaded, setStatsLoaded] = useState(false);
  const [pageError, setPageError] = useState<string | null>(null);
  const [selectedLog, setSelectedLog] = useState<AuditLogRow | null>(null);
  const appToast = useToast();

  const openLogId = (searchParams.get("logId") || "").trim();
  const openEntity = (searchParams.get("openEntity") || "").trim();
  const openCategory = (searchParams.get("openCategory") || "").trim();
  const openAt = (searchParams.get("openAt") || "").trim();

  const auditLookupParams = useMemo(() => {
    if (openLogId) return `logId=${encodeURIComponent(openLogId)}`;
    if (!openEntity) return "";
    const p = new URLSearchParams({ openEntity });
    if (openCategory) p.set("openCategory", openCategory);
    if (openAt) p.set("openAt", openAt);
    return p.toString();
  }, [openLogId, openEntity, openCategory, openAt]);

  useNotificationDeepLink(auditLookupParams, async (isCurrent) => {
    try {
      const { ok, data } = await fetchJsonWithTimeout<{
        success?: boolean;
        log?: AuditLogRow;
        error?: string;
      }>(`/api/admin/audit-logs?${auditLookupParams}`);
      if (!isCurrent()) return;
      if (ok && data.success && data.log) {
        setSelectedLog(data.log);
      } else {
        appToast.warning(
          "Audit log unavailable",
          data.error || "Could not locate that audit event."
        );
      }
    } catch (err: unknown) {
      if (!isCurrent()) return;
      appToast.error(
        "Failed to open audit log",
        getErrorMessage(err, "Failed to load audit event details.")
      );
    }
  });

  const buildQueryParams = useCallback(
    (overrides?: Record<string, string>) => {
      const params = new URLSearchParams({
        page: String(page),
        limit: String(limit),
        sortBy,
        sortOrder,
        ...(debouncedSearch ? { search: debouncedSearch } : {}),
        ...(categoryFilter !== "all" ? { category: categoryFilter } : {}),
        ...(statusFilter !== "all" ? { status: statusFilter } : {}),
        ...overrides,
      });
      appendDateRangeParams(params, dateRange);
      return params;
    },
    [
      page,
      limit,
      sortBy,
      sortOrder,
      debouncedSearch,
      dateRange,
      categoryFilter,
      statusFilter,
    ]
  );

  useEffect(() => {
    void refreshKey;
    const controller = new AbortController();
    const params = buildQueryParams();
    fetchJsonWithTimeout<{
      success?: boolean;
      error?: string;
      logs?: AuditLogRow[];
      pagination?: Parameters<typeof applyPagination>[0];
      summary?: typeof summary;
    }>(`/api/admin/audit-logs?${params.toString()}`, {
      signal: controller.signal,
    })
      .then(({ ok, data }) => {
        if (!ok || !data.success) {
          throw new Error(data.error || "Failed to load audit logs.");
        }
        if (controller.signal.aborted) return;
        setPageError(null);
        setLogs(Array.isArray(data.logs) ? data.logs : []);
        if (data.pagination) applyPagination(data.pagination);
        if (data.summary) {
          setSummary(data.summary);
          setStatsLoaded(true);
        }
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted && isAbortError(err)) return;
        if (!controller.signal.aborted) {
          setPageError(getErrorMessage(err, "Failed to load audit logs."));
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false);
          setRefreshing(false);
        }
      });

    return () => {
      controller.abort();
    };
  }, [
    refreshKey,
    buildQueryParams,
    applyPagination,
    setLoading,
    setRefreshing,
  ]);

  const handleExportCsv = async () => {
    const params = buildQueryParams({ all: "true" });
    const { ok, data } = await fetchJsonWithTimeout<{
      success?: boolean;
      error?: string;
      logs?: AuditLogRow[];
    }>(`/api/admin/audit-logs?${params.toString()}`);
    if (!ok || !data.success) {
      throw new Error(data.error || "Failed to export audit logs.");
    }
    const allLogs: AuditLogRow[] = Array.isArray(data.logs) ? data.logs : [];
    downloadCsvFile(
      "audit-logs",
      allLogs,
      [
        { header: "Timestamp", accessor: (r) => formatDate(r.createdAt) },
        { header: "Category", accessor: (r) => r.category },
        { header: "Action", accessor: (r) => r.action },
        { header: "Status", accessor: (r) => r.status },
        { header: "Actor Name", accessor: (r) => r.actorName || "System" },
        { header: "Actor Email", accessor: (r) => r.actorEmail || "" },
        { header: "Actor Role", accessor: (r) => r.actorRole || "" },
        { header: "Entity Type", accessor: (r) => r.entityType },
        { header: "Entity Label", accessor: (r) => r.entityLabel || "" },
        { header: "Summary", accessor: (r) => r.summary },
        { header: "IP Address", accessor: (r) => r.ipAddress || "" },
      ]
    );
  };

  const columns = useMemo<ColumnDef<AuditLogRow, unknown>[]>(
    () => [
      {
        accessorKey: "createdAt",
        id: "createdAt",
        header: "Date & Time",
        cell: ({ row }) => {
          const parts = formatDateParts(row.original.createdAt);
          return (
            <div className="whitespace-nowrap">
              <div className="text-xs font-medium text-slate-700">{parts.date}</div>
              {parts.time && (
                <div className="text-[11px] text-slate-400">{parts.time}</div>
              )}
            </div>
          );
        },
      },
      {
        accessorKey: "category",
        id: "category",
        header: "Module",
        cell: ({ row }) => {
          const cat = row.original.category;
          return (
            <span
              className={`px-2.5 py-0.5 rounded-lg text-xs font-semibold border capitalize inline-block ${
                AUDIT_CATEGORY_BADGE_CLASS[cat] ||
                AUDIT_CATEGORY_BADGE_CLASS.system
              }`}
            >
              {cat}
            </span>
          );
        },
      },
      {
        accessorKey: "action",
        id: "action",
        header: "Event & Summary",
        cell: ({ row }) => {
          const actionInfo = getAuditActionInfo(row.original.action);
          return (
            <div className="max-w-[240px] xl:max-w-sm">
              <div className="text-xs font-semibold text-slate-600">
                {actionInfo.title}
              </div>
              <div className="text-sm font-medium text-slate-900 line-clamp-2 mt-0.5">
                {row.original.summary}
              </div>
            </div>
          );
        },
      },
      {
        accessorKey: "actorEmail",
        id: "actorEmail",
        header: "Actor",
        cell: ({ row }) => (
          <div className="min-w-[140px]">
            <div className="text-sm font-semibold text-slate-800 truncate">
              {row.original.actorName || "System"}
            </div>
            {row.original.actorEmail ? (
              <div className="inline-flex items-center gap-1 max-w-[190px]">
                <span className="text-xs text-slate-500 truncate">
                  {row.original.actorEmail}
                </span>
                <CopyButton
                  value={row.original.actorEmail}
                  label="Email address"
                />
              </div>
            ) : (
              <div className="text-xs text-slate-500 truncate">
                {row.original.actorRole || "automated"}
              </div>
            )}
          </div>
        ),
      },
      {
        accessorKey: "status",
        id: "status",
        header: "Outcome",
        cell: ({ row }) => {
          const st = row.original.status || "success";
          return (
            <span
              className={`px-2.5 py-0.5 rounded-lg text-xs font-semibold border capitalize inline-block ${
                AUDIT_STATUS_BADGE_CLASS[st] || AUDIT_STATUS_BADGE_CLASS.success
              }`}
            >
              {st}
            </span>
          );
        },
      },
      {
        id: "inspect",
        header: "Actions",
        enableSorting: false,
        meta: { align: "right" } satisfies AdminColumnMeta,
        cell: ({ row }) => (
          <ActionMenu
            ariaLabel={`Actions for audit log ${row.original.action}`}
            items={[
              {
                label: "View Details",
                onClick: () => setSelectedLog(row.original),
                icon: <Eye className="w-3.5 h-3.5 text-slate-500" />,
              },
            ]}
          />
        ),
      },
    ],
    []
  );

  return (
    <div className="space-y-6 w-full">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-[28px] font-bold text-slate-900 tracking-tight">
            Audit Logs
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Immutable security and activity trail across authentication, users, products, orders, and refunds
          </p>
        </div>

        <ExportCsvButton
          onExport={handleExportCsv}
          label="Export CSV"
          disabled={loading}
        />
      </div>

      {pageError && (
        <FormAlert message={pageError} onDismiss={() => setPageError(null)} />
      )}

      {!statsLoaded ? (
        <StatCardsSkeleton count={4} />
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          <AdminStatCard
            label="Total Audit Events"
            value={summary.totalLogs}
            icon={<ScrollText className="w-4 h-4" />}
            tone="blue"
          />
          <AdminStatCard
            label="Events Today"
            value={summary.todayLogs}
            icon={<Activity className="w-4 h-4" />}
            tone="blue"
          />
          <AdminStatCard
            label="Auth Events"
            value={summary.authEvents}
            icon={<ShieldCheck className="w-4 h-4" />}
            tone="blue"
          />
          <AdminStatCard
            label="Warnings & Failures"
            value={summary.alertEvents}
            icon={<AlertTriangle className="w-4 h-4" />}
            tone="blue"
          />
        </div>
      )}

      <AdminDataTable
        title="Activity Trail"
        badgeCount={pagination.totalCount}
        data={logs}
        columns={columns}
        loading={loading}
        skeletonRows={8}
        skeletonCols={6}
        manualSorting
        sorting={sorting}
        onSortingChange={onSortingChange}
        onRowClick={(row) => setSelectedLog(row)}
        getRowId={(row) => row.id}
        emptyTitle="No audit logs found"
        emptyDescription="Activity records matching your current filters will appear here."
        emptyIcon={<ScrollText className="w-10 h-10 text-slate-300" />}
        toolbar={
          <div className="flex flex-col lg:flex-row lg:items-center gap-3 w-full">
            <SearchInput
              value={search}
              onChange={setSearch}
              placeholder="Search actor, action, entity, or summary..."
              className="flex-1 max-w-md"
            />
            <div className="flex flex-wrap items-center gap-2.5">
              <FilterSelect
                value={categoryFilter}
                onChange={(val) => {
                  setLoading(true);
                  setPage(1);
                  setCategoryFilter(val);
                }}
                options={AUDIT_CATEGORY_OPTIONS}
                ariaLabel="Filter by category"
              />
              <FilterSelect
                value={statusFilter}
                onChange={(val) => {
                  setLoading(true);
                  setPage(1);
                  setStatusFilter(val);
                }}
                options={AUDIT_STATUS_OPTIONS}
                ariaLabel="Filter by outcome"
              />
              <DateRangeFilter
                ariaLabel="Filter audit logs by date"
                value={dateRange}
                onChange={onDateRangeChange}
              />
            </div>
            <div className="lg:ml-auto flex items-center justify-end">
              <RefreshButton
                refreshing={refreshing}
                disabled={loading}
                onClick={() => triggerRefresh(() => setLogs([]))}
                ariaLabel="Refresh audit logs"
                title="Refresh audit logs"
              />
            </div>
          </div>
        }
        pagination={{
          page: pagination.page,
          limit: pagination.limit,
          totalCount: pagination.totalCount,
          totalPages: pagination.totalPages,
          onPageChange,
          onLimitChange,
          itemLabel: "events",
        }}
      />

      <AuditLogDetailDrawer
        log={selectedLog}
        onClose={() => setSelectedLog(null)}
      />
    </div>
  );
}

export default function AdminAuditLogsPage() {
  return (
    <Suspense fallback={<StatCardsSkeleton count={4} />}>
      <AuditLogsContent />
    </Suspense>
  );
}
