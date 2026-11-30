"use client";

import React from "react";
import {
  RotateCcw,
  User,
  CreditCard,
  Clock,
  FileText,
  CheckCircle2,
  Zap,
  RefreshCw,
} from "lucide-react";
import SlideOverDrawer from "@/components/ui/SlideOverDrawer";
import CopyButton from "@/components/ui/CopyButton";
import { RefundStatusBadge } from "@/components/ui/StatusBadge";
import { getReceiptPdfUrl } from "@/lib/receipt-url";
import { formatDate, formatINR } from "@/lib/utils";

export interface RefundDetailRecord {
  id: string;
  orderId: string;
  razorpayRefundId?: string | null;
  razorpayPaymentId?: string | null;
  amount: number;
  currency?: string;
  speedRequested?: string;
  speedProcessed?: string | null;
  status: string;
  reason?: string;
  adminNote?: string | null;
  rrn?: string | null;
  requestedBy?: string;
  processedAt?: string | null;
  createdAt: string;
  order?: {
    id: string;
    invoiceNumber: string;
    amount: number;
    refundedAmount?: number;
    status?: string;
    razorpayPaymentId?: string | null;
    paymentDetails?: {
      contact?: string;
      email?: string;
    } | null;
    user?: {
      name?: string;
      email?: string;
      phone?: string;
    } | null;
    product?: {
      title?: string;
    } | null;
  } | null;
}

interface RefundDetailDrawerProps {
  refund: RefundDetailRecord | null;
  onClose: () => void;
  onReview?: (refund: RefundDetailRecord) => void;
  onSync?: (orderId: string) => void;
  syncing?: boolean;
}

/**
 * Full-detail slide-over drawer for Refund records (Dashboard, Refunds page, and Reconciliation).
 * Hides internal database IDs while displaying invoice, customer contact, and gateway settlement references.
 */
export default function RefundDetailDrawer({
  refund,
  onClose,
  onReview,
  onSync,
  syncing = false,
}: RefundDetailDrawerProps) {
  const invoiceNumber = refund?.order?.invoiceNumber || "";
  const customerEmail =
    refund?.order?.paymentDetails?.email || refund?.order?.user?.email || "";
  const customerPhone =
    refund?.order?.paymentDetails?.contact || refund?.order?.user?.phone || "";
  const paymentId =
    refund?.razorpayPaymentId || refund?.order?.razorpayPaymentId || "";
  const speedVal = refund?.speedProcessed || refund?.speedRequested || "normal";

  return (
    <SlideOverDrawer
      isOpen={Boolean(refund)}
      onClose={onClose}
      title="Refund Details"
      subtitle={invoiceNumber || "Refund Record"}
      icon={<RotateCcw className="w-4 h-4" />}
      maxWidth="lg"
      footer={
        refund ? (
          <div className="flex items-center justify-end gap-2.5 flex-wrap">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-sm font-semibold text-slate-700 cursor-pointer transition-colors"
            >
              Close
            </button>
            <a
              href={getReceiptPdfUrl(refund.orderId)}
              target="_blank"
              rel="noopener noreferrer"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-sm font-semibold text-slate-700 inline-flex items-center gap-1.5 transition-colors"
            >
              <FileText className="w-3.5 h-3.5 text-slate-500" />
              <span>View Receipt</span>
            </a>
            {onSync && (
              <button
                type="button"
                disabled={syncing}
                onClick={() => onSync(refund.orderId)}
                className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-sm font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60 transition-colors"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${syncing ? "animate-spin" : ""}`} />
                <span>Sync Status</span>
              </button>
            )}
            {onReview && refund.status === "requested" && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onReview(refund);
                }}
                className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-sm font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer shadow-xs transition-colors"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Review Appeal</span>
              </button>
            )}
          </div>
        ) : undefined
      }
    >
      {refund && (
        <div className="p-6 space-y-5 text-sm">
          {/* Summary Card */}
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80 space-y-3">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0 space-y-1">
                <span className="text-xs text-slate-400 block">
                  Invoice Reference
                </span>
                <div className="inline-flex items-center gap-1.5">
                  <span className="font-mono font-bold text-base text-slate-900">
                    {invoiceNumber || "—"}
                  </span>
                  {invoiceNumber && (
                    <CopyButton value={invoiceNumber} label="Invoice number" />
                  )}
                </div>
                {refund.order?.product?.title && (
                  <p className="text-xs text-slate-500 truncate">
                    {refund.order.product.title}
                  </p>
                )}
              </div>

              <RefundStatusBadge status={refund.status} />
            </div>

            <div className="pt-3 border-t border-slate-200/70 grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
              <div>
                <span className="text-slate-400 block">Refund Amount</span>
                <span className="text-base font-extrabold text-slate-900 tabular-nums">
                  {formatINR(Number(refund.amount))}
                </span>
              </div>
              <div>
                <span className="text-slate-400 block">Order Total</span>
                <span className="text-sm font-bold text-slate-700 tabular-nums">
                  {formatINR(Number(refund.order?.amount ?? 0))}
                </span>
              </div>
              <div>
                <span className="text-slate-400 block">Payout Speed</span>
                <span className="inline-flex items-center gap-1 font-semibold text-slate-800 uppercase mt-0.5">
                  {speedVal === "optimum" || speedVal === "instant" ? (
                    <Zap className="w-3.5 h-3.5 text-amber-500" />
                  ) : (
                    <Clock className="w-3.5 h-3.5 text-slate-400" />
                  )}
                  {speedVal}
                </span>
              </div>
            </div>
          </div>

          {/* Customer Info */}
          <div className="p-4 rounded-xl border border-slate-200/80 bg-white space-y-2.5">
            <div className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
              <User className="w-3.5 h-3.5 text-blue-600" />
              <span>Customer Information</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <span className="text-slate-400 block">Customer Name</span>
                <span className="text-sm font-semibold text-slate-900">
                  {refund.order?.user?.name || "Customer"}
                </span>
              </div>
              <div>
                <span className="text-slate-400 block">Email Address</span>
                {customerEmail ? (
                  <div className="inline-flex items-center gap-1 max-w-full">
                    <span className="text-sm font-medium text-slate-700 truncate">
                      {customerEmail}
                    </span>
                    <CopyButton value={customerEmail} label="Email address" />
                  </div>
                ) : (
                  <span className="text-slate-400">—</span>
                )}
              </div>
              {customerPhone && (
                <div>
                  <span className="text-slate-400 block">Phone Number</span>
                  <div className="inline-flex items-center gap-1">
                    <span className="text-sm font-medium text-slate-700 font-mono">
                      {customerPhone}
                    </span>
                    <CopyButton value={customerPhone} label="Phone number" />
                  </div>
                </div>
              )}
              <div>
                <span className="text-slate-400 block">Requested By</span>
                <span className="font-semibold text-slate-800 capitalize">
                  {refund.requestedBy || "customer"}
                </span>
              </div>
            </div>
          </div>

          {/* Reason & Notes */}
          <div className="p-4 rounded-xl border border-slate-200/80 bg-white space-y-3">
            <div>
              <span className="text-xs font-bold uppercase tracking-wider text-slate-400 block mb-1">
                Refund Reason
              </span>
              <p className="text-slate-800 bg-slate-50 p-3 rounded-xl border border-slate-200/70 whitespace-pre-wrap break-words">
                {refund.reason || "No reason provided."}
              </p>
            </div>
            {refund.adminNote && (
              <div>
                <span className="text-xs font-bold uppercase tracking-wider text-slate-400 block mb-1">
                  Administrator Note
                </span>
                <p className="text-slate-700 italic bg-slate-50 p-3 rounded-xl border border-slate-200/70 whitespace-pre-wrap break-words">
                  {refund.adminNote}
                </p>
              </div>
            )}
          </div>

          {/* Gateway & Timeline */}
          <div className="p-4 rounded-xl border border-slate-200/80 bg-white space-y-2.5 text-xs">
            <div className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
              <CreditCard className="w-3.5 h-3.5 text-blue-600" />
              <span>Settlement &amp; Timeline</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <div>
                <span className="text-slate-400 block">Requested At</span>
                <span className="font-semibold text-slate-800">
                  {formatDate(refund.createdAt)}
                </span>
              </div>
              {refund.processedAt && (
                <div>
                  <span className="text-slate-400 block">Processed At</span>
                  <span className="font-semibold text-slate-800">
                    {formatDate(refund.processedAt)}
                  </span>
                </div>
              )}
              {refund.razorpayRefundId && (
                <div>
                  <span className="text-slate-400 block">Razorpay Refund ID</span>
                  <div className="inline-flex items-center gap-1 max-w-full">
                    <span className="font-mono text-slate-700 font-medium truncate">
                      {refund.razorpayRefundId}
                    </span>
                    <CopyButton
                      value={refund.razorpayRefundId}
                      label="Razorpay Refund ID"
                    />
                  </div>
                </div>
              )}
              {paymentId && (
                <div>
                  <span className="text-slate-400 block">Razorpay Payment ID</span>
                  <div className="inline-flex items-center gap-1 max-w-full">
                    <span className="font-mono text-slate-700 font-medium truncate">
                      {paymentId}
                    </span>
                    <CopyButton value={paymentId} label="Razorpay Payment ID" />
                  </div>
                </div>
              )}
              {refund.rrn && (
                <div>
                  <span className="text-slate-400 block">Bank RRN</span>
                  <div className="inline-flex items-center gap-1 max-w-full">
                    <span className="font-mono text-slate-700 font-medium truncate">
                      {refund.rrn}
                    </span>
                    <CopyButton value={refund.rrn} label="Bank RRN" />
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </SlideOverDrawer>
  );
}

