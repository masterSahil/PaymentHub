"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  RotateCcw,
  Clock,
  CheckCircle2,
  XCircle,
  IndianRupee,
  X,
  Zap,
  FileText,
  ExternalLink,
} from "lucide-react";
import { StatCardsSkeleton, TableSkeleton } from "@/components/Skeletons";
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
  getRefundStatusMeta,
} from "@/lib/refund-status";
import { formatINR, getErrorMessage } from "@/lib/utils";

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
    user?: { name?: string; email?: string };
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

async function fetchAdminRefundsData(statusFilter: string, signal?: AbortSignal) {
  const res = await fetch(
    `/api/admin/refunds?status=${encodeURIComponent(statusFilter)}`,
    { signal, cache: "no-store" }
  );
  return res.json();
}

export default function AdminRefundsPage() {
  const [refunds, setRefunds] = useState<AdminRefundItem[]>([]);
  const [summary, setSummary] = useState<RefundSummaryStats>({
    total: 0,
    requested: 0,
    processed: 0,
    rejected: 0,
    totalRefundedAmount: 0,
  });
  const [statusFilter, setStatusFilter] = useState("all");
  const [loading, setLoading] = useState(true);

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
  const [toast, setToast] = useState<string | null>(null);

  const fetchRefunds = useCallback(async () => {
    try {
      const data = await fetchAdminRefundsData(statusFilter);
      if (Array.isArray(data.refunds)) setRefunds(data.refunds);
      if (data.summary) setSummary(data.summary);
    } catch (err) {
      console.error("[Admin Refunds Fetch Error]", err);
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    const controller = new AbortController();
    fetchAdminRefundsData(statusFilter, controller.signal)
      .then((data) => {
        if (Array.isArray(data.refunds)) setRefunds(data.refunds);
        if (data.summary) setSummary(data.summary);
      })
      .catch((err: unknown) => {
        const isAbort = err instanceof Error && err.name === "AbortError";
        if (!isAbort) {
          console.error("[Admin Refunds Fetch Error]", err);
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      });
    return () => controller.abort();
  }, [statusFilter]);

  const openReviewDrawer = (item: AdminRefundItem) => {
    setReviewItem(item);
    setAction("approve");
    setApproveAmount(Number(item.amount).toFixed(2));
    setSpeed(item.speedRequested === "optimum" ? "optimum" : "normal");
    setAdminNote("");
    setFieldErrors({});
    setDrawerError(null);
  };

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
      nextErrors.adminNote = "Please enter a clear rejection reason (at least 3 characters).";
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

      setToast(data.message || "Refund updated successfully.");
      setReviewItem(null);
      await fetchRefunds();
    } catch (err: unknown) {
      setDrawerError(getErrorMessage(err, "Network error processing refund."));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6 max-w-7xl">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-black text-slate-900 tracking-tight">
            Refund Appeals &amp; History
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Review customer refund requests, approve partial/full payouts, and track bank RRNs
          </p>
        </div>

        <Link
          href="/admin/orders"
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 shadow-2xs self-start"
        >
          <span>Issue Direct Refund via Orders</span>
          <ExternalLink className="w-3.5 h-3.5" />
        </Link>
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

      {/* Summary Cards */}
      {loading && refunds.length === 0 ? (
        <StatCardsSkeleton count={4} />
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-2xs space-y-2.5">
            <div className="w-8 h-8 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center">
              <Clock className="w-4 h-4" />
            </div>
            <div>
              <div className="text-xs font-medium text-slate-500">
                Pending Appeals
              </div>
              <div className="text-2xl font-black text-slate-900">
                {summary.requested}
              </div>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-2xs space-y-2.5">
            <div className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <CheckCircle2 className="w-4 h-4" />
            </div>
            <div>
              <div className="text-xs font-medium text-slate-500">
                Processed Refunds
              </div>
              <div className="text-2xl font-black text-slate-900">
                {summary.processed}
              </div>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-2xs space-y-2.5">
            <div className="w-8 h-8 rounded-xl bg-slate-100 text-slate-600 flex items-center justify-center">
              <XCircle className="w-4 h-4" />
            </div>
            <div>
              <div className="text-xs font-medium text-slate-500">
                Rejected Appeals
              </div>
              <div className="text-2xl font-black text-slate-900">
                {summary.rejected}
              </div>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-2xs space-y-2.5">
            <div className="w-8 h-8 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
              <IndianRupee className="w-4 h-4" />
            </div>
            <div>
              <div className="text-xs font-medium text-slate-500">
                Total Refunded
              </div>
              <div className="text-2xl font-black text-slate-900">
                {formatINR(summary.totalRefundedAmount)}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Filter Tabs + Table */}
      <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-2xs space-y-4">
        <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 pb-4">
          {FILTER_TABS.map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => {
                if (tab.key !== statusFilter) {
                  setLoading(true);
                  setStatusFilter(tab.key);
                }
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                statusFilter === tab.key
                  ? "bg-slate-900 text-white"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {loading ? (
          <TableSkeleton rows={6} cols={7} />
        ) : refunds.length === 0 ? (
          <div className="py-12 text-center space-y-2">
            <RotateCcw className="w-9 h-9 text-slate-300 mx-auto" />
            <p className="text-xs font-medium text-slate-500">
              No refund records found for this filter.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="border-b border-slate-100 text-slate-400 font-medium">
                <tr>
                  <th className="py-2.5 px-3">Order</th>
                  <th className="py-2.5 px-3">Customer</th>
                  <th className="py-2.5 px-3">Refund Amount</th>
                  <th className="py-2.5 px-3">Speed &amp; Source</th>
                  <th className="py-2.5 px-3">Reason / RRN</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 px-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {refunds.map((item) => {
                  const statusMeta = getRefundStatusMeta(item.status);
                  const isRequested = item.status === "requested";

                  return (
                    <tr key={item.id} className="hover:bg-slate-50/70 align-top">
                      <td className="py-3.5 px-3">
                        <Link
                          href={`/orders/${item.orderId}/receipt`}
                          className="font-bold text-blue-600 hover:underline"
                        >
                          {item.order?.invoiceNumber || item.orderId}
                        </Link>
                        <div className="text-[11px] text-slate-400 mt-0.5">
                          Order Total: {formatINR(Number(item.order?.amount || 0))}
                        </div>
                      </td>

                      <td className="py-3.5 px-3">
                        <div className="font-semibold text-slate-800">
                          {item.order?.user?.name || "Customer"}
                        </div>
                        <div className="text-[11px] text-slate-400">
                          {item.order?.user?.email || ""}
                        </div>
                      </td>

                      <td className="py-3.5 px-3">
                        <div className="font-bold text-slate-900">
                          {formatINR(Number(item.amount))}
                        </div>
                        <div className="text-[11px] text-slate-400 mt-0.5">
                          {new Date(item.createdAt).toLocaleDateString("en-IN", {
                            day: "numeric",
                            month: "short",
                            year: "numeric",
                          })}
                        </div>
                      </td>

                      <td className="py-3.5 px-3 space-y-1">
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-100 text-slate-700 text-[10px] font-semibold uppercase">
                          {(item.speedProcessed || item.speedRequested) === "optimum" ||
                          item.speedProcessed === "instant" ? (
                            <Zap className="w-3 h-3 text-amber-500" />
                          ) : (
                            <Clock className="w-3 h-3 text-slate-400" />
                          )}
                          {item.speedProcessed || item.speedRequested}
                        </span>
                        <div className="text-[11px] text-slate-500 capitalize">
                          By {item.requestedBy}
                        </div>
                      </td>

                      <td className="py-3.5 px-3 max-w-xs space-y-1">
                        <p className="text-slate-700 line-clamp-2 break-words [overflow-wrap:anywhere]">
                          {item.reason}
                        </p>
                        {item.adminNote && (
                          <p className="text-[11px] text-slate-500 italic break-words [overflow-wrap:anywhere]">
                            Note: {item.adminNote}
                          </p>
                        )}
                        {item.razorpayRefundId && (
                          <p className="text-[10px] font-mono text-slate-500 break-words [overflow-wrap:anywhere]">
                            ID: {item.razorpayRefundId}
                            {item.rrn ? ` • RRN: ${item.rrn}` : ""}
                          </p>
                        )}
                      </td>

                      <td className="py-3.5 px-3">
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold inline-block ${statusMeta.badgeClass}`}
                        >
                          {statusMeta.label}
                        </span>
                      </td>

                      <td className="py-3.5 px-3 text-right whitespace-nowrap">
                        <ActionMenu
                          ariaLabel={`Actions for refund ${item.order?.invoiceNumber || item.id}`}
                          items={[
                            {
                              label: "Review Appeal",
                              onClick: () => openReviewDrawer(item),
                              icon: <CheckCircle2 className="w-3.5 h-3.5" />,
                              variant: "primary",
                              hidden: !isRequested,
                            },
                            {
                              label: "View Receipt",
                              href: `/orders/${item.orderId}/receipt`,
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

      {/* Right Slide-Over Drawer for Reviewing Customer Appeal */}
      <SlideOverDrawer
        isOpen={Boolean(reviewItem)}
        onClose={() => setReviewItem(null)}
        title="Review Refund Appeal"
        subtitle={reviewItem?.order?.invoiceNumber || reviewItem?.orderId}
        icon={<RotateCcw className="w-4 h-4" />}
        disabledClose={submitting}
      >
        {reviewItem && (
          <form
            noValidate
            onSubmit={handleResolve}
            className="p-6 space-y-5 text-xs"
          >
            <OrderRefundBalanceSummary
              orderAmount={Number(reviewItem.order?.amount || reviewItem.amount)}
              alreadyRefunded={Number(reviewItem.order?.refundedAmount || 0)}
              remainingRefundable={maxReviewRefundable}
              customerName={reviewItem.order?.user?.name || "Customer"}
            />

            <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-2">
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

            <div className="pt-4 border-t border-slate-100 flex items-center justify-end gap-2.5">
              <button
                type="button"
                disabled={submitting}
                onClick={() => setReviewItem(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-slate-600 font-semibold hover:bg-slate-50 cursor-pointer disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className={`px-4 py-2 rounded-xl text-white font-semibold shadow-xs disabled:opacity-50 cursor-pointer ${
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
          </form>
        )}
      </SlideOverDrawer>
    </div>
  );
}

