"use client";

import React from "react";
import { formatINR } from "@/lib/utils";
import { computeClientRefundSummary } from "@/lib/refund-status";
import { BrandLogoMark } from "@/components/BrandLogo";
import CopyButton from "@/components/ui/CopyButton";
import { RefundStatusBadge } from "@/components/ui/StatusBadge";
import {
  Check,
  Clock,
  XCircle,
  MapPin,
  Scale,
  CreditCard,
  FileText,
  Landmark,
  User,
  Mail,
  Phone,
  Calculator,
  Info,
  ArrowLeft,
  RotateCcw,
} from "lucide-react";
import Link from "next/link";

export interface ReceiptRefundItem {
  id: string;
  razorpayRefundId?: string | null;
  amount: number;
  currency: string;
  speedRequested: string;
  speedProcessed?: string | null;
  status: string;
  reason: string;
  adminNote?: string | null;
  rrn?: string | null;
  requestedBy: string;
  processedAt?: string | Date | null;
  createdAt: string | Date;
}

export interface ReceiptData {
  _id?: string;
  id?: string;
  invoiceNumber: string;
  amount: number;
  refundedAmount?: number;
  currency: string;
  status: string;
  paymentGateway: string;
  razorpayOrderId?: string | null;
  razorpayPaymentId?: string | null;
  createdAt: string | Date;
  refunds?: ReceiptRefundItem[];
  user: {
    userId?: string;
    name: string;
    email: string;
  };
  product: {
    productId?: string;
    title: string;
    price: number;
    badge?: string;
    items?: Array<{
      id?: string;
      title: string;
      price: number;
      quantity: number;
    }>;
  };
  paymentDetails?: {
    paidAt?: string | Date;
    failedAt?: string | Date;
    paymentMethod?: string;
    method?: string;
    bank?: string;
    vpa?: string;
    wallet?: string;
    cardBrand?: string;
    cardLast4?: string;
    cardType?: string;
    cardIssuer?: string;
    contact?: string;
    email?: string;
    rrn?: string;
    bankTransactionId?: string;
    upiTransactionId?: string;
    authCode?: string;
    gatewayFee?: number;
    gatewayTax?: number;
    errorCode?: string;
    errorDescription?: string;
    errorReason?: string;
    errorSource?: string;
    errorStep?: string;
    verifiedVia?: string;
  };
  receipt?: {
    receiptNumber: string;
    issuedAt: string | Date;
    subtotal: number;
    vatAmount: number;
    totalAmount: number;
    currency: string;
  };
}

interface ReceiptViewProps {
  order: ReceiptData;
  backHref?: string;
  isAdminView?: boolean;
  topBanner?: React.ReactNode;
}

function getInstrumentSummary(details?: ReceiptData["paymentDetails"]): string {
  if (!details) return "Online Payment";

  const method = details.method?.toLowerCase();
  if (method === "card" || details.cardLast4) {
    const brand = details.cardBrand || "Card";
    const type = details.cardType ? ` (${details.cardType})` : "";
    const last4 = details.cardLast4 ? ` •••• ${details.cardLast4}` : "";
    return `${brand}${type}${last4}`;
  }
  if (method === "upi" && details.vpa) {
    return `UPI (${details.vpa})`;
  }
  if (method === "netbanking" && details.bank) {
    return `NetBanking • Bank: ${details.bank}`;
  }
  if (method === "wallet" && details.wallet) {
    return `Wallet • ${details.wallet.toUpperCase()}`;
  }
  return details.paymentMethod || "Razorpay";
}

function getMethodLabel(details?: ReceiptData["paymentDetails"]): string {
  if (!details) return "Online Payment";
  const method = details.method?.toLowerCase();
  if (method === "card" || details.cardLast4) {
    const brand = details.cardBrand || "Card";
    const type = details.cardType ? ` (${details.cardType})` : "";
    return `${brand}${type}`;
  }
  return getInstrumentSummary(details);
}

function getBankReference(details?: ReceiptData["paymentDetails"]): string | null {
  if (!details) return null;
  return (
    details.upiTransactionId ||
    details.bankTransactionId ||
    details.rrn ||
    details.authCode ||
    null
  );
}

function formatReceiptDate(dateInput: string | Date): string {
  const d = new Date(dateInput);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

function formatReceiptTime(dateInput: string | Date): string {
  const d = new Date(dateInput);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleTimeString("en-US", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });
}

interface DetailField {
  label: string;
  value: string;
  icon: React.ComponentType<{ className?: string }>;
  mono?: boolean;
  breakAll?: boolean;
  copyable?: boolean;
}

function ReceiptDetailRow({ fields }: { fields: DetailField[] }) {
  const gridColsClass =
    fields.length >= 4
      ? "md:grid-cols-4"
      : fields.length === 3
      ? "md:grid-cols-3"
      : fields.length === 2
      ? "md:grid-cols-2"
      : "md:grid-cols-1";

  return (
    <div className={`grid grid-cols-1 sm:grid-cols-2 ${gridColsClass} gap-4`}>
      {fields.map((field, idx) => {
        const Icon = field.icon;
        return (
          <div
            key={field.label}
            className={`flex items-start gap-2.5 min-w-0 ${
              idx > 0 ? "md:border-l md:border-slate-200/80 md:pl-4" : ""
            }`}
          >
            <Icon className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
            <div className="min-w-0 flex-1">
              <p className="text-xs font-medium text-slate-500">
                {field.label}
              </p>
              <div className="flex items-center gap-1 mt-0.5">
                <p
                  className={`text-[13px] font-semibold text-slate-900 break-words [overflow-wrap:anywhere] ${
                    field.mono ? "font-mono" : ""
                  }`}
                >
                  {field.value}
                </p>
                {field.copyable && field.value !== "—" && (
                  <CopyButton value={field.value} label={field.label} />
                )}
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

function ReceiptSection({
  title,
  icon: Icon,
  children,
}: {
  title: string;
  icon: React.ComponentType<{ className?: string }>;
  children: React.ReactNode;
}) {
  return (
    <section className="mt-4">
      <div className="flex items-center gap-2 mb-1.5 px-1">
        <Icon className="w-4 h-4 text-blue-600 shrink-0" />
        <h3 className="text-[13px] sm:text-[15px] font-bold text-slate-900 tracking-tight">
          {title}
        </h3>
      </div>
      <div className="bg-white/95 backdrop-blur-xs border border-slate-200/85 rounded-2xl px-4 py-3 shadow-[0_2px_12px_rgba(15,23,42,0.03)]">
        {children}
      </div>
    </section>
  );
}

export default function ReceiptView({
  order,
  backHref = "/",
  isAdminView = false,
  topBanner,
}: ReceiptViewProps) {
  const statusLower = String(order.status || "").toLowerCase();
  const isPaid = statusLower === "paid" || statusLower === "succeeded";
  const isPartiallyRefunded = statusLower === "partially_refunded";
  const isRefunded = statusLower === "refunded";
  const isPaymentSettled = isPaid || isPartiallyRefunded || isRefunded;
  const isPending = statusLower === "pending";

  const refundSummary = computeClientRefundSummary(
    Number(order.amount),
    order.refundedAmount,
    order.refunds || []
  );

  const subtotal =
    order.receipt?.subtotal ?? Number((order.amount / 1.18).toFixed(2));
  const gstAmount =
    order.receipt?.vatAmount ?? Number((order.amount - subtotal).toFixed(2));
  const cgst = Number((gstAmount / 2).toFixed(2));
  const sgst = Number((gstAmount - cgst).toFixed(2));

  const issuedAt = order.receipt?.issuedAt || order.createdAt;
  const details = order.paymentDetails;
  const methodLabel = getMethodLabel(details);
  const bankReference = getBankReference(details);
  const currencyCode = (order.currency || "INR").toUpperCase();

  const lineItems =
    order.product?.items && order.product.items.length > 0
      ? order.product.items
      : [
          {
            title: order.product?.title || "Tech Product Order",
            price: subtotal,
            quantity: 1,
          },
        ];

  const transactionFields: DetailField[] = [
    {
      label: "Payment Method",
      value: methodLabel,
      icon: CreditCard,
      mono: false,
    },
    ...(details?.cardLast4
      ? [
          {
            label: "Card Last 4 Digits",
            value: details.cardLast4,
            icon: CreditCard,
            mono: true,
          },
        ]
      : []),
    ...(order.razorpayPaymentId
      ? [
          {
            label: "Razorpay Payment ID",
            value: order.razorpayPaymentId,
            icon: FileText,
            mono: true,
          },
        ]
      : []),
    ...(bankReference
      ? [
          {
            label: "Bank Reference No.",
            value: bankReference,
            icon: Landmark,
            mono: true,
          },
        ]
      : []),
  ];

  const failureReasonText =
    !isPaymentSettled && !isPending && details?.errorDescription
      ? details.errorCode
        ? `${details.errorDescription} (${details.errorCode})`
        : details.errorDescription
      : null;

  const customerFields: DetailField[] = [
    {
      label: "Customer Name",
      value: order.user?.name || "Customer",
      icon: User,
    },
    {
      label: "Email Address",
      value: details?.email || order.user?.email || "—",
      icon: Mail,
      breakAll: true,
      copyable: true,
    },
    ...(details?.contact
      ? [
          {
            label: "Phone Number",
            value: details.contact,
            icon: Phone,
            copyable: true,
          },
        ]
      : []),
  ];

  return (
    <div className="max-w-4xl mx-auto px-4 py-6 sm:py-8">
      {/* Top Action Bar outside card */}
      <div className="mb-4 flex items-center justify-between gap-4 print:hidden">
        <Link
          href={backHref}
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-600 hover:text-blue-600 transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>{isAdminView ? "Back to Orders" : "Back to Store"}</span>
        </Link>
      </div>

      {topBanner && <div className="mb-4 print:hidden">{topBanner}</div>}

      {/* Main Receipt Card */}
      <div className="relative overflow-hidden rounded-2xl border border-blue-100/90 bg-gradient-to-b from-[#f8fbff] via-white to-[#f2f7ff] shadow-[0_20px_60px_-18px_rgba(30,64,175,0.14)] text-slate-800">
        {/* Decorative Top-Right & Bottom Waves matching design */}
        <svg
          aria-hidden="true"
          viewBox="0 0 900 220"
          preserveAspectRatio="none"
          className="pointer-events-none absolute top-0 right-0 w-full h-44 opacity-80"
        >
          <path
            d="M420,0 C560,75 700,15 900,95 L900,0 Z"
            fill="#dbeafe"
            fillOpacity="0.55"
          />
          <path
            d="M540,0 C680,105 790,55 900,145 L900,0 Z"
            fill="#bfdbfe"
            fillOpacity="0.45"
          />
        </svg>

        <svg
          aria-hidden="true"
          viewBox="0 0 900 120"
          preserveAspectRatio="none"
          className="pointer-events-none absolute bottom-0 left-0 w-full h-24 opacity-90"
        >
          <path
            d="M0,75 C220,25 480,110 900,30 L900,120 L0,120 Z"
            fill="#bfdbfe"
            fillOpacity="0.5"
          />
          <path
            d="M0,95 C260,55 560,120 900,55 L900,120 L0,120 Z"
            fill="#60a5fa"
            fillOpacity="0.35"
          />
        </svg>

        <div className="relative z-10 p-5 sm:p-8 lg:p-9">
          {/* Hero Status Burst */}
          <div className="text-center pt-2 pb-6">
            <div className="relative inline-flex items-center justify-center mb-3.5">
              {isPaid ? (
                <>
                  <div className="w-20 h-20 rounded-full bg-emerald-100/80 flex items-center justify-center">
                    <div className="w-14 h-14 rounded-full bg-emerald-500 text-white flex items-center justify-center shadow-lg shadow-emerald-500/30">
                      <Check className="w-8 h-8 stroke-[3]" />
                    </div>
                  </div>
                  <span className="absolute -top-0.5 -right-2 w-2 h-2 rounded-full bg-emerald-400" />
                  <span className="absolute top-3 -left-3.5 w-1.5 h-1.5 rounded-full bg-emerald-400" />
                  <span className="absolute -bottom-0.5 -left-2 w-2 h-2 rounded-full bg-emerald-300" />
                  <span className="absolute bottom-2 -right-3 w-1.5 h-1.5 rounded-full bg-emerald-500" />
                </>
              ) : isRefunded || isPartiallyRefunded ? (
                <div className="w-20 h-20 rounded-full bg-indigo-100/80 flex items-center justify-center">
                  <div className="w-14 h-14 rounded-full bg-indigo-600 text-white flex items-center justify-center shadow-lg shadow-indigo-500/30">
                    <RotateCcw className="w-7 h-7 stroke-[2.5]" />
                  </div>
                </div>
              ) : isPending ? (
                <div className="w-20 h-20 rounded-full bg-amber-100/80 flex items-center justify-center">
                  <div className="w-14 h-14 rounded-full bg-amber-500 text-white flex items-center justify-center shadow-lg shadow-amber-500/30">
                    <Clock className="w-8 h-8 stroke-[2.5]" />
                  </div>
                </div>
              ) : (
                <div className="w-20 h-20 rounded-full bg-rose-100/80 flex items-center justify-center">
                  <div className="w-14 h-14 rounded-full bg-rose-500 text-white flex items-center justify-center shadow-lg shadow-rose-500/30">
                    <XCircle className="w-8 h-8 stroke-[2.5]" />
                  </div>
                </div>
              )}
            </div>

            <h1 className="text-2xl sm:text-[26px] font-extrabold tracking-tight text-slate-900">
              {isPaid
                ? "Payment Successful!"
                : isRefunded
                ? "Order Refunded"
                : isPartiallyRefunded
                ? "Partially Refunded"
                : isPending
                ? "Payment Pending"
                : "Payment Failed / Incomplete"}
            </h1>
            <p className="text-sm text-slate-600 mt-1 max-w-2xl mx-auto break-words [overflow-wrap:anywhere]">
              {isPaid
                ? "Your order has been placed and payment is confirmed."
                : isRefunded
                ? `${formatINR(refundSummary.processedAmount)} has been refunded for this order.`
                : isPartiallyRefunded
                ? `${formatINR(refundSummary.processedAmount)} refunded out of ${formatINR(Number(order.amount))}.`
                : isPending
                ? "Your order has been created and is awaiting payment confirmation."
                : details?.errorDescription ||
                  "This payment attempt did not complete. Please review the details below."}
            </p>
          </div>

          {/* 1. Company Info + Tax Invoice Metadata Card */}
          <div className="bg-white/95 backdrop-blur-xs border border-slate-200/85 rounded-2xl p-5 shadow-[0_2px_12px_rgba(15,23,42,0.03)]">
            <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-center">
              {/* Left: Company Identity */}
              <div className="md:col-span-7 space-y-3 md:pr-5 md:border-r md:border-slate-200/80">
                <div className="flex items-start gap-3.5">
                  <div className="h-12 w-12 rounded-xl bg-gradient-to-br from-blue-500 to-blue-600 flex items-center justify-center text-white shrink-0 shadow-sm shadow-blue-500/20">
                    <BrandLogoMark className="w-6 h-6" />
                  </div>
                  <div className="space-y-1">
                    <h2 className="text-base font-extrabold tracking-tight text-slate-900">
                      PaymentHub Technologies Pvt. Ltd.
                    </h2>
                    <div className="flex items-start gap-1.5 text-xs text-slate-600">
                      <MapPin className="w-3.5 h-3.5 text-blue-600 shrink-0 mt-0.5" />
                      <span>HSR Layout Sector 2, Bengaluru, Karnataka 560102, India</span>
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 pt-2 border-t border-slate-100 text-xs text-slate-600">
                  <span className="inline-flex items-center gap-1.5 font-medium text-slate-700">
                    <Scale className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                    <span>
                      GSTIN:{" "}
                      <span className="font-mono font-semibold text-slate-900">
                        29AABCA1234F1Z5
                      </span>
                    </span>
                  </span>
                  <span className="text-slate-300" aria-hidden="true">
                    |
                  </span>
                  <span className="font-medium text-slate-700">
                    Place of Supply: Karnataka (29)
                  </span>
                </div>
              </div>

              {/* Right: Tax Invoice Metadata */}
              <div className="md:col-span-5 space-y-2.5">
                <div className="inline-flex items-center px-2.5 py-1 rounded-lg bg-blue-50 border border-blue-100 text-blue-700 text-xs font-bold uppercase tracking-wider">
                  Tax Invoice &amp; Payment Receipt
                </div>

                <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1.5 text-sm items-center">
                  <dt className="text-slate-500 font-medium">Invoice No.</dt>
                  <dd className="font-bold text-slate-900 font-mono text-xs sm:text-sm break-all inline-flex items-center gap-1">
                    <span>: {order.invoiceNumber}</span>
                    <CopyButton value={order.invoiceNumber} label="Invoice number" />
                  </dd>

                  {order.receipt?.receiptNumber && (
                    <>
                      <dt className="text-slate-500 font-medium">Receipt No.</dt>
                      <dd className="font-semibold text-slate-800 font-mono text-xs break-all inline-flex items-center gap-1">
                        <span>: {order.receipt.receiptNumber}</span>
                        <CopyButton
                          value={order.receipt.receiptNumber}
                          label="Receipt number"
                        />
                      </dd>
                    </>
                  )}

                  <dt className="text-slate-500 font-medium">Issue Date</dt>
                  <dd className="font-medium text-slate-800">
                    : {formatReceiptDate(issuedAt)}
                  </dd>

                  <dt className="text-slate-500 font-medium">Issue Time</dt>
                  <dd className="font-medium text-slate-800">
                    : {formatReceiptTime(issuedAt)}
                  </dd>
                </dl>
              </div>
            </div>
          </div>

          {/* 2. Redesigned Status Banner (Section 1 fixed cleanly) */}
          <div
            className={`mt-4 rounded-2xl border px-4 sm:px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
              isPaid
                ? "bg-emerald-50/85 border-emerald-200/90 text-emerald-950"
                : isRefunded || isPartiallyRefunded
                ? "bg-indigo-50/85 border-indigo-200/90 text-indigo-950"
                : isPending
                ? "bg-amber-50/85 border-amber-200/90 text-amber-950"
                : "bg-rose-50/85 border-rose-200/90 text-rose-950"
            }`}
          >
            <div className="flex items-center gap-3.5 min-w-0">
              <div
                className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 text-white shadow-xs ${
                  isPaid
                    ? "bg-emerald-500 shadow-emerald-500/20"
                    : isRefunded || isPartiallyRefunded
                    ? "bg-indigo-600 shadow-indigo-500/20"
                    : isPending
                    ? "bg-amber-500 shadow-amber-500/20"
                    : "bg-rose-500 shadow-rose-500/20"
                }`}
              >
                {isPaid ? (
                  <Check className="w-5 h-5 stroke-[2.75]" />
                ) : isRefunded || isPartiallyRefunded ? (
                  <RotateCcw className="w-4 h-4" />
                ) : isPending ? (
                  <Clock className="w-5 h-5" />
                ) : (
                  <XCircle className="w-5 h-5" />
                )}
              </div>

              <div className="min-w-0">
                <p className="text-sm font-bold leading-snug">
                  {isPaid
                    ? "Payment Confirmed"
                    : isRefunded
                    ? "Full Refund Processed"
                    : isPartiallyRefunded
                    ? "Partial Refund Processed"
                    : isPending
                    ? "Payment Pending Confirmation"
                    : "Payment Failed / Incomplete"}
                </p>
                <p className="text-xs opacity-85 mt-0.5 break-words">
                  {details?.paidAt
                    ? `Paid on ${formatReceiptDate(details.paidAt)} at ${formatReceiptTime(details.paidAt)} via ${methodLabel}`
                    : `Gateway: ${order.paymentGateway.toUpperCase()} • ${methodLabel}`}
                </p>
              </div>
            </div>

            <span
              className={`inline-flex items-center px-3 py-1 rounded-lg text-xs font-bold uppercase tracking-wider shrink-0 self-start sm:self-center shadow-xs ${
                isPaid
                  ? "bg-emerald-600 text-white"
                  : isRefunded || isPartiallyRefunded
                  ? "bg-indigo-600 text-white"
                  : isPending
                  ? "bg-amber-600 text-white"
                  : "bg-rose-600 text-white"
              }`}
            >
              {order.status.replace("_", " ")}
            </span>
          </div>

          {/* 3. Transaction & Payment Proof */}
          <ReceiptSection title="Transaction & Payment Proof" icon={CreditCard}>
            <ReceiptDetailRow fields={transactionFields} />
            {failureReasonText && (
              <div className="mt-3.5 pt-3.5 border-t border-slate-100">
                <div className="flex items-start gap-2.5 rounded-xl bg-rose-50/75 border border-rose-200/75 px-3.5 py-2.5 min-w-0">
                  <XCircle className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" />
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-semibold text-rose-700">
                      Failure Reason
                    </p>
                    <p className="text-[13px] font-medium text-rose-950 mt-0.5 break-words [overflow-wrap:anywhere] whitespace-pre-wrap leading-relaxed">
                      {failureReasonText}
                    </p>
                  </div>
                </div>
              </div>
            )}
          </ReceiptSection>

          {/* 4. Customer Details */}
          <ReceiptSection title="Customer Details" icon={User}>
            <ReceiptDetailRow fields={customerFields} />
          </ReceiptSection>

          {/* 5. Itemized Line Items Table */}
          <div className="mt-5 bg-white/95 backdrop-blur-xs border border-slate-200/85 rounded-2xl overflow-hidden shadow-[0_2px_12px_rgba(15,23,42,0.03)]">
            <div className="overflow-x-auto">
              <table className="w-full text-[13px] text-left">
                <thead className="bg-slate-50/90 border-b border-slate-200/80 text-slate-600 text-xs font-semibold">
                  <tr>
                    <th className="py-3 px-4">Description</th>
                    <th className="py-3 px-4 text-center">GST Rate</th>
                    <th className="py-3 px-4 text-center">Quantity</th>
                    <th className="py-3 px-4 text-right">Unit Rate</th>
                    <th className="py-3 px-4 text-right">Taxable Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {lineItems.map((item, idx) => {
                    const qty = item.quantity || 1;
                    const rate = Number(item.price || 0);
                    const lineTotal = rate * qty;

                    return (
                      <tr key={idx} className="hover:bg-slate-50/50 transition-colors">
                        <td className="py-3.5 px-4 font-semibold text-slate-900 min-w-[180px]">
                          {item.title}
                        </td>
                        <td className="py-3.5 px-4 text-center text-slate-700 font-medium">
                          18%
                        </td>
                        <td className="py-3.5 px-4 text-center font-medium text-slate-800">
                          {qty}
                        </td>
                        <td className="py-3.5 px-4 text-right text-slate-700 tabular-nums whitespace-nowrap">
                          {formatINR(rate)}
                        </td>
                        <td className="py-3.5 px-4 text-right font-bold text-slate-900 tabular-nums whitespace-nowrap">
                          {formatINR(lineTotal)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* 6. Tax Summary & Total Paid */}
          <ReceiptSection title="Tax Summary" icon={Calculator}>
            <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-center">
              <div className="md:col-span-8">
                <div className="grid grid-cols-3 gap-3 sm:gap-4">
                  <div className="pr-2 border-r border-slate-200/80">
                    <p className="text-xs text-slate-500 font-medium">
                      Taxable Value Subtotal
                    </p>
                    <p className="text-[13px] sm:text-[15px] font-bold text-slate-900 mt-0.5 tabular-nums">
                      {formatINR(subtotal)}
                    </p>
                  </div>

                  <div className="pr-2 border-r border-slate-200/80">
                    <p className="text-xs text-slate-500 font-medium">
                      CGST (9%)
                    </p>
                    <p className="text-[13px] sm:text-[15px] font-bold text-slate-900 mt-0.5 tabular-nums">
                      {formatINR(cgst)}
                    </p>
                  </div>

                  <div>
                    <p className="text-xs text-slate-500 font-medium">
                      SGST (9%)
                    </p>
                    <p className="text-[13px] sm:text-[15px] font-bold text-slate-900 mt-0.5 tabular-nums">
                      {formatINR(sgst)}
                    </p>
                  </div>
                </div>
              </div>

              <div className="md:col-span-4 rounded-xl bg-blue-50/90 border border-blue-100 px-4 py-2.5 text-center md:text-right">
                <p className="text-[13px] font-bold text-blue-700">
                  Total Paid ({currencyCode})
                </p>
                <p className="text-xl sm:text-2xl font-black text-blue-600 tracking-tight mt-0.5 tabular-nums">
                  {formatINR(Number(order.amount))}
                </p>
              </div>
            </div>
          </ReceiptSection>

          {/* 7. Refund Summary & History (when refunds exist or refunded > 0) */}
          {((order.refunds && order.refunds.length > 0) ||
            refundSummary.processedAmount > 0) && (
            <ReceiptSection title="Refund Summary & History" icon={RotateCcw}>
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-3.5 rounded-xl bg-slate-50 border border-slate-200/75 text-xs">
                  <div>
                    <p className="text-slate-500 font-medium">Total Paid</p>
                    <p className="text-sm font-bold text-slate-900 mt-0.5 tabular-nums">
                      {formatINR(Number(order.amount))}
                    </p>
                  </div>
                  <div>
                    <p className="text-slate-500 font-medium">Total Refunded</p>
                    <p className="text-sm font-bold text-indigo-700 mt-0.5 tabular-nums">
                      {formatINR(refundSummary.processedAmount)}
                    </p>
                  </div>
                  <div>
                    <p className="text-slate-500 font-medium">
                      Remaining Balance
                    </p>
                    <p className="text-sm font-bold text-slate-900 mt-0.5 tabular-nums">
                      {formatINR(refundSummary.remainingRefundable)}
                    </p>
                  </div>
                </div>

                {order.refunds && order.refunds.length > 0 && (
                  <div className="divide-y divide-slate-100 border border-slate-200/70 rounded-xl overflow-hidden bg-white">
                    {order.refunds.map((ref) => (
                        <div
                          key={ref.id}
                          className="p-3.5 flex flex-col sm:flex-row sm:items-start justify-between gap-3 text-sm"
                        >
                          <div className="space-y-1 min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-bold text-slate-900 text-sm tabular-nums">
                                {formatINR(Number(ref.amount))}
                              </span>
                              <RefundStatusBadge status={ref.status} />
                              <span className="px-2.5 py-0.5 rounded-lg bg-slate-100 text-slate-600 text-xs font-semibold uppercase">
                                {ref.speedProcessed || ref.speedRequested}
                              </span>
                              <span className="text-xs text-slate-400 capitalize">
                                Requested by {ref.requestedBy}
                              </span>
                            </div>

                            <p className="text-slate-700 break-words [overflow-wrap:anywhere] whitespace-pre-wrap">
                              {ref.reason}
                            </p>

                            {ref.adminNote && (
                              <p className="text-xs text-slate-500 italic break-words [overflow-wrap:anywhere] whitespace-pre-wrap">
                                Admin note: {ref.adminNote}
                              </p>
                            )}

                            {(ref.razorpayRefundId || ref.rrn) && (
                              <p className="text-xs font-mono text-slate-500 break-words [overflow-wrap:anywhere]">
                                {ref.razorpayRefundId
                                  ? `Refund ID: ${ref.razorpayRefundId}`
                                  : ""}
                                {ref.razorpayRefundId && ref.rrn ? " • " : ""}
                                {ref.rrn ? `Bank RRN: ${ref.rrn}` : ""}
                              </p>
                            )}
                          </div>

                          <div className="text-xs text-slate-400 whitespace-nowrap shrink-0">
                            {formatReceiptDate(ref.processedAt || ref.createdAt)}{" "}
                            {formatReceiptTime(ref.processedAt || ref.createdAt)}
                          </div>
                        </div>
                    ))}
                  </div>
                )}
              </div>
            </ReceiptSection>
          )}

          {/* 8. Official Invoice Footer */}
          <div className="mt-6 pt-2 text-center space-y-1 text-xs text-slate-600">
            <p className="inline-flex items-center justify-center gap-1.5">
              <Info className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <span>
                This is a computer-generated GST Tax Invoice and does not require a physical signature.
              </span>
            </p>
            <p className="font-semibold text-slate-700">
              PaymentHub • Authorized Receipt
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
