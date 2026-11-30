"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import type { ColumnDef, SortingState } from "@tanstack/react-table";
import { Download, ArrowRight, Package, RotateCcw, Eye } from "lucide-react";
import AdminDataTable, { type AdminColumnMeta } from "@/components/ui/AdminDataTable";
import ActionMenu from "@/components/ui/ActionMenu";
import CopyButton from "@/components/ui/CopyButton";
import DateRangeFilter from "@/components/ui/DateRangeFilter";
import { FormAlert } from "@/components/ui/FormField";
import { OrderStatusBadge } from "@/components/ui/StatusBadge";
import OrderDetailDrawer, {
  type OrderDetailRecord,
} from "@/components/admin/OrderDetailDrawer";
import RefundRequestDrawer from "@/components/RefundRequestDrawer";
import { useAuth } from "@/context/AuthContext";
import { useToast } from "@/context/ToastContext";
import {
  appendDateRangeParams,
  type DateRangeValue,
} from "@/hooks/useAdminTableState";
import { computeClientRefundSummary } from "@/lib/refund-status";
import { formatDateParts, formatINR } from "@/lib/utils";

export const dynamic = "force-dynamic";

const PAGE_LIMIT = 10;

type ReceiptOrder = OrderDetailRecord & {
  _id?: string;
};

async function fetchMyOrdersData(
  page: number,
  sortBy: string,
  sortOrder: "asc" | "desc",
  dateRange: DateRangeValue,
  signal?: AbortSignal
) {
  const params = new URLSearchParams({
    page: String(page),
    limit: String(PAGE_LIMIT),
    sortBy,
    sortOrder,
  });
  appendDateRangeParams(params, dateRange);

  const res = await fetch(`/api/orders/my-orders?${params.toString()}`, {
    signal,
    cache: "no-store",
  });
  const data = await res.json();
  if (!res.ok) {
    const err = new Error(data.error || "Failed to load receipts.") as Error & {
      status?: number;
    };
    err.status = res.status;
    throw err;
  }
  return data;
}

export default function MyReceiptsPage() {
  const { refreshAuth } = useAuth();
  const appToast = useToast();
  const [orders, setOrders] = useState<ReceiptOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [sorting, setSorting] = useState<SortingState>([
    { id: "createdAt", desc: true },
  ]);
  const [dateRange, setDateRange] = useState<DateRangeValue>({
    preset: "all",
    startDate: "",
    endDate: "",
  });
  const [pagination, setPagination] = useState({
    page: 1,
    limit: PAGE_LIMIT,
    totalCount: 0,
    totalPages: 1,
  });

  const [detailOrder, setDetailOrder] = useState<ReceiptOrder | null>(null);
  const [refundTarget, setRefundTarget] = useState<{
    orderId: string;
    invoiceNumber: string;
    orderAmount: number;
    alreadyRefunded: number;
    remainingRefundable: number;
  } | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const activeSort = sorting[0];
  const sortBy = activeSort?.id || "createdAt";
  const sortOrder: "asc" | "desc" = activeSort
    ? activeSort.desc
      ? "desc"
      : "asc"
    : "desc";

  const fetchOrders = useCallback(async () => {
    try {
      const data = await fetchMyOrdersData(page, sortBy, sortOrder, dateRange);
      if (Array.isArray(data.orders)) setOrders(data.orders);
      if (data.pagination) setPagination(data.pagination);
    } catch (err: unknown) {
      if ((err as { status?: number })?.status === 401) {
        await refreshAuth();
        return;
      }
      console.error("[My Orders Fetch Error]", err);
    } finally {
      setLoading(false);
    }
  }, [page, sortBy, sortOrder, dateRange, refreshAuth]);

  useEffect(() => {
    const controller = new AbortController();
    fetchMyOrdersData(page, sortBy, sortOrder, dateRange, controller.signal)
      .then((data) => {
        if (Array.isArray(data.orders)) setOrders(data.orders);
        if (data.pagination) setPagination(data.pagination);
      })
      .catch((err: unknown) => {
        const isAbort = err instanceof Error && err.name === "AbortError";
        if (!isAbort) {
          if ((err as { status?: number })?.status === 401) {
            void refreshAuth();
            return;
          }
          console.error("[My Orders Fetch Error]", err);
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      });
    return () => controller.abort();
  }, [page, sortBy, sortOrder, dateRange, refreshAuth]);

  const openRefundDrawerForOrder = useCallback((order: ReceiptOrder) => {
    const orderId = order.id || order._id || "";
    const summary = computeClientRefundSummary(
      Number(order.amount),
      Number(order.refundedAmount || 0),
      order.refunds || []
    );
    setRefundTarget({
      orderId,
      invoiceNumber: order.invoiceNumber,
      orderAmount: Number(order.amount),
      alreadyRefunded: summary.processedAmount,
      remainingRefundable: summary.remainingRefundable,
    });
  }, []);

  const columns = useMemo<ColumnDef<ReceiptOrder, unknown>[]>(
    () => [
      {
        accessorKey: "invoiceNumber",
        id: "invoiceNumber",
        header: "Receipt / Order",
        cell: ({ row }) => {
          const order = row.original;
          return (
            <div>
              <div className="inline-flex items-center gap-1">
                <span className="font-bold text-slate-900">
                  {order.invoiceNumber}
                </span>
                <CopyButton
                  value={order.invoiceNumber}
                  label="Invoice number"
                />
              </div>
              {order.product?.title && (
                <div className="text-xs text-slate-500 max-w-xs truncate mt-0.5">
                  {order.product.title}
                </div>
              )}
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
        accessorKey: "amount",
        id: "amount",
        header: "Amount",
        cell: ({ row }) => {
          const order = row.original;
          const summary = computeClientRefundSummary(
            Number(order.amount),
            Number(order.refundedAmount || 0),
            order.refunds || []
          );
          return (
            <div>
              <div className="font-extrabold text-slate-900 tabular-nums">
                {formatINR(Number(order.amount))}
              </div>
              {summary.processedAmount > 0 && (
                <div className="text-xs font-semibold text-indigo-600 mt-0.5">
                  {formatINR(summary.processedAmount)} refunded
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
          const statusLower = String(order.status || "").toLowerCase();
          const isSuccess =
            statusLower === "paid" ||
            statusLower === "succeeded" ||
            statusLower === "successful";
          const summary = computeClientRefundSummary(
            Number(order.amount),
            Number(order.refundedAmount || 0),
            order.refunds || []
          );
          return (
            <div className="flex flex-col items-start gap-1">
              <OrderStatusBadge
                status={order.status}
                labelOverride={isSuccess ? "Successful" : undefined}
              />
              {summary.hasOpenRefund && (
                <span className="text-xs font-semibold text-amber-700">
                  Refund Requested
                </span>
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
          const orderId = order.id || order._id || "";
          const statusLower = String(order.status || "").toLowerCase();
          const isSuccess =
            statusLower === "paid" ||
            statusLower === "succeeded" ||
            statusLower === "successful";
          const isPartiallyRefunded = statusLower === "partially_refunded";
          const summary = computeClientRefundSummary(
            Number(order.amount),
            Number(order.refundedAmount || 0),
            order.refunds || []
          );
          const canRequestRefund =
            (isSuccess || isPartiallyRefunded) &&
            !summary.hasOpenRefund &&
            summary.remainingRefundable >= 1;

          return (
            <ActionMenu
              ariaLabel={`Actions for receipt ${order.invoiceNumber}`}
              items={[
                {
                  label: "View Details",
                  onClick: () => setDetailOrder(order),
                  icon: <Eye className="w-3.5 h-3.5 text-slate-500" />,
                },
                {
                  label: "Download Receipt",
                  href: `/orders/${orderId}/receipt`,
                  icon: <Download className="w-3.5 h-3.5 text-slate-500" />,
                },
                {
                  label: "Request Refund",
                  onClick: () => openRefundDrawerForOrder(order),
                  icon: <RotateCcw className="w-3.5 h-3.5" />,
                  variant: "primary",
                  hidden: !canRequestRefund,
                },
              ]}
            />
          );
        },
      },
    ],
    [openRefundDrawerForOrder]
  );

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900">
          My Receipts
        </h1>
        <p className="text-sm text-slate-500 mt-1">
          Access your transaction history, download GST receipts, or request refunds for paid orders
        </p>
      </div>

      {toast && (
        <FormAlert
          type="success"
          message={toast}
          onDismiss={() => setToast(null)}
        />
      )}

      <AdminDataTable
        data={orders}
        columns={columns}
        getRowId={(row) => row.id || row._id || row.invoiceNumber}
        loading={loading}
        skeletonRows={6}
        skeletonCols={5}
        manualSorting
        sorting={sorting}
        onSortingChange={(next) => {
          setLoading(true);
          setPage(1);
          setSorting(next);
        }}
        onRowClick={(row) => setDetailOrder(row)}
        toolbar={
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <DateRangeFilter
              ariaLabel="Filter receipts by date"
              value={dateRange}
              onChange={(next) => {
                setLoading(true);
                setPage(1);
                setDateRange(next);
              }}
            />
          </div>
        }
        pagination={{
          page: pagination.page,
          limit: pagination.limit,
          totalCount: pagination.totalCount,
          totalPages: pagination.totalPages,
          itemLabel: "receipts",
          onPageChange: (nextPage) => {
            setLoading(true);
            setPage(nextPage);
          },
        }}
        emptyIcon={<Package className="w-6 h-6 text-slate-400" />}
        emptyTitle="No Receipts Found"
        emptyDescription={
          dateRange.preset !== "all"
            ? "No receipts matched your selected date filter."
            : "Make a purchase using checkout to see your official receipts here."
        }
        emptyAction={
          dateRange.preset === "all" ? (
            <Link
              href="/#products"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold shadow-xs"
            >
              <span>Explore Products</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          ) : undefined
        }
      />

      <OrderDetailDrawer
        order={detailOrder}
        onClose={() => setDetailOrder(null)}
        onRequestRefund={(order) => openRefundDrawerForOrder(order as ReceiptOrder)}
      />

      {refundTarget && (
        <RefundRequestDrawer
          isOpen={Boolean(refundTarget)}
          onClose={() => setRefundTarget(null)}
          orderId={refundTarget.orderId}
          invoiceNumber={refundTarget.invoiceNumber}
          orderAmount={refundTarget.orderAmount}
          alreadyRefunded={refundTarget.alreadyRefunded}
          remainingRefundable={refundTarget.remainingRefundable}
          onSubmitted={async () => {
            const msg = `Refund appeal submitted for ${refundTarget.invoiceNumber}. Admin will review it shortly.`;
            setToast(msg);
            appToast.success("Refund request submitted", msg);
            await fetchOrders();
          }}
        />
      )}
    </div>
  );
}
