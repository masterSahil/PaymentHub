"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Search, RotateCcw, RefreshCw, FileText, X } from "lucide-react";
import { TableSkeleton } from "@/components/Skeletons";
import ActionMenu from "@/components/ui/ActionMenu";
import SlideOverDrawer from "@/components/ui/SlideOverDrawer";
import { FormAlert, FormField, getInputClassName } from "@/components/ui/FormField";
import {
  OrderRefundBalanceSummary,
  RefundSpeedSelector,
  validateRefundAmount,
} from "@/components/RefundFormControls";
import {
  computeClientRefundSummary,
  getOrderStatusMeta,
  type ClientRefundLike,
} from "@/lib/refund-status";
import { formatINR, getErrorMessage } from "@/lib/utils";

export const dynamic = "force-dynamic";

const PAGE_LIMIT = 10;

interface AdminOrderRow {
  id: string;
  invoiceNumber: string;
  amount: number;
  refundedAmount?: number | null;
  status: string;
  razorpayOrderId?: string | null;
  createdAt: string;
  user?: { name?: string };
  product?: { title?: string };
  refunds?: ClientRefundLike[];
}

type RefundDrawerOrder = AdminOrderRow & { _remaining: number };

async function fetchAdminOrdersData(
  page: number,
  search: string,
  signal?: AbortSignal
) {
  const params = new URLSearchParams({
    page: String(page),
    limit: String(PAGE_LIMIT),
  });
  if (search) {
    params.set("search", search);
  }
  const res = await fetch(`/api/admin/orders?${params.toString()}`, {
    signal,
    cache: "no-store",
  });
  return res.json();
}

export default function AdminOrdersPage() {
  const [orders, setOrders] = useState<AdminOrderRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState({
    page: 1,
    limit: PAGE_LIMIT,
    totalCount: 0,
    totalPages: 1,
  });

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
  const [toast, setToast] = useState<string | null>(null);

  // Debounce search and reset to page 1
  useEffect(() => {
    const timer = setTimeout(() => {
      setPage(1);
      setDebouncedSearch(search.trim());
    }, 300);
    return () => clearTimeout(timer);
  }, [search]);

  const fetchOrders = useCallback(async () => {
    try {
      const data = await fetchAdminOrdersData(page, debouncedSearch);
      if (Array.isArray(data.orders)) setOrders(data.orders);
      if (data.pagination) setPagination(data.pagination);
    } catch (err) {
      console.error("[Admin Orders Fetch Error]", err);
    } finally {
      setLoading(false);
    }
  }, [page, debouncedSearch]);

  useEffect(() => {
    const controller = new AbortController();
    fetchAdminOrdersData(page, debouncedSearch, controller.signal)
      .then((data) => {
        if (Array.isArray(data.orders)) setOrders(data.orders);
        if (data.pagination) setPagination(data.pagination);
      })
      .catch((err: unknown) => {
        const isAbort = err instanceof Error && err.name === "AbortError";
        if (!isAbort) {
          console.error("[Admin Orders Fetch Error]", err);
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      });
    return () => controller.abort();
  }, [page, debouncedSearch]);

  const openDirectRefundDrawer = (order: AdminOrderRow) => {
    const summary = computeClientRefundSummary(
      Number(order.amount),
      order.refundedAmount ?? 0,
      order.refunds || []
    );
    setRefundOrder({ ...order, _remaining: summary.remainingRefundable });
    setRefundAmount(summary.remainingRefundable.toFixed(2));
    setRefundSpeed("normal");
    setRefundReason("");
    setRefundNote("");
    setRefundFieldErrors({});
    setRefundError(null);
  };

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

      setToast(data.message || "Refund initiated via Razorpay.");
      setRefundOrder(null);
      await fetchOrders();
    } catch (err: unknown) {
      setRefundError(getErrorMessage(err, "Network error initiating refund."));
    } finally {
      setRefundSubmitting(false);
    }
  };

  const handleSyncOrderStatus = async (orderId: string) => {
    try {
      const res = await fetch("/api/admin/reconcile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderId }),
      });
      const data = await res.json();
      if (!res.ok) {
        setToast(data.error || "Failed to sync order with Razorpay.");
        return;
      }
      setToast(data.message || "Order synced with Razorpay.");
      await fetchOrders();
    } catch (err: unknown) {
      setToast(getErrorMessage(err, "Network error syncing order."));
    }
  };

  const startItem =
    pagination.totalCount === 0 ? 0 : (pagination.page - 1) * pagination.limit + 1;
  const endItem = Math.min(
    pagination.page * pagination.limit,
    pagination.totalCount
  );

  return (
    <div className="space-y-6 max-w-7xl">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-black text-slate-900 tracking-tight">
            Orders &amp; Receipts
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            View and inspect customer orders and transaction receipts
          </p>
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search invoice, customer, payment ID..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 bg-white text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 shadow-2xs"
          />
        </div>
      </div>

      {toast && (
        <div className="px-4 py-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium flex items-center justify-between">
          <span>{toast}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            className="text-emerald-700 hover:text-emerald-900 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Orders Table Card */}
      <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-2xs space-y-4">
        {loading ? (
          <TableSkeleton rows={10} cols={8} />
        ) : orders.length === 0 ? (
          <div className="py-12 text-center text-xs text-slate-400">
            No orders found.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="border-b border-slate-100 text-slate-400 font-medium">
                <tr>
                  <th className="py-2.5 px-3">#</th>
                  <th className="py-2.5 px-3">Order Reference</th>
                  <th className="py-2.5 px-3">Customer</th>
                  <th className="py-2.5 px-3">Product</th>
                  <th className="py-2.5 px-3">Amount</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 px-3">Date</th>
                  <th className="py-2.5 px-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {orders.map((order, idx) => {
                  const statusLower = String(order.status || "").toLowerCase();
                  const statusMeta = getOrderStatusMeta(order.status);
                  const refundSummary = computeClientRefundSummary(
                    Number(order.amount),
                    order.refundedAmount ?? 0,
                    order.refunds || []
                  );
                  const canDirectRefund =
                    (statusLower === "paid" ||
                      statusLower === "succeeded" ||
                      statusLower === "partially_refunded") &&
                    !refundSummary.hasOpenRefund &&
                    refundSummary.remainingRefundable >= 1;
                  const rowIndex = (pagination.page - 1) * pagination.limit + idx + 1;

                  return (
                    <tr key={order.id} className="hover:bg-slate-50/70">
                      <td className="py-3.5 px-3 text-slate-400">{rowIndex}</td>
                      <td className="py-3.5 px-3 font-semibold text-slate-800">
                        {order.invoiceNumber}
                      </td>
                      <td className="py-3.5 px-3 text-slate-600">
                        {order.user?.name || "Customer"}
                      </td>
                      <td className="py-3.5 px-3 text-slate-700 font-medium max-w-xs truncate">
                        {order.product?.title || "Product Purchase"}
                      </td>
                      <td className="py-3.5 px-3 font-bold text-slate-900">
                        <div>{formatINR(Number(order.amount))}</div>
                        {refundSummary.processedAmount > 0 && (
                          <div className="text-[10px] font-semibold text-indigo-600">
                            {formatINR(refundSummary.processedAmount)} refunded
                          </div>
                        )}
                      </td>
                      <td className="py-3.5 px-3">
                        <div className="flex flex-col items-start gap-1">
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-bold ${statusMeta.badgeClass}`}
                          >
                            {statusMeta.label}
                          </span>
                          {refundSummary.hasOpenRefund && (
                            <Link
                              href="/admin/refunds"
                              className="text-[10px] font-semibold text-amber-700 hover:underline"
                            >
                              Appeal Open →
                            </Link>
                          )}
                        </div>
                      </td>
                      <td className="py-3.5 px-3 text-slate-500">
                        {new Date(order.createdAt).toLocaleDateString("en-US", {
                          month: "short",
                          day: "numeric",
                          year: "numeric",
                        })}
                      </td>
                      <td className="py-3.5 px-3 text-right">
                        <ActionMenu
                          ariaLabel={`Actions for ${order.invoiceNumber}`}
                          items={[
                            {
                              label: "View Receipt",
                              href: `/orders/${order.id}/receipt`,
                              icon: <FileText className="w-3.5 h-3.5 text-slate-500" />,
                            },
                            {
                              label: "Issue Refund",
                              onClick: () => openDirectRefundDrawer(order),
                              icon: <RotateCcw className="w-3.5 h-3.5" />,
                              variant: "primary",
                              hidden: !canDirectRefund,
                            },
                            {
                              label: "Sync with Razorpay",
                              onClick: () => handleSyncOrderStatus(order.id),
                              icon: <RefreshCw className="w-3.5 h-3.5" />,
                              variant: "primary",
                              hidden:
                                statusLower !== "pending" || !order.razorpayOrderId,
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
        )}

        {/* Backend Pagination Controls */}
        <div className="pt-4 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
          <div>
            Showing {startItem}-{endItem} of {pagination.totalCount} orders
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={pagination.page <= 1 || loading}
              onClick={() => {
                setLoading(true);
                setPage((p) => Math.max(1, p - 1));
              }}
              className="px-2.5 py-1 rounded border border-slate-200 hover:bg-slate-50 text-slate-600 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
            >
              Prev
            </button>
            {Array.from({ length: pagination.totalPages }, (_, i) => i + 1).map(
              (pageNum) => (
                <button
                  key={pageNum}
                  type="button"
                  disabled={loading}
                  onClick={() => {
                    if (pageNum !== page) {
                      setLoading(true);
                      setPage(pageNum);
                    }
                  }}
                  className={`px-2.5 py-1 rounded font-bold cursor-pointer ${
                    pageNum === pagination.page
                      ? "bg-blue-600 text-white"
                      : "border border-slate-200 hover:bg-slate-50 text-slate-600"
                  }`}
                >
                  {pageNum}
                </button>
              )
            )}
            <button
              type="button"
              disabled={pagination.page >= pagination.totalPages || loading}
              onClick={() => {
                setLoading(true);
                setPage((p) => Math.min(pagination.totalPages, p + 1));
              }}
              className="px-2.5 py-1 rounded border border-slate-200 hover:bg-slate-50 text-slate-600 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
            >
              Next
            </button>
          </div>
        </div>
      </div>

      {/* Direct Refund Slide-Over Drawer */}
      <SlideOverDrawer
        isOpen={Boolean(refundOrder)}
        onClose={() => setRefundOrder(null)}
        title="Issue Direct Refund"
        subtitle={refundOrder?.invoiceNumber}
        icon={<RotateCcw className="w-4 h-4" />}
        disabledClose={refundSubmitting}
      >
        {refundOrder && (
          <form
            noValidate
            onSubmit={handleDirectRefundSubmit}
            className="p-6 space-y-5 text-xs"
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

            <div className="pt-4 border-t border-slate-100 flex items-center justify-end gap-2.5">
              <button
                type="button"
                disabled={refundSubmitting}
                onClick={() => setRefundOrder(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-slate-600 font-semibold hover:bg-slate-50 cursor-pointer disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={refundSubmitting}
                className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-semibold shadow-xs disabled:opacity-50 cursor-pointer"
              >
                {refundSubmitting ? "Processing..." : "Process Refund"}
              </button>
            </div>
          </form>
        )}
      </SlideOverDrawer>
    </div>
  );
}
