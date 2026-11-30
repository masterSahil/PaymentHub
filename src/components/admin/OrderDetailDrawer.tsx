"use client";

import React from "react";
import Link from "next/link";
import {
  Receipt,
  User,
  CreditCard,
  Package,
  RotateCcw,
  FileText,
  RefreshCw,
  Clock,
  AlertTriangle,
} from "lucide-react";
import SlideOverDrawer from "@/components/ui/SlideOverDrawer";
import CopyButton from "@/components/ui/CopyButton";
import { OrderStatusBadge, RefundStatusBadge } from "@/components/ui/StatusBadge";
import {
  computeClientRefundSummary,
  type ClientRefundLike,
} from "@/lib/refund-status";
import { formatDate, formatINR } from "@/lib/utils";

export interface OrderDetailRecord {
  id: string;
  invoiceNumber: string;
  amount: number | string;
  refundedAmount?: number | string | null;
  currency?: string;
  status: string;
  paymentGateway?: string;
  razorpayOrderId?: string | null;
  razorpayPaymentId?: string | null;
  createdAt: string;
  updatedAt?: string;
  user?: {
    name?: string;
    email?: string;
    phone?: string;
  } | null;
  product?: {
    title?: string;
    price?: number;
    badge?: string;
    items?: Array<{
      title: string;
      price: number;
      quantity: number;
    }>;
  } | null;
  paymentDetails?: {
    paidAt?: string;
    failedAt?: string;
    paymentMethod?: string;
    method?: string;
    bank?: string;
    vpa?: string;
    wallet?: string;
    cardBrand?: string;
    cardLast4?: string;
    cardType?: string;
    contact?: string;
    email?: string;
    rrn?: string;
    bankTransactionId?: string;
    upiTransactionId?: string;
    authCode?: string;
    errorCode?: string;
    errorDescription?: string;
  } | null;
  receipt?: {
    receiptNumber?: string;
    issuedAt?: string;
    subtotal?: number;
    vatAmount?: number;
    totalAmount?: number;
  } | null;
  refunds?: Array<
    ClientRefundLike & {
      id?: string;
      razorpayRefundId?: string | null;
      speedRequested?: string;
      speedProcessed?: string | null;
      reason?: string;
      adminNote?: string | null;
      rrn?: string | null;
      requestedBy?: string;
      processedAt?: string | null;
      createdAt?: string;
    }
  >;
}

interface OrderDetailDrawerProps {
  order: OrderDetailRecord | null;
  onClose: () => void;
  onIssueRefund?: (order: OrderDetailRecord) => void;
  onSync?: (orderId: string) => void;
  onRequestRefund?: (order: OrderDetailRecord) => void;
  syncing?: boolean;
}

function getPaymentInstrument(details?: OrderDetailRecord["paymentDetails"]): string {
  if (!details) return "Online Payment";
  const method = details.method?.toLowerCase();
  if (method === "card" || details.cardLast4) {
    const brand = details.cardBrand || "Card";
    const type = details.cardType ? ` (${details.cardType})` : "";
    const last4 = details.cardLast4 ? ` •••• ${details.cardLast4}` : "";
    return `${brand}${type}${last4}`;
  }
  if (method === "upi" && details.vpa) return `UPI (${details.vpa})`;
  if (method === "netbanking" && details.bank) return `NetBanking • ${details.bank}`;
  if (method === "wallet" && details.wallet) return `Wallet • ${details.wallet.toUpperCase()}`;
  return details.paymentMethod || "Razorpay";
}

/**
 * Full-detail slide-over drawer for Orders (used in Admin Orders, Reconciliation, and My Receipts).
 * Hides internal database table/user/product IDs while exposing invoice, receipt, and gateway references.
 */
export default function OrderDetailDrawer({
  order,
  onClose,
  onIssueRefund,
  onSync,
  onRequestRefund,
  syncing = false,
}: OrderDetailDrawerProps) {
  const refundSummary = order
    ? computeClientRefundSummary(
        Number(order.amount),
        Number(order.refundedAmount ?? 0),
        order.refunds || []
      )
    : null;

  const statusLower = String(order?.status || "").toLowerCase();
  const canDirectRefund =
    Boolean(onIssueRefund) &&
    (statusLower === "paid" ||
      statusLower === "succeeded" ||
      statusLower === "partially_refunded") &&
    Boolean(refundSummary && !refundSummary.hasOpenRefund && refundSummary.remainingRefundable >= 1);

  const canCustomerRefund =
    Boolean(onRequestRefund) &&
    (statusLower === "paid" ||
      statusLower === "succeeded" ||
      statusLower === "successful" ||
      statusLower === "partially_refunded") &&
    Boolean(refundSummary && !refundSummary.hasOpenRefund && refundSummary.remainingRefundable >= 1);

  const canSync =
    Boolean(onSync) && statusLower === "pending" && Boolean(order?.razorpayOrderId);

  const customerEmail = order?.paymentDetails?.email || order?.user?.email || "";
  const customerPhone = order?.paymentDetails?.contact || order?.user?.phone || "";
  const bankReference =
    order?.paymentDetails?.upiTransactionId ||
    order?.paymentDetails?.bankTransactionId ||
    order?.paymentDetails?.rrn ||
    order?.paymentDetails?.authCode ||
    null;

  const lineItems =
    order?.product?.items && order.product.items.length > 0
      ? order.product.items
      : order
      ? [
          {
            title: order.product?.title || "Product Purchase",
            price: Number(order.product?.price ?? order.amount),
            quantity: 1,
          },
        ]
      : [];

  return (
    <SlideOverDrawer
      isOpen={Boolean(order)}
      onClose={onClose}
      title="Order Details"
      subtitle={order?.invoiceNumber}
      icon={<Receipt className="w-4 h-4" />}
      maxWidth="lg"
      footer={
        order ? (
          <div className="flex items-center justify-end gap-2.5 flex-wrap">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-sm font-semibold text-slate-700 cursor-pointer transition-colors"
            >
              Close
            </button>
            <Link
              href={`/orders/${order.id}/receipt`}
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-sm font-semibold text-slate-700 inline-flex items-center gap-1.5 transition-colors"
            >
              <FileText className="w-3.5 h-3.5 text-slate-500" />
              <span>View Receipt</span>
            </Link>
            {canSync && onSync && (
              <button
                type="button"
                disabled={syncing}
                onClick={() => onSync(order.id)}
                className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-sm font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60 transition-colors"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${syncing ? "animate-spin" : ""}`} />
                <span>Sync with Razorpay</span>
              </button>
            )}
            {canDirectRefund && onIssueRefund && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onIssueRefund(order);
                }}
                className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-sm font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer shadow-xs transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Issue Refund</span>
              </button>
            )}
            {canCustomerRefund && onRequestRefund && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onRequestRefund(order);
                }}
                className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-sm font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer shadow-xs transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Request Refund</span>
              </button>
            )}
          </div>
        ) : undefined
      }
    >
      {order && refundSummary && (
        <div className="p-6 space-y-5 text-sm">
          {/* Order Summary Card */}
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80 space-y-3">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0 space-y-1">
                <span className="text-xs text-slate-400 block">Invoice Number</span>
                <div className="inline-flex items-center gap-1.5">
                  <span className="font-mono font-bold text-base text-slate-900">
                    {order.invoiceNumber}
                  </span>
                  <CopyButton value={order.invoiceNumber} label="Invoice number" />
                </div>
                {order.receipt?.receiptNumber && (
                  <div className="flex items-center gap-1.5 text-xs text-slate-500">
                    <span>Receipt:</span>
                    <span className="font-mono font-semibold text-slate-700">
                      {order.receipt.receiptNumber}
                    </span>
                    <CopyButton
                      value={order.receipt.receiptNumber}
                      label="Receipt number"
                    />
                  </div>
                )}
              </div>

              <OrderStatusBadge status={order.status} />
            </div>

            <div className="pt-3 border-t border-slate-200/70 grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
              <div>
                <span className="text-slate-400 block">Total Amount</span>
                <span className="text-base font-extrabold text-slate-900 tabular-nums">
                  {formatINR(Number(order.amount))}
                </span>
              </div>
              <div>
                <span className="text-slate-400 block">Refunded</span>
                <span className="text-sm font-bold text-indigo-700 tabular-nums">
                  {formatINR(refundSummary.processedAmount)}
                </span>
              </div>
              <div>
                <span className="text-slate-400 block">Created At</span>
                <span className="font-semibold text-slate-800">
                  {formatDate(order.createdAt)}
                </span>
              </div>
            </div>
          </div>

          {/* Customer Information */}
          <div className="p-4 rounded-xl border border-slate-200/80 bg-white space-y-2.5">
            <div className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
              <User className="w-3.5 h-3.5 text-blue-600" />
              <span>Customer Details</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <span className="text-slate-400 block">Customer Name</span>
                <span className="text-sm font-semibold text-slate-900">
                  {order.user?.name || "Customer"}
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
            </div>
          </div>

          {/* Items Ordered */}
          <div className="p-4 rounded-xl border border-slate-200/80 bg-white space-y-2.5">
            <div className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
              <Package className="w-3.5 h-3.5 text-blue-600" />
              <span>Purchased Items</span>
            </div>
            <div className="divide-y divide-slate-100">
              {lineItems.map((item, idx) => (
                <div
                  key={`${item.title}-${idx}`}
                  className="py-2 first:pt-0 last:pb-0 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="font-semibold text-slate-900 truncate">
                      {item.title}
                    </p>
                    <p className="text-xs text-slate-500">
                      Qty: {item.quantity || 1}
                    </p>
                  </div>
                  <span className="font-bold text-slate-800 tabular-nums shrink-0">
                    {formatINR(Number(item.price || 0) * (item.quantity || 1))}
                  </span>
                </div>
              ))}
            </div>

            {order.receipt && (
              <div className="pt-2.5 border-t border-slate-100 grid grid-cols-3 gap-2 text-xs">
                <div>
                  <span className="text-slate-400 block">Subtotal</span>
                  <span className="font-semibold text-slate-700 tabular-nums">
                    {formatINR(Number(order.receipt.subtotal ?? 0))}
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 block">GST (18%)</span>
                  <span className="font-semibold text-slate-700 tabular-nums">
                    {formatINR(Number(order.receipt.vatAmount ?? 0))}
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 block">Currency</span>
                  <span className="font-semibold text-slate-700">
                    {(order.currency || "INR").toUpperCase()}
                  </span>
                </div>
              </div>
            )}
          </div>

          {/* Payment & Gateway Details */}
          <div className="p-4 rounded-xl border border-slate-200/80 bg-white space-y-2.5">
            <div className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
              <CreditCard className="w-3.5 h-3.5 text-blue-600" />
              <span>Payment &amp; Gateway Proof</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <span className="text-slate-400 block">Payment Method</span>
                <span className="font-semibold text-slate-800">
                  {getPaymentInstrument(order.paymentDetails)}
                </span>
              </div>
              <div>
                <span className="text-slate-400 block">Gateway</span>
                <span className="font-semibold text-slate-800 uppercase">
                  {order.paymentGateway || "Razorpay"}
                </span>
              </div>
              {order.razorpayOrderId && (
                <div>
                  <span className="text-slate-400 block">Razorpay Order ID</span>
                  <div className="inline-flex items-center gap-1 max-w-full">
                    <span className="font-mono text-slate-700 font-medium truncate">
                      {order.razorpayOrderId}
                    </span>
                    <CopyButton
                      value={order.razorpayOrderId}
                      label="Razorpay Order ID"
                    />
                  </div>
                </div>
              )}
              {order.razorpayPaymentId && (
                <div>
                  <span className="text-slate-400 block">Razorpay Payment ID</span>
                  <div className="inline-flex items-center gap-1 max-w-full">
                    <span className="font-mono text-slate-700 font-medium truncate">
                      {order.razorpayPaymentId}
                    </span>
                    <CopyButton
                      value={order.razorpayPaymentId}
                      label="Razorpay Payment ID"
                    />
                  </div>
                </div>
              )}
              {bankReference && (
                <div>
                  <span className="text-slate-400 block">Bank / UPI Reference</span>
                  <div className="inline-flex items-center gap-1 max-w-full">
                    <span className="font-mono text-slate-700 font-medium truncate">
                      {bankReference}
                    </span>
                    <CopyButton value={bankReference} label="Bank reference" />
                  </div>
                </div>
              )}
              {order.paymentDetails?.paidAt && (
                <div>
                  <span className="text-slate-400 block">Paid At</span>
                  <span className="font-semibold text-slate-800 inline-flex items-center gap-1">
                    <Clock className="w-3 h-3 text-slate-400" />
                    {formatDate(order.paymentDetails.paidAt)}
                  </span>
                </div>
              )}
            </div>

            {order.paymentDetails?.errorDescription && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200/80 text-xs text-rose-800 flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" />
                <div>
                  <span className="font-bold block">Failure Reason</span>
                  <span>
                    {order.paymentDetails.errorDescription}
                    {order.paymentDetails.errorCode
                      ? ` (${order.paymentDetails.errorCode})`
                      : ""}
                  </span>
                </div>
              </div>
            )}
          </div>

          {/* Refunds Timeline (if any) */}
          {order.refunds && order.refunds.length > 0 && (
            <div className="space-y-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                Refund Activity ({order.refunds.length})
              </h3>
              <div className="rounded-xl border border-slate-200/80 bg-white divide-y divide-slate-100">
                {order.refunds.map((ref, idx) => (
                  <div key={ref.id || idx} className="p-3.5 space-y-1.5 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-sm text-slate-900 tabular-nums">
                          {formatINR(Number(ref.amount))}
                        </span>
                        <RefundStatusBadge status={ref.status} />
                      </div>
                      {ref.createdAt && (
                        <span className="text-slate-400">
                          {formatDate(ref.processedAt || ref.createdAt)}
                        </span>
                      )}
                    </div>
                    {ref.reason && (
                      <p className="text-slate-700 break-words">{ref.reason}</p>
                    )}
                    {ref.adminNote && (
                      <p className="text-slate-500 italic">
                        Admin Note: {ref.adminNote}
                      </p>
                    )}
                    {(ref.razorpayRefundId || ref.rrn) && (
                      <div className="font-mono text-slate-500 flex flex-wrap gap-3">
                        {ref.razorpayRefundId && (
                          <span>Refund ID: {ref.razorpayRefundId}</span>
                        )}
                        {ref.rrn && <span>RRN: {ref.rrn}</span>}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </SlideOverDrawer>
  );
}

