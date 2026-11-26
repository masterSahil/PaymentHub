"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  RefreshCw,
  Clock,
  RotateCcw,
  XCircle,
  Webhook,
  FileText,
  X,
} from "lucide-react";
import { StatCardsSkeleton, TableSkeleton } from "@/components/Skeletons";
import ActionMenu from "@/components/ui/ActionMenu";
import { FormAlert } from "@/components/ui/FormField";
import {
  getOrderStatusMeta,
  getRefundStatusMeta,
} from "@/lib/refund-status";
import { formatINR, getErrorMessage } from "@/lib/utils";

export const dynamic = "force-dynamic";

interface ReconcilePendingOrder {
  id: string;
  invoiceNumber: string;
  razorpayOrderId?: string | null;
  amount: number;
  status: string;
  user?: { name?: string };
}

interface ReconcilePendingRefund {
  id: string;
  orderId: string;
  razorpayRefundId?: string | null;
  amount: number;
  status: string;
  order?: { invoiceNumber?: string };
}

interface ReconcileWebhookLog {
  id: string;
  event: string;
  orderId?: string | null;
  chargeId?: string | null;
  createdAt: string;
}

async function fetchReconciliationData(signal?: AbortSignal) {
  const res = await fetch("/api/admin/reconcile", {
    signal,
    cache: "no-store",
  });
  return res.json();
}

export default function AdminReconciliationPage() {
  const [summary, setSummary] = useState({
    pendingOrdersCount: 0,
    pendingRefundsCount: 0,
    failedOrdersCount: 0,
    totalWebhookLogs: 0,
  });
  const [pendingOrders, setPendingOrders] = useState<ReconcilePendingOrder[]>([]);
  const [pendingRefunds, setPendingRefunds] = useState<ReconcilePendingRefund[]>([]);
  const [webhookLogs, setWebhookLogs] = useState<ReconcileWebhookLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [toast, setToast] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  const loadData = useCallback(async () => {
    try {
      const data = await fetchReconciliationData();
      if (data.summary) setSummary(data.summary);
      if (Array.isArray(data.pendingOrders)) setPendingOrders(data.pendingOrders);
      if (Array.isArray(data.pendingRefunds)) setPendingRefunds(data.pendingRefunds);
      if (Array.isArray(data.recentWebhookLogs)) {
        setWebhookLogs(data.recentWebhookLogs);
      }
    } catch (err: unknown) {
      setToast({
        type: "error",
        message: getErrorMessage(err, "Failed to load reconciliation queue."),
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    fetchReconciliationData(controller.signal)
      .then((data) => {
        if (data.summary) setSummary(data.summary);
        if (Array.isArray(data.pendingOrders)) setPendingOrders(data.pendingOrders);
        if (Array.isArray(data.pendingRefunds)) setPendingRefunds(data.pendingRefunds);
        if (Array.isArray(data.recentWebhookLogs)) {
          setWebhookLogs(data.recentWebhookLogs);
        }
      })
      .catch((err: unknown) => {
        const isAbort = err instanceof Error && err.name === "AbortError";
        if (!isAbort) {
          setToast({
            type: "error",
            message: getErrorMessage(err, "Failed to load reconciliation queue."),
          });
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      });
    return () => controller.abort();
  }, []);

  const handleRunSync = async (orderId?: string) => {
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
        setToast({
          type: "error",
          message: data.error || "Failed to run reconciliation sync.",
        });
        return;
      }

      setToast({
        type: "success",
        message: data.message || "Reconciliation completed.",
      });
      setLoading(true);
      await loadData();
    } catch (err: unknown) {
      setToast({
        type: "error",
        message: getErrorMessage(err, "Network error during Razorpay sync."),
      });
    } finally {
      setSyncing(false);
    }
  };

  return (
    <div className="space-y-6 max-w-7xl">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-black text-slate-900 tracking-tight">
            Payment Reconciliation
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Verify stuck pending orders &amp; processing refunds directly against Razorpay APIs
          </p>
        </div>

        <button
          type="button"
          disabled={syncing || loading}
          onClick={() => handleRunSync()}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold shadow-xs disabled:opacity-50 cursor-pointer self-start"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${syncing ? "animate-spin" : ""}`} />
          <span>{syncing ? "Syncing Razorpay..." : "Run Razorpay Sync Now"}</span>
        </button>
      </div>

      {toast && (
        <div className="relative">
          <FormAlert type={toast.type} message={toast.message} />
          <button
            type="button"
            onClick={() => setToast(null)}
            className="absolute right-3 top-3 text-slate-500 hover:text-slate-700 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Summary Cards */}
      {loading && webhookLogs.length === 0 ? (
        <StatCardsSkeleton count={4} />
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-2xs space-y-2.5">
            <div className="w-8 h-8 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center">
              <Clock className="w-4 h-4" />
            </div>
            <div>
              <div className="text-xs font-medium text-slate-500">
                Pending Orders
              </div>
              <div className="text-2xl font-black text-slate-900">
                {summary.pendingOrdersCount}
              </div>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-2xs space-y-2.5">
            <div className="w-8 h-8 rounded-xl bg-sky-50 text-sky-600 flex items-center justify-center">
              <RotateCcw className="w-4 h-4" />
            </div>
            <div>
              <div className="text-xs font-medium text-slate-500">
                Processing Refunds
              </div>
              <div className="text-2xl font-black text-slate-900">
                {summary.pendingRefundsCount}
              </div>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-2xs space-y-2.5">
            <div className="w-8 h-8 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center">
              <XCircle className="w-4 h-4" />
            </div>
            <div>
              <div className="text-xs font-medium text-slate-500">
                Failed Orders
              </div>
              <div className="text-2xl font-black text-slate-900">
                {summary.failedOrdersCount}
              </div>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-2xs space-y-2.5">
            <div className="w-8 h-8 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
              <Webhook className="w-4 h-4" />
            </div>
            <div>
              <div className="text-xs font-medium text-slate-500">
                Webhooks Logged
              </div>
              <div className="text-2xl font-black text-slate-900">
                {summary.totalWebhookLogs}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Pending Orders Awaiting Confirmation */}
      <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-2xs space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-sm font-bold text-slate-900">
              Pending Orders Queue ({pendingOrders.length})
            </h2>
            <p className="text-[11px] text-slate-500">
              Orders still marked Pending in database — sync to check if captured or failed on Razorpay
            </p>
          </div>
        </div>

        {loading ? (
          <TableSkeleton rows={4} cols={5} />
        ) : pendingOrders.length === 0 ? (
          <div className="py-8 text-center text-xs text-slate-400">
            All orders are reconciled — no pending orders left!
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="border-b border-slate-100 text-slate-400 font-medium">
                <tr>
                  <th className="py-2.5 px-3">Invoice</th>
                  <th className="py-2.5 px-3">Customer</th>
                  <th className="py-2.5 px-3">Razorpay Order ID</th>
                  <th className="py-2.5 px-3">Amount</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 px-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {pendingOrders.map((order) => {
                  const statusMeta = getOrderStatusMeta(order.status);
                  return (
                    <tr key={order.id} className="hover:bg-slate-50/70">
                      <td className="py-3.5 px-3 font-bold text-slate-900">
                        {order.invoiceNumber}
                      </td>
                      <td className="py-3.5 px-3 text-slate-600">
                        {order.user?.name || "Customer"}
                      </td>
                      <td className="py-3.5 px-3 font-mono text-[11px] text-slate-500">
                        {order.razorpayOrderId || "—"}
                      </td>
                      <td className="py-3.5 px-3 font-bold text-slate-900">
                        {formatINR(Number(order.amount))}
                      </td>
                      <td className="py-3.5 px-3">
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold ${statusMeta.badgeClass}`}
                        >
                          {statusMeta.label}
                        </span>
                      </td>
                      <td className="py-3.5 px-3 text-right">
                        <ActionMenu
                          ariaLabel={`Sync actions for ${order.invoiceNumber}`}
                          items={[
                            {
                              label: "Sync Status",
                              onClick: () => handleRunSync(order.id),
                              icon: <RefreshCw className="w-3.5 h-3.5" />,
                              variant: "primary",
                              hidden: !order.razorpayOrderId,
                            },
                            {
                              label: "View Receipt",
                              href: `/orders/${order.id}/receipt`,
                              icon: <FileText className="w-3.5 h-3.5 text-slate-500" />,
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
      </div>

      {/* Processing Refunds + Recent Webhook Logs */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-2xs space-y-4">
          <h2 className="text-sm font-bold text-slate-900">
            Processing Refunds ({pendingRefunds.length})
          </h2>

          {loading ? (
            <TableSkeleton rows={4} cols={4} />
          ) : pendingRefunds.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-400">
              No pending refunds awaiting bank settlement.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="border-b border-slate-100 text-slate-400 font-medium">
                  <tr>
                    <th className="py-2 px-2">Order</th>
                    <th className="py-2 px-2">Amount</th>
                    <th className="py-2 px-2">Status</th>
                    <th className="py-2 px-2 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {pendingRefunds.map((ref) => {
                    const meta = getRefundStatusMeta(ref.status);
                    return (
                      <tr key={ref.id} className="hover:bg-slate-50/70">
                        <td className="py-3 px-2">
                          <div className="font-bold text-slate-900">
                            {ref.order?.invoiceNumber || ref.orderId}
                          </div>
                          <div className="text-[10px] font-mono text-slate-400">
                            {ref.razorpayRefundId || "—"}
                          </div>
                        </td>
                        <td className="py-3 px-2 font-bold text-slate-900">
                          {formatINR(Number(ref.amount))}
                        </td>
                        <td className="py-3 px-2">
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-bold ${meta.badgeClass}`}
                          >
                            {meta.label}
                          </span>
                        </td>
                        <td className="py-3 px-2 text-right">
                          <ActionMenu
                            ariaLabel={`Actions for refund ${ref.id}`}
                            items={[
                              {
                                label: "Sync Status",
                                onClick: () => handleRunSync(ref.orderId),
                                icon: <RefreshCw className="w-3.5 h-3.5" />,
                                variant: "primary",
                              },
                              {
                                label: "View Receipt",
                                href: `/orders/${ref.orderId}/receipt`,
                                icon: <FileText className="w-3.5 h-3.5 text-slate-500" />,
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
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-2xs space-y-4">
          <h2 className="text-sm font-bold text-slate-900">
            Recent Webhook Events
          </h2>

          {loading ? (
            <TableSkeleton rows={5} cols={3} />
          ) : webhookLogs.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-400">
              No Razorpay webhooks received yet.
            </div>
          ) : (
            <div className="overflow-x-auto max-h-80 overflow-y-auto">
              <table className="w-full text-xs text-left">
                <thead className="border-b border-slate-100 text-slate-400 font-medium">
                  <tr>
                    <th className="py-2 px-2">Event</th>
                    <th className="py-2 px-2">Order ID</th>
                    <th className="py-2 px-2 text-right">Received</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {webhookLogs.map((log) => (
                    <tr key={log.id} className="hover:bg-slate-50/70">
                      <td className="py-2.5 px-2">
                        <span className="font-mono font-semibold text-slate-800 text-[11px]">
                          {log.event}
                        </span>
                      </td>
                      <td className="py-2.5 px-2 font-mono text-[10px] text-slate-500">
                        {log.orderId || log.chargeId || "—"}
                      </td>
                      <td className="py-2.5 px-2 text-right text-[11px] text-slate-400 whitespace-nowrap">
                        {new Date(log.createdAt).toLocaleString("en-IN", {
                          day: "numeric",
                          month: "short",
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

