"use client";

import React, { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import type { ColumnDef } from "@tanstack/react-table";
import { RotateCcw, RefreshCw, FileText, Eye } from "lucide-react";
import { TableSkeleton } from "@/components/Skeletons";
import AdminDataTable, { type AdminColumnMeta } from "@/components/ui/AdminDataTable";
import CopyButton from "@/components/ui/CopyButton";
import DateRangeFilter from "@/components/ui/DateRangeFilter";
import RefreshButton from "@/components/ui/RefreshButton";
import SearchInput from "@/components/ui/SearchInput";
import ActionMenu from "@/components/ui/ActionMenu";
import SlideOverDrawer from "@/components/ui/SlideOverDrawer";
import { FormAlert, FormField, getInputClassName } from "@/components/ui/FormField";
import { OrderStatusBadge } from "@/components/ui/StatusBadge";
import ExportCsvButton from "@/components/ui/ExportCsvButton";
import OrderDetailDrawer, {
  type OrderDetailRecord,
} from "@/components/admin/OrderDetailDrawer";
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
  getOrderStatusMeta,
} from "@/lib/refund-status";
import { formatDate, formatDateParts, formatINR, getErrorMessage } from "@/lib/utils";

export const dynamic = "force-dynamic";

type AdminOrderRow = OrderDetailRecord;

type RefundDrawerOrder = AdminOrderRow & { _remaining: number };

const VALID_ORDER_SORTS = new Set([
  "invoiceNumber",
  "customer",
  "product",
  "amount",
  "status",
  "createdAt",
]);

async function fetchAdminOrdersData(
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
    orders?: AdminOrderRow[];
    pagination?: {
      page: number;
      limit: number;
      totalCount: number;
      totalPages: number;
    };
    error?: string;
  }>(`/api/admin/orders?${params.toString()}`, { signal });
  if (!ok) {
    throw new Error(data.error || "Failed to load orders.");
  }
  return data;
}

function AdminOrdersContent() {
  const {
    page,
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
    searchParams,
  } = useAdminTableState({ validSortKeys: VALID_ORDER_SORTS });

  const [orders, setOrders] = useState<AdminOrderRow[]>([]);
  const [detailOrder, setDetailOrder] = useState<AdminOrderRow | null>(null);

  // Direct Refund Drawer state
  const [refundOrder, setRefundOrder] = useState<RefundDrawerOrder | null>(null);
  const [refundAmount, setRefundAmount] = useState("");
  const [refundSpeed, setRefundSpeed] = useState<"normal" | "optimum">("normal");
  const [refundReason, setRefundReason] = useState("");
  const [refundNote, setRefundNote] = useState("");
  const [refundSubmitting, setRefundSubmitting] = useState(false);
  const [refundFieldErrors, setRefundFieldErrors] = useState<{
    amount?: string;
    reason?: string;
  }>({});
  const [refundError, setRefundError] = useState<string | null>(null);
  const [toast, setToast] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);
  const { user } = useAuth();
  const canIssueRefund = hasPermission(
    user?.permissions,
    PERMISSIONS.ORDERS_REFUND
  );
  const canSyncOrders = hasPermission(
    user?.permissions,
    PERMISSIONS.RECONCILIATION_RUN
  );
  const canViewRefunds = hasPermission(
    user?.permissions,
    PERMISSIONS.REFUNDS_READ
  );

  const appToast = useToast();
  const { refreshNotifications } = useAdminNotifications();

  const openOrderId = (searchParams.get("open") || "").trim();
  useNotificationDeepLink(openOrderId ? `order:${openOrderId}` : "", async (isCurrent) => {
    try {
      const { ok, data } = await fetchJsonWithTimeout<{
        success?: boolean;
        order?: AdminOrderRow;
        error?: string;
      }>(`/api/admin/orders/${encodeURIComponent(openOrderId)}`);
      if (!isCurrent()) return;
      if (ok && data.success && data.order) {
        setDetailOrder(data.order);
      } else {
        appToast.warning("Order unavailable", data.error || "Could not open order details.");
      }
    } catch (err: unknown) {
      if (!isCurrent()) return;
      appToast.error("Failed to open order", getErrorMessage(err, "Failed to load order details."));
    }
  });

  const fetchOrders = useCallback(async () => {
    try {
      const data = await fetchAdminOrdersData(
        page,
        limit,
        debouncedSearch,
        sortBy,
        sortOrder,
        dateRange
      );
      if (Array.isArray(data.orders)) setOrders(data.orders);
      if (data.pagination) applyPagination(data.pagination);
    } catch (err: unknown) {
      setToast({
        type: "error",
        message: getErrorMessage(err, "Failed to load orders."),
      });
    } finally {
      setLoading(false);
    }
  }, [page, limit, debouncedSearch, sortBy, sortOrder, dateRange, applyPagination, setLoading]);

  useEffect(() => {
    const controller = new AbortController();
    fetchAdminOrdersData(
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
        if (Array.isArray(data.orders)) setOrders(data.orders);
        if (data.pagination) applyPagination(data.pagination);
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted || isAbortError(err)) return;
        setToast({
          type: "error",
          message: getErrorMessage(err, "Failed to load orders."),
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
    page,
    limit,
    debouncedSearch,
    sortBy,
    sortOrder,
    dateRange,
    refreshKey,
    applyPagination,
    setLoading,
    setRefreshing,
  ]);

  const openDirectRefundDrawer = useCallback((order: AdminOrderRow) => {
    const summary = computeClientRefundSummary(
      Number(order.amount),
      Number(order.refundedAmount ?? 0),
      order.refunds || []
    );
    setRefundOrder({ ...order, _remaining: summary.remainingRefundable });
    setRefundAmount(summary.remainingRefundable.toFixed(2));
    setRefundSpeed("normal");
    setRefundReason("");
    setRefundNote("");
    setRefundFieldErrors({});
    setRefundError(null);
  }, []);

  const handleDirectRefundSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!refundOrder) return;
    setRefundError(null);

    const nextErrors: { amount?: string; reason?: string } = {};
    const amountErr = validateRefundAmount(
      refundAmount,
      Number(refundOrder._remaining || 0)
    );
    if (amountErr) nextErrors.amount = amountErr;
    if (refundReason.trim().length > 0 && refundReason.trim().length < 3) {
      nextErrors.reason = "Reason must be at least 3 characters if provided.";
    }

    if (Object.keys(nextErrors).length > 0) {
      setRefundFieldErrors(nextErrors);
      return;
    }

    setRefundFieldErrors({});
    setRefundSubmitting(true);
    try {
      const parsedAmount = Number(refundAmount);
      const res = await fetch(`/api/admin/orders/${refundOrder.id}/refund`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          amount: Number(parsedAmount.toFixed(2)),
          speed: refundSpeed,
          reason: refundReason.trim() || "Admin initiated refund",
          adminNote: refundNote.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setRefundError(data.error || "Failed to initiate refund.");
        return;
      }

      const successMsg = data.message || "Refund initiated via Razorpay.";
      setToast({
        type: "success",
        message: successMsg,
      });
      appToast.success("Refund initiated", successMsg);
      void refreshNotifications({ silentToast: true });
      setRefundOrder(null);
      await fetchOrders();
    } catch (err: unknown) {
      const errMsg = getErrorMessage(err, "Network error initiating refund.");
      setRefundError(errMsg);
      appToast.error("Refund failed", errMsg);
    } finally {
      setRefundSubmitting(false);
    }
  };

  const handleSyncOrderStatus = useCallback(
    async (orderId: string) => {
      try {
        const res = await fetch("/api/admin/reconcile", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ orderId }),
        });
        const data = await res.json();
        if (!res.ok) {
          const errMsg = data.error || "Failed to sync order with Razorpay.";
          setToast({
            type: "error",
            message: errMsg,
          });
          appToast.error("Sync failed", errMsg);
          return;
        }
        const successMsg = data.message || "Order synced with Razorpay.";
        setToast({
          type: "success",
          message: successMsg,
        });
        appToast.success("Order synced", successMsg);
        void refreshNotifications({ silentToast: true });
        await fetchOrders();
      } catch (err: unknown) {
        const errMsg = getErrorMessage(err, "Network error syncing order.");
        setToast({
          type: "error",
          message: errMsg,
        });
        appToast.error("Sync failed", errMsg);
      }
    },
    [fetchOrders, appToast, refreshNotifications]
  );

  const columns = useMemo<ColumnDef<AdminOrderRow, unknown>[]>(
    () => [
      {
        accessorKey: "invoiceNumber",
        id: "invoiceNumber",
        header: "Order Reference",
        cell: ({ row }) => (
          <div className="inline-flex items-center gap-1 whitespace-nowrap">
            <span className="font-semibold text-slate-800">
              {row.original.invoiceNumber}
            </span>
            <CopyButton
              value={row.original.invoiceNumber}
              label="Invoice number"
            />
          </div>
        ),
      },
      {
        accessorFn: (row) => row.user?.name || "Customer",
        id: "customer",
        header: "Customer",
        cell: ({ row }) => {
          const email = row.original.paymentDetails?.email || row.original.user?.email;
          return (
            <div className="min-w-0">
              <div className="text-slate-700 font-medium truncate max-w-[140px]">
                {row.original.user?.name || "Customer"}
              </div>
              {email && (
                <div className="inline-flex items-center gap-1 max-w-[165px]">
                  <span className="text-xs text-slate-400 truncate">{email}</span>
                  <CopyButton value={email} label="Email address" />
                </div>
              )}
            </div>
          );
        },
      },
      {
        accessorFn: (row) => row.product?.title || "Product Purchase",
        id: "product",
        header: "Product",
        cell: ({ row }) => (
          <span className="text-slate-700 font-medium block max-w-[180px] xl:max-w-[240px] truncate">
            {row.original.product?.title || "Product Purchase"}
          </span>
        ),
      },
      {
        accessorKey: "amount",
        id: "amount",
        header: "Amount",
        cell: ({ row }) => {
          const order = row.original;
          const refundSummary = computeClientRefundSummary(
            Number(order.amount),
            Number(order.refundedAmount ?? 0),
            order.refunds || []
          );
          return (
            <div className="font-bold text-slate-900 tabular-nums whitespace-nowrap">
              <div>{formatINR(Number(order.amount))}</div>
              {refundSummary.processedAmount > 0 && (
                <div className="text-xs font-semibold text-indigo-600 mt-0.5">
                  {formatINR(refundSummary.processedAmount)} refunded
                </div>
              )}
            </div>
          );
        },
      },
      {
        accessorKey: "status",
        id: "status",
        header: "Status",
        cell: ({ row }) => {
          const order = row.original;
          const refundSummary = computeClientRefundSummary(
            Number(order.amount),
            Number(order.refundedAmount ?? 0),
            order.refunds || []
          );
          return (
            <div className="flex flex-col items-start gap-1">
              <OrderStatusBadge status={order.status} />
              {refundSummary.hasOpenRefund &&
                (canViewRefunds ? (
                  <Link
                    href="/admin/refunds"
                    className="text-xs font-semibold text-amber-700 hover:underline"
                  >
                    Appeal Open →
                  </Link>
                ) : (
                  <span className="text-xs font-semibold text-amber-700">
                    Appeal Open
                  </span>
                ))}
            </div>
          );
        },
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
        header: "Actions",
        enableSorting: false,
        meta: { align: "right" } satisfies AdminColumnMeta,
        cell: ({ row }) => {
          const order = row.original;
          const statusLower = String(order.status || "").toLowerCase();
          const refundSummary = computeClientRefundSummary(
            Number(order.amount),
            Number(order.refundedAmount ?? 0),
            order.refunds || []
          );
          const canDirectRefund =
            (statusLower === "paid" ||
              statusLower === "succeeded" ||
              statusLower === "partially_refunded") &&
            !refundSummary.hasOpenRefund &&
            refundSummary.remainingRefundable >= 1;

          return (
            <ActionMenu
              ariaLabel={`Actions for ${order.invoiceNumber}`}
              items={[
                {
                  label: "View Details",
                  onClick: () => setDetailOrder(order),
                  icon: <Eye className="w-3.5 h-3.5 text-slate-500" />,
                },
                {
                  label: "View Receipt",
                  href: getReceiptPdfUrl(order.id),
                  newTab: true,
                  icon: <FileText className="w-3.5 h-3.5 text-slate-500" />,
                },
                {
                  label: "Issue Refund",
                  onClick: () => openDirectRefundDrawer(order),
                  icon: <RotateCcw className="w-3.5 h-3.5" />,
                  variant: "primary",
                  hidden: !canDirectRefund || !canIssueRefund,
                },
                {
                  label: "Sync with Razorpay",
                  onClick: () => handleSyncOrderStatus(order.id),
                  icon: <RefreshCw className="w-3.5 h-3.5" />,
                  variant: "primary",
                  hidden:
                    !canSyncOrders ||
                    statusLower !== "pending" ||
                    !order.razorpayOrderId,
                },
              ]}
            />
          );
        },
      },
    ],
    [
      canIssueRefund,
      canSyncOrders,
      canViewRefunds,
      openDirectRefundDrawer,
      handleSyncOrderStatus,
    ]
  );

  const handleExportCsv = useCallback(async () => {
    const data = await fetchAdminOrdersData(
      page,
      limit,
      debouncedSearch,
      sortBy,
      sortOrder,
      dateRange,
      true
    );
    const rows: AdminOrderRow[] = Array.isArray(data.orders) ? data.orders : [];
    downloadCsvFile("orders", rows, [
      { header: "Order Reference", accessor: (row) => row.invoiceNumber },
      { header: "Customer Name", accessor: (row) => row.user?.name || "Customer" },
      { header: "Customer Email", accessor: (row) => row.user?.email || "" },
      {
        header: "Product",
        accessor: (row) => row.product?.title || "Product Purchase",
      },
      { header: "Amount (INR)", accessor: (row) => Number(row.amount).toFixed(2) },
      {
        header: "Refunded Amount (INR)",
        accessor: (row) =>
          computeClientRefundSummary(
            Number(row.amount),
            Number(row.refundedAmount ?? 0),
            row.refunds || []
          ).processedAmount.toFixed(2),
      },
      {
        header: "Status",
        accessor: (row) => getOrderStatusMeta(row.status).label,
      },
      { header: "Razorpay Order ID", accessor: (row) => row.razorpayOrderId || "" },
      {
        header: "Razorpay Payment ID",
        accessor: (row) => row.razorpayPaymentId || "",
      },
      {
        header: "Date & Time",
        accessor: (row) => formatDate(row.createdAt),
      },
    ]);
  }, [page, limit, debouncedSearch, sortBy, sortOrder, dateRange]);

  return (
    <div className="space-y-6 w-full">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-[28px] font-bold text-slate-900 tracking-tight">
            Orders &amp; Receipts
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            View and inspect customer orders and transaction receipts
          </p>
        </div>

        <ExportCsvButton
          onExport={handleExportCsv}
          disabled={loading || pagination.totalCount === 0}
          onError={(msg) => setToast({ type: "error", message: msg })}
        />
      </div>

      {toast && (
        <FormAlert
          type={toast.type}
          message={toast.message}
          onDismiss={() => setToast(null)}
        />
      )}

      {/* Orders Table Card */}
      <AdminDataTable
        data={orders}
        columns={columns}
        getRowId={(row) => row.id}
        loading={loading}
        skeletonRows={10}
        skeletonCols={7}
        manualSorting
        sorting={sorting}
        onSortingChange={onSortingChange}
        onRowClick={(row) => setDetailOrder(row)}
        toolbar={
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-2.5">
              <SearchInput
                value={search}
                onChange={setSearch}
                placeholder="Search invoice, customer, payment ID..."
                className="w-full sm:w-80"
              />
              <DateRangeFilter
                ariaLabel="Filter orders by date"
                value={dateRange}
                onChange={onDateRangeChange}
              />
            </div>

            <RefreshButton
              refreshing={refreshing}
              disabled={loading}
              ariaLabel="Refresh orders"
              title="Refresh orders"
              onClick={() => triggerRefresh(() => setOrders([]))}
            />
          </div>
        }
        emptyTitle="No orders found"
        emptyDescription="No orders matched your current search query."
        pagination={{
          page: pagination.page,
          limit: pagination.limit,
          totalCount: pagination.totalCount,
          totalPages: pagination.totalPages,
          itemLabel: "orders",
          onPageChange,
          onLimitChange,
        }}
      />

      {/* Order Details Drawer */}
      <OrderDetailDrawer
        order={detailOrder}
        onClose={() => setDetailOrder(null)}
        onIssueRefund={
          canIssueRefund ? (order) => openDirectRefundDrawer(order) : undefined
        }
        onSync={
          canSyncOrders
            ? (orderId) => {
                setDetailOrder(null);
                void handleSyncOrderStatus(orderId);
              }
            : undefined
        }
      />

      {/* Direct Refund Slide-Over Drawer */}
      <SlideOverDrawer
        isOpen={Boolean(refundOrder)}
        onClose={() => setRefundOrder(null)}
        title="Issue Direct Refund"
        subtitle={refundOrder?.invoiceNumber}
        icon={<RotateCcw className="w-4 h-4" />}
        disabledClose={refundSubmitting}
        footer={
          refundOrder ? (
            <div className="flex items-center justify-end gap-2.5">
              <button
                type="button"
                disabled={refundSubmitting}
                onClick={() => setRefundOrder(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-sm font-semibold text-slate-700 cursor-pointer disabled:opacity-50 transition-colors"
              >
                Cancel
              </button>
              <button
                type="submit"
                form="direct-refund-form"
                disabled={refundSubmitting}
                className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-sm font-semibold text-white shadow-xs disabled:opacity-50 cursor-pointer transition-colors"
              >
                {refundSubmitting ? "Processing..." : "Process Refund"}
              </button>
            </div>
          ) : undefined
        }
      >
        {refundOrder && (
          <form
            id="direct-refund-form"
            noValidate
            onSubmit={handleDirectRefundSubmit}
            className="p-6 space-y-5 text-sm"
          >
            <OrderRefundBalanceSummary
              orderAmount={Number(refundOrder.amount)}
              alreadyRefunded={Number(refundOrder.refundedAmount || 0)}
              remainingRefundable={Number(refundOrder._remaining || 0)}
              customerName={refundOrder.user?.name || "Customer"}
            />

            <FormField
              label="Refund Amount (Full or Partial INR)"
              requiredMark
              error={refundFieldErrors.amount}
            >
              <input
                type="number"
                step="0.01"
                value={refundAmount}
                onChange={(e) => {
                  setRefundAmount(e.target.value);
                  if (refundFieldErrors.amount) {
                    setRefundFieldErrors((prev) => ({
                      ...prev,
                      amount: undefined,
                    }));
                  }
                }}
                className={getInputClassName(
                  Boolean(refundFieldErrors.amount),
                  "font-bold"
                )}
              />
            </FormField>

            <FormField label="Refund Speed">
              <RefundSpeedSelector
                value={refundSpeed}
                onChange={setRefundSpeed}
              />
            </FormField>

            <FormField label="Reason" error={refundFieldErrors.reason}>
              <input
                type="text"
                value={refundReason}
                onChange={(e) => {
                  setRefundReason(e.target.value);
                  if (refundFieldErrors.reason) {
                    setRefundFieldErrors((prev) => ({
                      ...prev,
                      reason: undefined,
                    }));
                  }
                }}
                placeholder="e.g. Out of stock / billing adjustment"
                className={getInputClassName(Boolean(refundFieldErrors.reason))}
              />
            </FormField>

            <FormField label="Admin Note (Optional)">
              <textarea
                rows={3}
                value={refundNote}
                onChange={(e) => setRefundNote(e.target.value)}
                placeholder="Optional note shown on receipt history..."
                className={getInputClassName(false)}
              />
            </FormField>

            {refundError && <FormAlert message={refundError} />}
          </form>
        )}
      </SlideOverDrawer>
    </div>
  );
}

export default function AdminOrdersPage() {
  return (
    <Suspense
      fallback={
        <div className="bg-white rounded-2xl border border-slate-200/90 p-5">
          <TableSkeleton rows={10} cols={7} />
        </div>
      }
    >
      <AdminOrdersContent />
    </Suspense>
  );
}
