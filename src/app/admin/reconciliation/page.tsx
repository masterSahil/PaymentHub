"use client";

import React, { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import type { ColumnDef } from "@tanstack/react-table";
import {
  RefreshCw,
  Clock,
  RotateCcw,
  XCircle,
  Webhook,
  FileText,
  Eye,
} from "lucide-react";
import { StatCardsSkeleton } from "@/components/Skeletons";
import AdminStatCard from "@/components/ui/AdminStatCard";
import AdminDataTable, { type AdminColumnMeta } from "@/components/ui/AdminDataTable";
import SearchInput from "@/components/ui/SearchInput";
import ActionMenu from "@/components/ui/ActionMenu";
import CopyButton from "@/components/ui/CopyButton";
import DateRangeFilter from "@/components/ui/DateRangeFilter";
import RefreshButton from "@/components/ui/RefreshButton";
import { FormAlert } from "@/components/ui/FormField";
import { OrderStatusBadge, RefundStatusBadge } from "@/components/ui/StatusBadge";
import OrderDetailDrawer, {
  type OrderDetailRecord,
} from "@/components/admin/OrderDetailDrawer";
import RefundDetailDrawer, {
  type RefundDetailRecord,
} from "@/components/admin/RefundDetailDrawer";
import WebhookLogDetailDrawer, {
  type WebhookLogDetailRecord,
} from "@/components/admin/WebhookLogDetailDrawer";
import {
  appendDateRangeParams,
  parseDateRangeFromParams,
  parsePositiveInt,
  useTableControls,
  type TablePaginationState,
} from "@/hooks/useAdminTableState";
import { useNotificationDeepLink } from "@/hooks/useNotificationDeepLink";
import { useAuth } from "@/context/AuthContext";
import { useToast } from "@/context/ToastContext";
import { useAdminNotifications } from "@/context/AdminNotificationContext";
import { DEFAULT_ADMIN_PAGE_LIMIT, MAX_ADMIN_PAGE_LIMIT } from "@/lib/constants";
import { fetchJsonWithTimeout, isAbortError } from "@/lib/fetch-utils";
import { hasPermission, PERMISSIONS } from "@/lib/permissions";
import { getReceiptPdfUrl } from "@/lib/receipt-url";
import { formatDateParts, formatINR, getErrorMessage } from "@/lib/utils";

export const dynamic = "force-dynamic";

type ReconcilePendingOrder = OrderDetailRecord;
type ReconcilePendingRefund = RefundDetailRecord;
type ReconcileWebhookLog = WebhookLogDetailRecord;

const VALID_ORDERS_SORTS = new Set([
  "invoiceNumber",
  "customer",
  "razorpayOrderId",
  "amount",
  "status",
  "createdAt",
]);
const VALID_REFUNDS_SORTS = new Set(["order", "amount", "status", "createdAt"]);
const VALID_WEBHOOKS_SORTS = new Set(["event", "orderId", "createdAt"]);

function AdminReconciliationContent() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const ordersTable = useTableControls({
    initialPage: parsePositiveInt(searchParams.get("ordersPage"), 1),
    initialLimit: Math.min(
      MAX_ADMIN_PAGE_LIMIT,
      parsePositiveInt(searchParams.get("ordersLimit"), DEFAULT_ADMIN_PAGE_LIMIT)
    ),
    initialSearch: (searchParams.get("ordersSearch") || "").trim(),
    initialSortBy: VALID_ORDERS_SORTS.has(searchParams.get("ordersSortBy") || "")
      ? (searchParams.get("ordersSortBy") as string)
      : "createdAt",
    initialSortDesc: searchParams.get("ordersSortOrder") !== "asc",
    initialDateRange: parseDateRangeFromParams(searchParams, "orders"),
    emptySortingWhenDefault: true,
  });

  const refundsTable = useTableControls({
    initialPage: parsePositiveInt(searchParams.get("refundsPage"), 1),
    initialLimit: Math.min(
      MAX_ADMIN_PAGE_LIMIT,
      parsePositiveInt(searchParams.get("refundsLimit"), DEFAULT_ADMIN_PAGE_LIMIT)
    ),
    initialSearch: (searchParams.get("refundsSearch") || "").trim(),
    initialSortBy: VALID_REFUNDS_SORTS.has(searchParams.get("refundsSortBy") || "")
      ? (searchParams.get("refundsSortBy") as string)
      : "createdAt",
    initialSortDesc: searchParams.get("refundsSortOrder") !== "asc",
    initialDateRange: parseDateRangeFromParams(searchParams, "refunds"),
    emptySortingWhenDefault: true,
  });

  const webhooksTable = useTableControls({
    initialPage: parsePositiveInt(searchParams.get("webhooksPage"), 1),
    initialLimit: Math.min(
      MAX_ADMIN_PAGE_LIMIT,
      parsePositiveInt(searchParams.get("webhooksLimit"), DEFAULT_ADMIN_PAGE_LIMIT)
    ),
    initialSearch: (searchParams.get("webhooksSearch") || "").trim(),
    initialSortBy: VALID_WEBHOOKS_SORTS.has(searchParams.get("webhooksSortBy") || "")
      ? (searchParams.get("webhooksSortBy") as string)
      : "createdAt",
    initialSortDesc: searchParams.get("webhooksSortOrder") !== "asc",
    initialDateRange: parseDateRangeFromParams(searchParams, "webhooks"),
  });

  const [summary, setSummary] = useState({
    pendingOrdersCount: 0,
    pendingRefundsCount: 0,
    failedOrdersCount: 0,
    totalWebhookLogs: 0,
  });
  const [summaryLoaded, setSummaryLoaded] = useState(false);

  const [pendingOrders, setPendingOrders] = useState<ReconcilePendingOrder[]>([]);
  const [pendingRefunds, setPendingRefunds] = useState<ReconcilePendingRefund[]>([]);
  const [webhookLogs, setWebhookLogs] = useState<ReconcileWebhookLog[]>([]);
  const [detailOrder, setDetailOrder] = useState<ReconcilePendingOrder | null>(null);
  const [detailRefund, setDetailRefund] = useState<ReconcilePendingRefund | null>(null);
  const [detailWebhook, setDetailWebhook] = useState<ReconcileWebhookLog | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [toast, setToast] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);
  const { user } = useAuth();
  const canRunSync = hasPermission(
    user?.permissions,
    PERMISSIONS.RECONCILIATION_RUN
  );
  const appToast = useToast();
  const { refreshNotifications } = useAdminNotifications();

  const openOrderId = (searchParams.get("openOrder") || "").trim();
  const openRefundId = (searchParams.get("openRefund") || "").trim();
  const reconcileDeepLinkKey = openOrderId
    ? `order:${openOrderId}`
    : openRefundId
    ? `refund:${openRefundId}`
    : "";

  useNotificationDeepLink(reconcileDeepLinkKey, async (isCurrent) => {
    try {
      if (openOrderId) {
        const { ok, data } = await fetchJsonWithTimeout<{
          success?: boolean;
          order?: ReconcilePendingOrder;
          error?: string;
        }>(`/api/admin/reconcile?orderId=${encodeURIComponent(openOrderId)}`);
        if (!isCurrent()) return;
        if (ok && data.success && data.order) {
          setDetailOrder(data.order);
        } else {
          appToast.warning(
            "Order unavailable",
            data.error || "Could not open reconciled order details."
          );
        }
      } else if (openRefundId) {
        const { ok, data } = await fetchJsonWithTimeout<{
          success?: boolean;
          refund?: ReconcilePendingRefund;
          error?: string;
        }>(`/api/admin/reconcile?refundId=${encodeURIComponent(openRefundId)}`);
        if (!isCurrent()) return;
        if (ok && data.success && data.refund) {
          setDetailRefund(data.refund);
        } else {
          appToast.warning(
            "Refund unavailable",
            data.error || "Could not open reconciled refund details."
          );
        }
      }
    } catch (err: unknown) {
      if (!isCurrent()) return;
      appToast.error(
        "Failed to open details",
        getErrorMessage(err, "Could not load requested item.")
      );
    }
  });

  const {
    setLoading: setOrdersLoading,
    setRefreshing: setOrdersRefreshing,
    applyPagination: applyOrdersPagination,
  } = ordersTable;
  const {
    setLoading: setRefundsLoading,
    setRefreshing: setRefundsRefreshing,
    applyPagination: applyRefundsPagination,
  } = refundsTable;
  const {
    setLoading: setWebhooksLoading,
    setRefreshing: setWebhooksRefreshing,
    applyPagination: applyWebhooksPagination,
  } = webhooksTable;

  const loading =
    ordersTable.loading || refundsTable.loading || webhooksTable.loading;
  const refreshingAny =
    ordersTable.refreshing ||
    refundsTable.refreshing ||
    webhooksTable.refreshing;
  const refreshTrigger =
    ordersTable.refreshKey +
    refundsTable.refreshKey +
    webhooksTable.refreshKey;

  const setAllLoading = useCallback(
    (nextLoading: boolean) => {
      setOrdersLoading(nextLoading);
      setRefundsLoading(nextLoading);
      setWebhooksLoading(nextLoading);
    },
    [setOrdersLoading, setRefundsLoading, setWebhooksLoading]
  );

  // Persist all 3 tables' state into one unified URL query string
  useEffect(() => {
    const oSort = ordersTable.sorting[0];
    const rSort = refundsTable.sorting[0];
    const wSort = webhooksTable.sorting[0];
    const next = new URLSearchParams();

    if (ordersTable.page > 1) next.set("ordersPage", String(ordersTable.page));
    if (ordersTable.limit !== DEFAULT_ADMIN_PAGE_LIMIT) {
      next.set("ordersLimit", String(ordersTable.limit));
    }
    if (ordersTable.debouncedSearch) {
      next.set("ordersSearch", ordersTable.debouncedSearch);
    }
    if (oSort) {
      next.set("ordersSortBy", oSort.id);
      next.set("ordersSortOrder", oSort.desc ? "desc" : "asc");
    }
    appendDateRangeParams(next, ordersTable.dateRange, "orders", false);

    if (refundsTable.page > 1) next.set("refundsPage", String(refundsTable.page));
    if (refundsTable.limit !== DEFAULT_ADMIN_PAGE_LIMIT) {
      next.set("refundsLimit", String(refundsTable.limit));
    }
    if (refundsTable.debouncedSearch) {
      next.set("refundsSearch", refundsTable.debouncedSearch);
    }
    if (rSort) {
      next.set("refundsSortBy", rSort.id);
      next.set("refundsSortOrder", rSort.desc ? "desc" : "asc");
    }
    appendDateRangeParams(next, refundsTable.dateRange, "refunds", false);

    if (webhooksTable.page > 1) {
      next.set("webhooksPage", String(webhooksTable.page));
    }
    if (webhooksTable.limit !== DEFAULT_ADMIN_PAGE_LIMIT) {
      next.set("webhooksLimit", String(webhooksTable.limit));
    }
    if (webhooksTable.debouncedSearch) {
      next.set("webhooksSearch", webhooksTable.debouncedSearch);
    }
    if (wSort && (wSort.id !== "createdAt" || !wSort.desc)) {
      next.set("webhooksSortBy", wSort.id);
      next.set("webhooksSortOrder", wSort.desc ? "desc" : "asc");
    }
    appendDateRangeParams(next, webhooksTable.dateRange, "webhooks", false);

    const nextStr = next.toString();
    const currStr = searchParams.toString();
    if (nextStr !== currStr) {
      router.replace(nextStr ? `${pathname}?${nextStr}` : pathname, {
        scroll: false,
      });
    }
  }, [
    ordersTable.page,
    ordersTable.limit,
    ordersTable.debouncedSearch,
    ordersTable.dateRange,
    ordersTable.sorting,
    refundsTable.page,
    refundsTable.limit,
    refundsTable.debouncedSearch,
    refundsTable.dateRange,
    refundsTable.sorting,
    webhooksTable.page,
    webhooksTable.limit,
    webhooksTable.debouncedSearch,
    webhooksTable.dateRange,
    webhooksTable.sorting,
    pathname,
    router,
    searchParams,
  ]);

  const buildQueryString = useCallback(() => {
    const params = new URLSearchParams({
      ordersPage: String(ordersTable.page),
      ordersLimit: String(ordersTable.limit),
      ordersSortBy: ordersTable.sortBy,
      ordersSortOrder: ordersTable.sortOrder,
      refundsPage: String(refundsTable.page),
      refundsLimit: String(refundsTable.limit),
      refundsSortBy: refundsTable.sortBy,
      refundsSortOrder: refundsTable.sortOrder,
      webhooksPage: String(webhooksTable.page),
      webhooksLimit: String(webhooksTable.limit),
      webhooksSortBy: webhooksTable.sortBy,
      webhooksSortOrder: webhooksTable.sortOrder,
    });

    if (ordersTable.debouncedSearch) {
      params.set("ordersSearch", ordersTable.debouncedSearch);
    }
    if (refundsTable.debouncedSearch) {
      params.set("refundsSearch", refundsTable.debouncedSearch);
    }
    if (webhooksTable.debouncedSearch) {
      params.set("webhooksSearch", webhooksTable.debouncedSearch);
    }
    appendDateRangeParams(params, ordersTable.dateRange, "orders");
    appendDateRangeParams(params, refundsTable.dateRange, "refunds");
    appendDateRangeParams(params, webhooksTable.dateRange, "webhooks");
    return params.toString();
  }, [
    ordersTable.page,
    ordersTable.limit,
    ordersTable.debouncedSearch,
    ordersTable.dateRange,
    ordersTable.sortBy,
    ordersTable.sortOrder,
    refundsTable.page,
    refundsTable.limit,
    refundsTable.debouncedSearch,
    refundsTable.dateRange,
    refundsTable.sortBy,
    refundsTable.sortOrder,
    webhooksTable.page,
    webhooksTable.limit,
    webhooksTable.debouncedSearch,
    webhooksTable.dateRange,
    webhooksTable.sortBy,
    webhooksTable.sortOrder,
  ]);

  const applyData = useCallback(
    (data: Record<string, unknown>) => {
      if (data.summary && typeof data.summary === "object") {
        setSummary(
          data.summary as {
            pendingOrdersCount: number;
            pendingRefundsCount: number;
            failedOrdersCount: number;
            totalWebhookLogs: number;
          }
        );
        setSummaryLoaded(true);
      }
      if (Array.isArray(data.pendingOrders)) {
        setPendingOrders(data.pendingOrders as ReconcilePendingOrder[]);
      }
      if (data.ordersPagination && typeof data.ordersPagination === "object") {
        applyOrdersPagination(data.ordersPagination as TablePaginationState);
      }
      if (Array.isArray(data.pendingRefunds)) {
        setPendingRefunds(data.pendingRefunds as ReconcilePendingRefund[]);
      }
      if (data.refundsPagination && typeof data.refundsPagination === "object") {
        applyRefundsPagination(
          data.refundsPagination as TablePaginationState
        );
      }
      if (Array.isArray(data.recentWebhookLogs)) {
        setWebhookLogs(data.recentWebhookLogs as ReconcileWebhookLog[]);
      }
      if (
        data.webhooksPagination &&
        typeof data.webhooksPagination === "object"
      ) {
        applyWebhooksPagination(
          data.webhooksPagination as TablePaginationState
        );
      }
    },
    [
      applyOrdersPagination,
      applyRefundsPagination,
      applyWebhooksPagination,
    ]
  );

  const loadData = useCallback(async () => {
    try {
      const { ok, data } = await fetchJsonWithTimeout<Record<string, unknown>>(
        `/api/admin/reconcile?${buildQueryString()}`
      );
      if (!ok) {
        throw new Error(
          (typeof data.error === "string" && data.error) ||
            "Failed to load reconciliation queue."
        );
      }
      applyData(data);
    } catch (err: unknown) {
      setToast({
        type: "error",
        message: getErrorMessage(err, "Failed to load reconciliation queue."),
      });
    } finally {
      setAllLoading(false);
      setOrdersRefreshing(false);
      setRefundsRefreshing(false);
      setWebhooksRefreshing(false);
    }
  }, [
    buildQueryString,
    applyData,
    setAllLoading,
    setOrdersRefreshing,
    setRefundsRefreshing,
    setWebhooksRefreshing,
  ]);

  useEffect(() => {
    void refreshTrigger;
    const controller = new AbortController();
    fetchJsonWithTimeout<Record<string, unknown>>(
      `/api/admin/reconcile?${buildQueryString()}`,
      { signal: controller.signal }
    )
      .then(({ ok, data }) => {
        if (!ok) {
          throw new Error(
            (typeof data.error === "string" && data.error) ||
              "Failed to load reconciliation queue."
          );
        }
        if (!controller.signal.aborted) {
          applyData(data);
        }
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted && isAbortError(err)) return;
        if (!controller.signal.aborted) {
          setToast({
            type: "error",
            message: getErrorMessage(
              err,
              "Failed to load reconciliation queue."
            ),
          });
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setAllLoading(false);
          setOrdersRefreshing(false);
          setRefundsRefreshing(false);
          setWebhooksRefreshing(false);
        }
      });
    return () => {
      controller.abort();
    };
  }, [
    refreshTrigger,
    buildQueryString,
    applyData,
    setAllLoading,
    setOrdersRefreshing,
    setRefundsRefreshing,
    setWebhooksRefreshing,
  ]);

  const handleRunSync = useCallback(
    async (orderId?: string) => {
      setSyncing(true);
      setToast(null);
      try {
        const res = await fetch("/api/admin/reconcile", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(orderId ? { orderId } : {}),
        });
        const data = await res.json();
        if (!res.ok) {
          const errMsg = data.error || "Failed to run reconciliation sync.";
          setToast({
            type: "error",
            message: errMsg,
          });
          appToast.error("Reconciliation failed", errMsg);
          return;
        }

        const successMsg = data.message || "Reconciliation completed.";
        setToast({
          type: "success",
          message: successMsg,
        });
        appToast.success("Reconciliation completed", successMsg);
        void refreshNotifications({ silentToast: true });
        setAllLoading(true);
        await loadData();
      } catch (err: unknown) {
        const errMsg = getErrorMessage(err, "Network error during Razorpay sync.");
        setToast({
          type: "error",
          message: errMsg,
        });
        appToast.error("Reconciliation failed", errMsg);
      } finally {
        setSyncing(false);
      }
    },
    [loadData, setAllLoading, appToast, refreshNotifications]
  );

  const pendingOrderColumns = useMemo<ColumnDef<ReconcilePendingOrder, unknown>[]>(
    () => [
      {
        accessorKey: "invoiceNumber",
        id: "invoiceNumber",
        header: "Invoice",
        cell: ({ row }) => (
          <div className="inline-flex items-center gap-1">
            <span className="font-bold text-slate-900">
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
        cell: ({ row }) => (
          <span className="text-slate-600">
            {row.original.user?.name || "Customer"}
          </span>
        ),
      },
      {
        accessorKey: "razorpayOrderId",
        id: "razorpayOrderId",
        header: "Razorpay Order ID",
        cell: ({ row }) => (
          <span className="font-mono text-xs text-slate-500">
            {row.original.razorpayOrderId || "—"}
          </span>
        ),
      },
      {
        accessorKey: "amount",
        id: "amount",
        header: "Amount",
        cell: ({ row }) => (
          <span className="font-bold text-slate-900 tabular-nums">
            {formatINR(Number(row.original.amount))}
          </span>
        ),
      },
      {
        accessorKey: "status",
        id: "status",
        header: "Status",
        cell: ({ row }) => <OrderStatusBadge status={row.original.status} />,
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
          return (
            <ActionMenu
              ariaLabel={`Sync actions for ${order.invoiceNumber}`}
              items={[
                {
                  label: "View Details",
                  onClick: () => setDetailOrder(order),
                  icon: <Eye className="w-3.5 h-3.5 text-slate-500" />,
                },
                {
                  label: "Sync Status",
                  onClick: () => handleRunSync(order.id),
                  icon: <RefreshCw className="w-3.5 h-3.5" />,
                  variant: "primary",
                  hidden: !canRunSync || !order.razorpayOrderId,
                },
                {
                  label: "View Receipt",
                  href: getReceiptPdfUrl(order.id),
                  newTab: true,
                  icon: <FileText className="w-3.5 h-3.5 text-slate-500" />,
                },
              ]}
            />
          );
        },
      },
    ],
    [canRunSync, handleRunSync]
  );

  const pendingRefundColumns = useMemo<ColumnDef<ReconcilePendingRefund, unknown>[]>(
    () => [
      {
        accessorFn: (row) => row.order?.invoiceNumber || row.orderId,
        id: "order",
        header: "Order",
        cell: ({ row }) => {
          const ref = row.original;
          const inv = ref.order?.invoiceNumber || "";
          return (
            <div>
              <div className="inline-flex items-center gap-1">
                <span className="font-bold text-slate-900">
                  {inv || ref.orderId}
                </span>
                {inv && <CopyButton value={inv} label="Invoice number" />}
              </div>
              <div className="text-xs font-mono text-slate-400">
                {ref.razorpayRefundId || "—"}
              </div>
            </div>
          );
        },
      },
      {
        accessorKey: "amount",
        id: "amount",
        header: "Amount",
        cell: ({ row }) => (
          <span className="font-bold text-slate-900 tabular-nums">
            {formatINR(Number(row.original.amount))}
          </span>
        ),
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
        header: "Actions",
        enableSorting: false,
        meta: { align: "right" } satisfies AdminColumnMeta,
        cell: ({ row }) => {
          const ref = row.original;
          return (
            <ActionMenu
              ariaLabel={`Actions for refund ${ref.order?.invoiceNumber || ref.id}`}
              items={[
                {
                  label: "View Details",
                  onClick: () => setDetailRefund(ref),
                  icon: <Eye className="w-3.5 h-3.5 text-slate-500" />,
                },
                {
                  label: "Sync Status",
                  onClick: () => handleRunSync(ref.orderId),
                  icon: <RefreshCw className="w-3.5 h-3.5" />,
                  variant: "primary",
                  hidden: !canRunSync,
                },
                {
                  label: "View Receipt",
                  href: getReceiptPdfUrl(ref.orderId),
                  newTab: true,
                  icon: <FileText className="w-3.5 h-3.5 text-slate-500" />,
                },
              ]}
            />
          );
        },
      },
    ],
    [canRunSync, handleRunSync]
  );

  const webhookColumns = useMemo<ColumnDef<ReconcileWebhookLog, unknown>[]>(
    () => [
      {
        accessorKey: "event",
        id: "event",
        header: "Event",
        cell: ({ row }) => (
          <span className="font-mono font-semibold text-slate-800 text-xs">
            {row.original.event}
          </span>
        ),
      },
      {
        accessorFn: (row) => row.orderId || row.chargeId || "—",
        id: "orderId",
        header: "Order ID",
        cell: ({ row }) => (
          <span className="font-mono text-xs text-slate-500">
            {row.original.orderId || row.original.chargeId || "—"}
          </span>
        ),
      },
      {
        accessorKey: "createdAt",
        id: "createdAt",
        header: "Received",
        meta: {
          tdClassName: "whitespace-nowrap",
        } satisfies AdminColumnMeta,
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
        id: "actions",
        header: "Actions",
        enableSorting: false,
        meta: { align: "right" } satisfies AdminColumnMeta,
        cell: ({ row }) => (
          <ActionMenu
            ariaLabel={`Actions for webhook ${row.original.event}`}
            items={[
              {
                label: "View Details",
                onClick: () => setDetailWebhook(row.original),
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
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-[28px] font-bold text-slate-900 tracking-tight">
            Payment Reconciliation
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Verify stuck pending orders &amp; processing refunds directly against Razorpay APIs
          </p>
        </div>

        {canRunSync && (
          <button
            type="button"
            disabled={syncing || loading}
            onClick={() => handleRunSync()}
            className="px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold flex items-center gap-2 shadow-xs transition-colors cursor-pointer disabled:opacity-60 self-start"
          >
            <RefreshCw className={`w-4 h-4 ${syncing ? "animate-spin" : ""}`} />
            <span>{syncing ? "Syncing Razorpay..." : "Run Razorpay Sync Now"}</span>
          </button>
        )}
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
            label="Pending Orders"
            value={summary.pendingOrdersCount}
            tone="blue"
            icon={<Clock className="w-4 h-4" />}
            hint={<span>Awaiting gateway confirmation</span>}
          />

          <AdminStatCard
            label="Processing Refunds"
            value={summary.pendingRefundsCount}
            tone="blue"
            icon={<RotateCcw className="w-4 h-4" />}
            hint={<span>In Razorpay payout queue</span>}
          />

          <AdminStatCard
            label="Failed Orders"
            value={summary.failedOrdersCount}
            tone="blue"
            icon={<XCircle className="w-4 h-4" />}
            hint={<span>Declined or abandoned attempts</span>}
          />

          <AdminStatCard
            label="Webhooks Logged"
            value={summary.totalWebhookLogs}
            tone="blue"
            icon={<Webhook className="w-4 h-4" />}
            hint={<span>Recorded gateway events</span>}
          />
        </div>
      )}

      {/* Pending Orders Awaiting Confirmation */}
      <AdminDataTable
        data={pendingOrders}
        columns={pendingOrderColumns}
        getRowId={(row) => row.id}
        loading={loading}
        skeletonRows={4}
        skeletonCols={7}
        manualSorting
        sorting={ordersTable.sorting}
        onSortingChange={ordersTable.onSortingChange}
        onRowClick={(row) => setDetailOrder(row)}
        toolbar={
          <div className="flex flex-wrap items-center gap-2.5">
            <SearchInput
              value={ordersTable.search}
              onChange={ordersTable.setSearch}
              placeholder="Search pending orders (invoice, customer, order ID)..."
              className="w-full sm:w-80"
            />
            <DateRangeFilter
              ariaLabel="Filter pending orders by date"
              value={ordersTable.dateRange}
              onChange={ordersTable.onDateRangeChange}
            />
            <div className="ml-auto">
              <RefreshButton
                refreshing={ordersTable.refreshing}
                disabled={loading || refreshingAny}
                onClick={() => {
                  if (loading || refreshingAny) return;
                  ordersTable.triggerRefresh(() => setPendingOrders([]));
                }}
                ariaLabel="Refresh pending orders"
                title="Refresh pending orders"
              />
            </div>
          </div>
        }
        pagination={{
          page: ordersTable.pagination.page,
          limit: ordersTable.pagination.limit,
          totalCount: ordersTable.pagination.totalCount,
          totalPages: ordersTable.pagination.totalPages,
          itemLabel: "orders",
          onPageChange: ordersTable.onPageChange,
          onLimitChange: ordersTable.onLimitChange,
        }}
        emptyIcon={<Clock className="w-5 h-5" />}
        emptyTitle="All orders reconciled"
        emptyDescription="No pending orders matched your search or are waiting for verification."
      />

      {/* Processing Refunds + Recent Webhook Logs */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
        <AdminDataTable
          data={pendingRefunds}
          columns={pendingRefundColumns}
          getRowId={(row) => row.id}
          loading={loading}
          skeletonRows={4}
          skeletonCols={5}
          manualSorting
          sorting={refundsTable.sorting}
          onSortingChange={refundsTable.onSortingChange}
          onRowClick={(row) => setDetailRefund(row)}
          toolbar={
            <div className="flex flex-wrap items-center gap-2.5">
              <SearchInput
                value={refundsTable.search}
                onChange={refundsTable.setSearch}
                placeholder="Search processing refunds (invoice, ID)..."
                className="flex-1 min-w-[200px]"
              />
              <DateRangeFilter
                ariaLabel="Filter processing refunds by date"
                value={refundsTable.dateRange}
                onChange={refundsTable.onDateRangeChange}
              />
              <RefreshButton
                refreshing={refundsTable.refreshing}
                disabled={loading || refreshingAny}
                onClick={() => {
                  if (loading || refreshingAny) return;
                  refundsTable.triggerRefresh(() => setPendingRefunds([]));
                }}
                ariaLabel="Refresh processing refunds"
                title="Refresh processing refunds"
              />
            </div>
          }
          pagination={{
            page: refundsTable.pagination.page,
            limit: refundsTable.pagination.limit,
            totalCount: refundsTable.pagination.totalCount,
            totalPages: refundsTable.pagination.totalPages,
            itemLabel: "refunds",
            onPageChange: refundsTable.onPageChange,
            onLimitChange: refundsTable.onLimitChange,
          }}
          emptyIcon={<RotateCcw className="w-5 h-5" />}
          emptyTitle="No pending refunds"
          emptyDescription="No refunds are awaiting bank settlement."
        />

        <AdminDataTable
          data={webhookLogs}
          columns={webhookColumns}
          getRowId={(row) => row.id}
          loading={loading}
          skeletonRows={5}
          skeletonCols={4}
          manualSorting
          sorting={webhooksTable.sorting}
          onSortingChange={webhooksTable.onSortingChange}
          onRowClick={(row) => setDetailWebhook(row)}
          toolbar={
            <div className="flex flex-wrap items-center gap-2.5">
              <SearchInput
                value={webhooksTable.search}
                onChange={webhooksTable.setSearch}
                placeholder="Search webhooks (event or order ID)..."
                className="flex-1 min-w-[200px]"
              />
              <DateRangeFilter
                ariaLabel="Filter webhook logs by date"
                value={webhooksTable.dateRange}
                onChange={webhooksTable.onDateRangeChange}
              />
              <RefreshButton
                refreshing={webhooksTable.refreshing}
                disabled={loading || refreshingAny}
                onClick={() => {
                  if (loading || refreshingAny) return;
                  webhooksTable.triggerRefresh(() => setWebhookLogs([]));
                }}
                ariaLabel="Refresh webhook logs"
                title="Refresh webhook logs"
              />
            </div>
          }
          pagination={{
            page: webhooksTable.pagination.page,
            limit: webhooksTable.pagination.limit,
            totalCount: webhooksTable.pagination.totalCount,
            totalPages: webhooksTable.pagination.totalPages,
            itemLabel: "events",
            onPageChange: webhooksTable.onPageChange,
            onLimitChange: webhooksTable.onLimitChange,
          }}
          emptyIcon={<Webhook className="w-5 h-5" />}
          emptyTitle="No webhook events yet"
          emptyDescription="Razorpay webhook deliveries matching your filter will appear here."
        />
      </div>

      <OrderDetailDrawer
        order={detailOrder}
        onClose={() => setDetailOrder(null)}
        syncing={syncing}
        onSync={
          canRunSync
            ? (orderId) => {
                setDetailOrder(null);
                void handleRunSync(orderId);
              }
            : undefined
        }
      />

      <RefundDetailDrawer
        refund={detailRefund}
        onClose={() => setDetailRefund(null)}
        syncing={syncing}
        onSync={
          canRunSync
            ? (orderId) => {
                setDetailRefund(null);
                void handleRunSync(orderId);
              }
            : undefined
        }
      />

      <WebhookLogDetailDrawer
        log={detailWebhook}
        onClose={() => setDetailWebhook(null)}
      />
    </div>
  );
}

export default function AdminReconciliationPage() {
  return (
    <Suspense
      fallback={
        <div className="space-y-6 w-full">
          <StatCardsSkeleton count={4} />
        </div>
      }
    >
      <AdminReconciliationContent />
    </Suspense>
  );
}
