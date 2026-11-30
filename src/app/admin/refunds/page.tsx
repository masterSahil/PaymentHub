"use client";

import React, { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import type { ColumnDef } from "@tanstack/react-table";
import {
  RotateCcw,
  Clock,
  CheckCircle2,
  XCircle,
  IndianRupee,
  Zap,
  FileText,
  ExternalLink,
  Eye,
} from "lucide-react";
import { StatCardsSkeleton } from "@/components/Skeletons";
import AdminStatCard from "@/components/ui/AdminStatCard";
import AdminDataTable, { type AdminColumnMeta } from "@/components/ui/AdminDataTable";
import SearchInput from "@/components/ui/SearchInput";
import FilterSelect from "@/components/ui/FilterSelect";
import ActionMenu from "@/components/ui/ActionMenu";
import CopyButton from "@/components/ui/CopyButton";
import DateRangeFilter from "@/components/ui/DateRangeFilter";
import RefreshButton from "@/components/ui/RefreshButton";
import SlideOverDrawer from "@/components/ui/SlideOverDrawer";
import { FormAlert, FormField, getInputClassName } from "@/components/ui/FormField";
import { RefundStatusBadge } from "@/components/ui/StatusBadge";
import ExportCsvButton from "@/components/ui/ExportCsvButton";
import RefundDetailDrawer from "@/components/admin/RefundDetailDrawer";
import {
  OrderRefundBalanceSummary,
  RefundSpeedSelector,
  validateRefundAmount,
} from "@/components/RefundFormControls";
import {
  appendDateRangeParams,
  type DateRangeValue,
  useAdminTableState,
} from "@/hooks/useAdminTableState";
import { useNotificationDeepLink } from "@/hooks/useNotificationDeepLink";
import { useAuth } from "@/context/AuthContext";
import { useToast } from "@/context/ToastContext";
import { useAdminNotifications } from "@/context/AdminNotificationContext";
import { downloadCsvFile } from "@/lib/csv";
import { fetchJsonWithTimeout, isAbortError } from "@/lib/fetch-utils";
import { hasPermission, PERMISSIONS } from "@/lib/permissions";
import { getReceiptPdfUrl } from "@/lib/receipt-url";
import {
  computeClientRefundSummary,
  getRefundStatusMeta,
} from "@/lib/refund-status";
import { formatDate, formatDateParts, formatINR, getErrorMessage } from "@/lib/utils";

export const dynamic = "force-dynamic";

interface AdminRefundItem {
  id: string;
  orderId: string;
  razorpayRefundId?: string | null;
  razorpayPaymentId?: string | null;
  amount: number;
  currency: string;
  speedRequested: string;
  speedProcessed?: string | null;
  status: string;
  reason: string;
  adminNote?: string | null;
  rrn?: string | null;
  requestedBy: string;
  processedAt?: string | null;
  createdAt: string;
  order?: {
    id: string;
    invoiceNumber: string;
    amount: number;
    refundedAmount: number;
    status: string;
    razorpayPaymentId?: string | null;
    paymentDetails?: { contact?: string; email?: string } | null;
    user?: { name?: string; email?: string; phone?: string };
    product?: { title?: string };
    refunds?: Array<{ amount: number; status: string }>;
  };
}

interface RefundSummaryStats {
  total: number;
  requested: number;
  processed: number;
  rejected: number;
  totalRefundedAmount: number;
}

const FILTER_TABS = [
  { key: "all", label: "All" },
  { key: "requested", label: "Pending Review" },
  { key: "pending", label: "Processing" },
  { key: "processed", label: "Processed" },
  { key: "rejected", label: "Rejected" },
  { key: "failed", label: "Failed" },
];

const VALID_REFUND_SORTS = new Set([
  "order",
  "customer",
  "amount",
  "speed",
  "status",
  "createdAt",
]);

async function fetchAdminRefundsData(
  statusFilter: string,
  page: number,
  limit: number,
  search: string,
  sortBy: string,
  sortOrder: "asc" | "desc",
  dateRange: DateRangeValue,
  all = false,
  signal?: AbortSignal
) {
  const params = new URLSearchParams({
    status: statusFilter,
    sortBy,
    sortOrder,
  });
  if (all) {
    params.set("all", "true");
  } else {
    params.set("page", String(page));
    params.set("limit", String(limit));
  }
  if (search) {
    params.set("search", search);
  }
  appendDateRangeParams(params, dateRange);
  const { ok, data } = await fetchJsonWithTimeout<{
    refunds?: AdminRefundItem[];
    pagination?: {
      page: number;
      limit: number;
      totalCount: number;
      totalPages: number;
    };
    summary?: RefundSummaryStats;
    error?: string;
  }>(`/api/admin/refunds?${params.toString()}`, { signal });
  if (!ok) {
    throw new Error(data.error || "Failed to load refunds.");
  }
  return data;
}

function AdminRefundsContent() {
  const searchParams = useSearchParams();
  const rawStatus = searchParams.get("status") || "all";
  const initialStatus = FILTER_TABS.some((t) => t.key === rawStatus)
    ? rawStatus
    : "all";

  const [statusFilter, setStatusFilter] = useState(initialStatus);

  const extraParams = useMemo(
    () => (statusFilter !== "all" ? { status: statusFilter } : undefined),
    [statusFilter]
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
    validSortKeys: VALID_REFUND_SORTS,
    extraParams,
  });

  const [refunds, setRefunds] = useState<AdminRefundItem[]>([]);
  const [summary, setSummary] = useState<RefundSummaryStats>({
    total: 0,
    requested: 0,
    processed: 0,
    rejected: 0,
    totalRefundedAmount: 0,
  });
  const [summaryLoaded, setSummaryLoaded] = useState(false);

  const [detailRefund, setDetailRefund] = useState<AdminRefundItem | null>(null);
  const [reviewItem, setReviewItem] = useState<AdminRefundItem | null>(null);
  const [action, setAction] = useState<"approve" | "reject">("approve");
  const [approveAmount, setApproveAmount] = useState("");
  const [speed, setSpeed] = useState<"normal" | "optimum">("normal");
  const [adminNote, setAdminNote] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<{
    amount?: string;
    adminNote?: string;
  }>({});
  const [drawerError, setDrawerError] = useState<string | null>(null);
  const [toast, setToast] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);
  const { user } = useAuth();
  const canResolveRefunds = hasPermission(
    user?.permissions,
    PERMISSIONS.REFUNDS_RESOLVE
  );
  const canDirectRefundOrders =
    hasPermission(user?.permissions, PERMISSIONS.ORDERS_READ) &&
    hasPermission(user?.permissions, PERMISSIONS.ORDERS_REFUND);

  const appToast = useToast();
  const { refreshNotifications } = useAdminNotifications();

  const openRefundId = (searchParams.get("open") || "").trim();
  const openRzpRefundId = (searchParams.get("razorpayRefundId") || "").trim();
  const openOrderId = (searchParams.get("orderId") || "").trim();
  const refundLookupQuery = openRefundId
    ? `id=${encodeURIComponent(openRefundId)}`
    : openRzpRefundId
    ? `razorpayRefundId=${encodeURIComponent(openRzpRefundId)}`
    : openOrderId
    ? `orderId=${encodeURIComponent(openOrderId)}`
    : "";

  useNotificationDeepLink(refundLookupQuery, async (isCurrent) => {
    try {
      const { ok, data } = await fetchJsonWithTimeout<{
        success?: boolean;
        refund?: AdminRefundItem;
        error?: string;
      }>(`/api/admin/refunds?${refundLookupQuery}`);
      if (!isCurrent()) return;
      if (ok && data.success && data.refund) {
        setDetailRefund(data.refund);
      } else {
        appToast.warning("Refund unavailable", data.error || "Could not locate that refund record.");
      }
    } catch (err: unknown) {
      if (!isCurrent()) return;
      appToast.error("Failed to open refund", getErrorMessage(err, "Failed to load refund details."));
    }
  });

  const fetchRefunds = useCallback(async () => {
    try {
      const data = await fetchAdminRefundsData(
        statusFilter,
        page,
        limit,
        debouncedSearch,
        sortBy,
        sortOrder,
        dateRange
      );
      if (Array.isArray(data.refunds)) setRefunds(data.refunds);
      if (data.pagination) applyPagination(data.pagination);
      if (data.summary) {
        setSummary(data.summary);
        setSummaryLoaded(true);
      }
    } catch (err: unknown) {
      setToast({
        type: "error",
        message: getErrorMessage(err, "Failed to load refunds."),
      });
    } finally {
      setLoading(false);
    }
  }, [
    statusFilter,
    page,
    limit,
    debouncedSearch,
    dateRange,
    sortBy,
    sortOrder,
    applyPagination,
    setLoading,
  ]);

  useEffect(() => {
    const controller = new AbortController();
    fetchAdminRefundsData(
      statusFilter,
      page,
      limit,
      debouncedSearch,
      sortBy,
      sortOrder,
      dateRange,
      false,
      controller.signal
    )
      .then((data) => {
        if (controller.signal.aborted) return;
        if (Array.isArray(data.refunds)) setRefunds(data.refunds);
        if (data.pagination) applyPagination(data.pagination);
        if (data.summary) {
          setSummary(data.summary);
          setSummaryLoaded(true);
        }
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted || isAbortError(err)) return;
        setToast({
          type: "error",
          message: getErrorMessage(err, "Failed to load refunds."),
        });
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
    statusFilter,
    page,
    limit,
    debouncedSearch,
    dateRange,
    sortBy,
    sortOrder,
    refreshKey,
    applyPagination,
    setLoading,
    setRefreshing,
  ]);

  const openReviewDrawer = useCallback((item: AdminRefundItem) => {
    setReviewItem(item);
    setAction("approve");
    setApproveAmount(Number(item.amount).toFixed(2));
    setSpeed(item.speedRequested === "optimum" ? "optimum" : "normal");
    setAdminNote("");
    setFieldErrors({});
    setDrawerError(null);
  }, []);

  const maxReviewRefundable = reviewItem?.order
    ? computeClientRefundSummary(
        reviewItem.order.amount,
        reviewItem.order.refundedAmount,
        reviewItem.order.refunds || []
      ).remainingRefundable
    : Number(reviewItem?.amount || 0);

  const handleResolve = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewItem) return;
    setDrawerError(null);

    const nextErrors: { amount?: string; adminNote?: string } = {};
    if (action === "reject" && adminNote.trim().length < 3) {
      nextErrors.adminNote =
        "Please enter a clear rejection reason (at least 3 characters).";
    }
    if (action === "approve") {
      const amountErr = validateRefundAmount(approveAmount, maxReviewRefundable);
      if (amountErr) nextErrors.amount = amountErr;
    }

    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      return;
    }

    setFieldErrors({});
    setSubmitting(true);
    try {
      const res = await fetch(`/api/admin/refunds/${reviewItem.id}/resolve`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          action === "reject"
            ? { action: "reject", adminNote: adminNote.trim() }
            : {
                action: "approve",
                amount: Number(Number(approveAmount).toFixed(2)),
                speed,
                adminNote: adminNote.trim() || undefined,
              }
        ),
      });
      const data = await res.json();
      if (!res.ok) {
        setDrawerError(data.error || "Failed to process refund action.");
        return;
      }

      const successMsg = data.message || "Refund updated successfully.";
      setToast({
        type: "success",
        message: successMsg,
      });
      appToast.success(
        action === "approve" ? "Refund approved" : "Refund rejected",
        successMsg
      );
      void refreshNotifications({ silentToast: true });
      setReviewItem(null);
      await fetchRefunds();
    } catch (err: unknown) {
      const errMsg = getErrorMessage(err, "Network error processing refund.");
      setDrawerError(errMsg);
      appToast.error("Refund action failed", errMsg);
    } finally {
      setSubmitting(false);
    }
  };

  const refundColumns = useMemo<ColumnDef<AdminRefundItem, unknown>[]>(
    () => [
      {
        accessorFn: (row) => row.order?.invoiceNumber || row.orderId,
        id: "order",
        header: "Order",
        cell: ({ row }) => {
          const item = row.original;
          const inv = item.order?.invoiceNumber || "";
          return (
            <div>
              <div className="inline-flex items-center gap-1">
                <a
                  href={getReceiptPdfUrl(item.orderId)}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={(e) => e.stopPropagation()}
                  className="font-bold text-blue-600 hover:underline"
                >
                  {inv || item.orderId}
                </a>
                {inv && <CopyButton value={inv} label="Invoice number" />}
              </div>
              <div className="text-xs text-slate-400 mt-0.5">
                Order Total: {formatINR(Number(item.order?.amount || 0))}
              </div>
            </div>
          );
        },
      },
      {
        accessorFn: (row) => row.order?.user?.name || "Customer",
        id: "customer",
        header: "Customer",
        cell: ({ row }) => {
          const item = row.original;
          const email = item.order?.paymentDetails?.email || item.order?.user?.email || "";
          return (
            <div>
              <div className="font-semibold text-slate-800">
                {item.order?.user?.name || "Customer"}
              </div>
              {email && (
                <div className="inline-flex items-center gap-1 max-w-[190px]">
                  <span className="text-xs text-slate-400 truncate">{email}</span>
                  <CopyButton value={email} label="Email address" />
                </div>
              )}
            </div>
          );
        },
      },
      {
        accessorKey: "amount",
        id: "amount",
        header: "Refund Amount",
        cell: ({ row }) => {
          const item = row.original;
          return (
            <div className="font-bold text-slate-900 tabular-nums">
              {formatINR(Number(item.amount))}
            </div>
          );
        },
      },
      {
        accessorFn: (row) => row.speedProcessed || row.speedRequested,
        id: "speed",
        header: "Speed & Source",
        cell: ({ row }) => {
          const item = row.original;
          const speedVal = item.speedProcessed || item.speedRequested;
          return (
            <div className="space-y-1">
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-slate-100 text-slate-700 text-xs font-semibold uppercase">
                {speedVal === "optimum" || item.speedProcessed === "instant" ? (
                  <Zap className="w-3.5 h-3.5 text-amber-500" />
                ) : (
                  <Clock className="w-3.5 h-3.5 text-slate-400" />
                )}
                {speedVal}
              </span>
              <div className="text-xs text-slate-500 capitalize">
                By {item.requestedBy}
              </div>
            </div>
          );
        },
      },
      {
        accessorKey: "reason",
        header: "Reason / RRN",
        enableSorting: false,
        meta: { tdClassName: "max-w-[200px] xl:max-w-[260px]" } satisfies AdminColumnMeta,
        cell: ({ row }) => {
          const item = row.original;
          return (
            <div className="space-y-1">
              <p className="text-slate-700 line-clamp-2 break-words [overflow-wrap:anywhere]">
                {item.reason}
              </p>
              {item.adminNote && (
                <p className="text-xs text-slate-500 italic break-words [overflow-wrap:anywhere]">
                  Note: {item.adminNote}
                </p>
              )}
              {item.razorpayRefundId && (
                <p className="text-xs font-mono text-slate-500 break-words [overflow-wrap:anywhere]">
                  ID: {item.razorpayRefundId}
                  {item.rrn ? ` • RRN: ${item.rrn}` : ""}
                </p>
              )}
            </div>
          );
        },
      },
      {
        accessorKey: "status",
        id: "status",
        header: "Status",
        cell: ({ row }) => <RefundStatusBadge status={row.original.status} />,
      },
      {
        accessorKey: "createdAt",
        id: "createdAt",
        header: "Date & Time",
        cell: ({ row }) => {
          const parts = formatDateParts(row.original.createdAt);
          return (
            <div className="whitespace-nowrap">
              <div className="text-slate-700 font-medium">{parts.date}</div>
              {parts.time && (
                <div className="text-xs text-slate-400">{parts.time}</div>
              )}
            </div>
          );
        },
      },
      {
        id: "actions",
        header: "Action",
        enableSorting: false,
        meta: {
          align: "right",
          tdClassName: "whitespace-nowrap",
        } satisfies AdminColumnMeta,
        cell: ({ row }) => {
          const item = row.original;
          const isRequested = item.status === "requested";
          return (
            <ActionMenu
              ariaLabel={`Actions for refund ${item.order?.invoiceNumber || item.id}`}
              items={[
                {
                  label: "View Details",
                  onClick: () => setDetailRefund(item),
                  icon: <Eye className="w-3.5 h-3.5 text-slate-500" />,
                },
                {
                  label: "Review Appeal",
                  onClick: () => openReviewDrawer(item),
                  icon: <CheckCircle2 className="w-3.5 h-3.5" />,
                  variant: "primary",
                  hidden: !isRequested || !canResolveRefunds,
                },
                {
                  label: "View Receipt",
                  href: getReceiptPdfUrl(item.orderId),
                  newTab: true,
                  icon: <FileText className="w-3.5 h-3.5 text-slate-500" />,
                },
              ]}
            />
          );
        },
      },
    ],
    [canResolveRefunds, openReviewDrawer]
  );

  const handleExportCsv = useCallback(async () => {
    const data = await fetchAdminRefundsData(
      statusFilter,
      page,
      limit,
      debouncedSearch,
      sortBy,
      sortOrder,
      dateRange,
      true
    );
    const rows: AdminRefundItem[] = Array.isArray(data.refunds)
      ? data.refunds
      : [];
    downloadCsvFile("refunds", rows, [
      {
        header: "Invoice Number",
        accessor: (row) => row.order?.invoiceNumber || row.orderId,
      },
      {
        header: "Customer Name",
        accessor: (row) => row.order?.user?.name || "Customer",
      },
      {
        header: "Customer Email",
        accessor: (row) => row.order?.user?.email || "",
      },
      {
        header: "Order Amount (INR)",
        accessor: (row) => Number(row.order?.amount || 0).toFixed(2),
      },
      {
        header: "Refund Amount (INR)",
        accessor: (row) => Number(row.amount).toFixed(2),
      },
      {
        header: "Speed",
        accessor: (row) => row.speedProcessed || row.speedRequested,
      },
      { header: "Requested By", accessor: (row) => row.requestedBy },
      {
        header: "Status",
        accessor: (row) => getRefundStatusMeta(row.status).label,
      },
      { header: "Reason", accessor: (row) => row.reason },
      { header: "Admin Note", accessor: (row) => row.adminNote || "" },
      {
        header: "Razorpay Refund ID",
        accessor: (row) => row.razorpayRefundId || "",
      },
      { header: "RRN", accessor: (row) => row.rrn || "" },
      {
        header: "Requested At",
        accessor: (row) => formatDate(row.createdAt),
      },
    ]);
  }, [statusFilter, page, limit, debouncedSearch, sortBy, sortOrder, dateRange]);

  return (
    <div className="space-y-6 w-full">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-[28px] font-bold text-slate-900 tracking-tight">
            Refund Appeals &amp; History
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Review customer refund requests, approve partial/full payouts, and track bank RRNs
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 self-start sm:self-auto">
          {canDirectRefundOrders && (
            <Link
              href="/admin/orders"
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-sm font-semibold text-slate-700 shadow-2xs"
            >
              <span>Issue Direct Refund via Orders</span>
              <ExternalLink className="w-4 h-4" />
            </Link>
          )}

          <ExportCsvButton
            onExport={handleExportCsv}
            disabled={loading || pagination.totalCount === 0}
            onError={(msg) => setToast({ type: "error", message: msg })}
          />
        </div>
      </div>

      {toast && (
        <FormAlert
          type={toast.type}
          message={toast.message}
          onDismiss={() => setToast(null)}
        />
      )}

      {/* Summary Cards */}
      {!summaryLoaded && loading ? (
        <StatCardsSkeleton count={4} />
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <AdminStatCard
            label="Pending Appeals"
            value={summary.requested}
            tone="blue"
            icon={<Clock className="w-4 h-4" />}
            hint={<span>Awaiting admin review</span>}
          />

          <AdminStatCard
            label="Processed Refunds"
            value={summary.processed}
            tone="blue"
            icon={<CheckCircle2 className="w-4 h-4" />}
            hint={<span>Completed bank payouts</span>}
          />

          <AdminStatCard
            label="Rejected Appeals"
            value={summary.rejected}
            tone="blue"
            icon={<XCircle className="w-4 h-4" />}
            hint={<span>Declined refund requests</span>}
          />

          <AdminStatCard
            label="Total Refunded"
            value={formatINR(summary.totalRefundedAmount)}
            tone="blue"
            icon={<IndianRupee className="w-4 h-4" />}
            hint={<span>Across {summary.total} total requests</span>}
          />
        </div>
      )}

      {/* Filter Tabs + Table */}
      <AdminDataTable
        data={refunds}
        columns={refundColumns}
        getRowId={(row) => row.id}
        loading={loading}
        skeletonRows={6}
        skeletonCols={8}
        manualSorting
        sorting={sorting}
        onSortingChange={onSortingChange}
        onRowClick={(row) => setDetailRefund(row)}
        toolbar={
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-2.5">
              <SearchInput
                value={search}
                onChange={setSearch}
                placeholder="Search invoice, customer, RRN..."
              />

              <FilterSelect
                ariaLabel="Filter by refund status"
                value={statusFilter}
                onChange={(next) => {
                  if (next !== statusFilter) {
                    setLoading(true);
                    setPage(1);
                    setStatusFilter(next);
                  }
                }}
                options={FILTER_TABS.map((tab) => ({
                  value: tab.key,
                  label: tab.key === "all" ? "All Statuses" : tab.label,
                }))}
              />

              <DateRangeFilter
                ariaLabel="Filter refunds by date"
                value={dateRange}
                onChange={onDateRangeChange}
              />
            </div>

            <RefreshButton
              refreshing={refreshing}
              disabled={loading}
              ariaLabel="Refresh refunds"
              title="Refresh refunds"
              onClick={() => triggerRefresh(() => setRefunds([]))}
            />
          </div>
        }
        pagination={{
          page: pagination.page,
          limit: pagination.limit,
          totalCount: pagination.totalCount,
          totalPages: pagination.totalPages,
          itemLabel: "refunds",
          onPageChange,
          onLimitChange,
        }}
        emptyIcon={<RotateCcw className="w-5 h-5" />}
        emptyTitle="No refund records found"
        emptyDescription="There are no refund requests matching your current search or filter."
      />

      {/* Refund Details Slide-Over Drawer */}
      <RefundDetailDrawer
        refund={detailRefund}
        onClose={() => setDetailRefund(null)}
        onReview={
          canResolveRefunds
            ? (item) => openReviewDrawer(item as AdminRefundItem)
            : undefined
        }
      />

      {/* Right Slide-Over Drawer for Reviewing Customer Appeal */}
      <SlideOverDrawer
        isOpen={Boolean(reviewItem)}
        onClose={() => setReviewItem(null)}
        title="Review Refund Appeal"
        subtitle={reviewItem?.order?.invoiceNumber || reviewItem?.orderId}
        icon={<RotateCcw className="w-4 h-4" />}
        disabledClose={submitting}
        footer={
          reviewItem ? (
            <div className="flex items-center justify-end gap-2.5">
              <button
                type="button"
                disabled={submitting}
                onClick={() => setReviewItem(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-sm font-semibold text-slate-700 cursor-pointer disabled:opacity-50 transition-colors"
              >
                Cancel
              </button>
              <button
                type="submit"
                form="review-refund-form"
                disabled={submitting}
                className={`px-4 py-2 rounded-xl text-sm font-semibold text-white shadow-xs disabled:opacity-50 cursor-pointer transition-colors ${
                  action === "reject"
                    ? "bg-rose-600 hover:bg-rose-700"
                    : "bg-emerald-600 hover:bg-emerald-700"
                }`}
              >
                {submitting
                  ? "Processing..."
                  : action === "reject"
                  ? "Confirm Rejection"
                  : "Approve & Send Refund"}
              </button>
            </div>
          ) : undefined
        }
      >
        {reviewItem && (
          <form
            id="review-refund-form"
            noValidate
            onSubmit={handleResolve}
            className="p-6 space-y-5 text-sm"
          >
            <OrderRefundBalanceSummary
              orderAmount={Number(reviewItem.order?.amount || reviewItem.amount)}
              alreadyRefunded={Number(reviewItem.order?.refundedAmount || 0)}
              remainingRefundable={maxReviewRefundable}
              customerName={reviewItem.order?.user?.name || "Customer"}
            />

            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-slate-500">Customer Requested</span>
                <span className="font-bold text-blue-600">
                  {formatINR(Number(reviewItem.amount))}
                </span>
              </div>
              <div className="pt-2 border-t border-slate-200/70">
                <span className="text-slate-500 block mb-1">
                  Customer Reason:
                </span>
                <p className="text-slate-800 font-medium bg-white p-2.5 rounded-xl border border-slate-200/70 break-words [overflow-wrap:anywhere] whitespace-pre-wrap">
                  {reviewItem.reason}
                </p>
              </div>
            </div>

            <FormField label="Admin Decision">
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    setAction("approve");
                    setFieldErrors({});
                  }}
                  className={`p-3 rounded-xl border font-bold text-left cursor-pointer ${
                    action === "approve"
                      ? "border-emerald-600 bg-emerald-50 text-emerald-800"
                      : "border-slate-200 text-slate-600 hover:bg-slate-50"
                  }`}
                >
                  Approve &amp; Refund
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAction("reject");
                    setFieldErrors({});
                  }}
                  className={`p-3 rounded-xl border font-bold text-left cursor-pointer ${
                    action === "reject"
                      ? "border-rose-600 bg-rose-50 text-rose-800"
                      : "border-slate-200 text-slate-600 hover:bg-slate-50"
                  }`}
                >
                  Reject Appeal
                </button>
              </div>
            </FormField>

            {action === "approve" && (
              <>
                <FormField
                  label="Refund Amount (Full or Partial INR)"
                  requiredMark
                  error={fieldErrors.amount}
                  hint={`Adjust below ${formatINR(Number(reviewItem.amount))} to issue a partial refund instead.`}
                >
                  <input
                    type="number"
                    step="0.01"
                    value={approveAmount}
                    onChange={(e) => {
                      setApproveAmount(e.target.value);
                      if (fieldErrors.amount) {
                        setFieldErrors((prev) => ({ ...prev, amount: undefined }));
                      }
                    }}
                    className={getInputClassName(Boolean(fieldErrors.amount), "font-bold")}
                  />
                </FormField>

                <FormField label="Payout Speed">
                  <RefundSpeedSelector value={speed} onChange={setSpeed} />
                </FormField>
              </>
            )}

            <FormField
              label={
                action === "reject"
                  ? "Rejection Reason"
                  : "Admin Note (Optional)"
              }
              requiredMark={action === "reject"}
              error={fieldErrors.adminNote}
            >
              <textarea
                rows={3}
                value={adminNote}
                onChange={(e) => {
                  setAdminNote(e.target.value);
                  if (fieldErrors.adminNote) {
                    setFieldErrors((prev) => ({ ...prev, adminNote: undefined }));
                  }
                }}
                placeholder={
                  action === "reject"
                    ? "Explain why this refund request was declined..."
                    : "Optional note visible on the receipt..."
                }
                className={getInputClassName(Boolean(fieldErrors.adminNote))}
              />
            </FormField>

            {drawerError && <FormAlert message={drawerError} />}
          </form>
        )}
      </SlideOverDrawer>
    </div>
  );
}

export default function AdminRefundsPage() {
  return (
    <Suspense
      fallback={
        <div className="space-y-6 w-full">
          <StatCardsSkeleton count={4} />
        </div>
      }
    >
      <AdminRefundsContent />
    </Suspense>
  );
}
