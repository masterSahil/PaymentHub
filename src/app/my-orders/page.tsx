"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { formatINR } from "@/lib/utils";
import { TableSkeleton } from "@/components/Skeletons";
import { useAuth } from "@/context/AuthContext";
import { useToast } from "@/context/ToastContext";
import ActionMenu from "@/components/ui/ActionMenu";
import { FormAlert } from "@/components/ui/FormField";
import { OrderStatusBadge } from "@/components/ui/StatusBadge";
import RefundRequestDrawer from "@/components/RefundRequestDrawer";
import { computeClientRefundSummary } from "@/lib/refund-status";
import { Download, ArrowRight, Package, RotateCcw } from "lucide-react";

export const dynamic = "force-dynamic";

const PAGE_LIMIT = 10;

interface ReceiptOrder {
  id: string;
  _id?: string;
  invoiceNumber: string;
  amount: number | string;
  refundedAmount?: number | string;
  refunds?: Array<{ amount?: number | string; status: string }>;
  product?: { title?: string };
  status: string;
  createdAt: string;
}

function getPageItems(currentPage: number, totalPages: number): Array<number | "..."> {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, i) => i + 1);
  }
  const items: Array<number | "..."> = [1];
  const start = Math.max(2, currentPage - 1);
  const end = Math.min(totalPages - 1, currentPage + 1);
  if (start > 2) items.push("...");
  for (let p = start; p <= end; p++) items.push(p);
  if (end < totalPages - 1) items.push("...");
  items.push(totalPages);
  return items;
}

async function fetchMyOrdersData(page: number, signal?: AbortSignal) {
  const params = new URLSearchParams({
    page: String(page),
    limit: String(PAGE_LIMIT),
  });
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
  const [pagination, setPagination] = useState({
    page: 1,
    limit: PAGE_LIMIT,
    totalCount: 0,
    totalPages: 1,
  });

  const [refundTarget, setRefundTarget] = useState<{
    orderId: string;
    invoiceNumber: string;
    orderAmount: number;
    alreadyRefunded: number;
    remainingRefundable: number;
  } | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const fetchOrders = useCallback(async () => {
    try {
      const data = await fetchMyOrdersData(page);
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
  }, [page, refreshAuth]);

  useEffect(() => {
    const controller = new AbortController();
    fetchMyOrdersData(page, controller.signal)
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
  }, [page, refreshAuth]);

  const handlePageChange = (nextPage: number) => {
    const clamped = Math.max(1, Math.min(pagination.totalPages, nextPage));
    if (clamped === page) return;
    setLoading(true);
    setPage(clamped);
  };

  const startItem =
    pagination.totalCount === 0 ? 0 : (pagination.page - 1) * pagination.limit + 1;
  const endItem = Math.min(
    pagination.page * pagination.limit,
    pagination.totalCount
  );
  const pageItems = getPageItems(pagination.page, pagination.totalPages);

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

      <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-xs space-y-4">
        {loading ? (
          <TableSkeleton rows={10} cols={5} />
        ) : orders.length === 0 ? (
          <div className="py-12 text-center max-w-md mx-auto space-y-3">
            <Package className="w-12 h-12 text-slate-400 mx-auto" />
            <h2 className="text-base sm:text-lg font-bold text-slate-900">No Receipts Yet</h2>
            <p className="text-sm text-slate-500">
              Make a purchase using checkout to see your official receipts here.
            </p>
            <Link
              href="/#products"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold shadow-xs"
            >
              <span>Explore Products</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="border-b border-slate-100 text-slate-500 text-xs font-semibold uppercase tracking-wider">
                  <tr>
                    <th className="py-2.5 px-3">Receipt / Order</th>
                    <th className="py-2.5 px-3">Date</th>
                    <th className="py-2.5 px-3">Amount</th>
                    <th className="py-2.5 px-3">Status</th>
                    <th className="py-2.5 px-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {orders.map((order) => {
                    const orderId = order.id || order._id || "";
                    const statusLower = String(order.status || "").toLowerCase();
                    const isSuccess =
                      statusLower === "paid" ||
                      statusLower === "succeeded" ||
                      statusLower === "successful";
                    const isPartiallyRefunded =
                      statusLower === "partially_refunded";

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
                      <tr key={orderId} className="hover:bg-slate-50/70">
                        <td className="py-3.5 px-3">
                          <div className="font-bold text-slate-900">
                            {order.invoiceNumber}
                          </div>
                          {order.product?.title && (
                            <div className="text-xs text-slate-500 max-w-xs truncate mt-0.5">
                              {order.product.title}
                            </div>
                          )}
                        </td>

                        <td className="py-3.5 px-3 text-slate-500 whitespace-nowrap">
                          {new Date(order.createdAt).toLocaleDateString("en-IN", {
                            month: "short",
                            day: "numeric",
                            year: "numeric",
                            hour: "numeric",
                            minute: "2-digit",
                          })}
                        </td>

                        <td className="py-3.5 px-3">
                          <div className="font-extrabold text-slate-900">
                            {formatINR(Number(order.amount))}
                          </div>
                          {summary.processedAmount > 0 && (
                            <div className="text-xs font-semibold text-indigo-600 mt-0.5">
                              {formatINR(summary.processedAmount)} refunded
                            </div>
                          )}
                        </td>

                        <td className="py-3.5 px-3">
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
                        </td>

                        <td className="py-3.5 px-3 text-right">
                          <ActionMenu
                            ariaLabel={`Actions for receipt ${order.invoiceNumber}`}
                            items={[
                              {
                                label: "Download Receipt",
                                href: `/orders/${orderId}/receipt`,
                                icon: <Download className="w-3.5 h-3.5 text-slate-500" />,
                              },
                              {
                                label: "Request Refund",
                                onClick: () =>
                                  setRefundTarget({
                                    orderId,
                                    invoiceNumber: order.invoiceNumber,
                                    orderAmount: Number(order.amount),
                                    alreadyRefunded: summary.processedAmount,
                                    remainingRefundable:
                                      summary.remainingRefundable,
                                  }),
                                icon: <RotateCcw className="w-3.5 h-3.5" />,
                                variant: "primary",
                                hidden: !canRequestRefund,
                              },
                            ]}
                          />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Backend Pagination Controls */}
            <div className="pt-4 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-sm text-slate-500">
              <div>
                Showing {startItem}-{endItem} of {pagination.totalCount} receipts
              </div>
              <div className="flex items-center gap-1.5 flex-wrap">
                <button
                  type="button"
                  disabled={pagination.page <= 1 || loading}
                  onClick={() => handlePageChange(page - 1)}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-600 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                >
                  Prev
                </button>
                {pageItems.map((item, idx) =>
                  item === "..." ? (
                    <span
                      key={`ellipsis-${idx}`}
                      className="px-1.5 text-slate-400"
                    >
                      ...
                    </span>
                  ) : (
                    <button
                      key={item}
                      type="button"
                      disabled={loading}
                      onClick={() => handlePageChange(item)}
                      className={`px-3 py-1.5 rounded-lg font-semibold cursor-pointer ${
                        item === pagination.page
                          ? "bg-blue-600 text-white"
                          : "border border-slate-200 hover:bg-slate-50 text-slate-600"
                      }`}
                    >
                      {item}
                    </button>
                  )
                )}
                <button
                  type="button"
                  disabled={pagination.page >= pagination.totalPages || loading}
                  onClick={() => handlePageChange(page + 1)}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-600 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                >
                  Next
                </button>
              </div>
            </div>
          </>
        )}
      </div>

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
