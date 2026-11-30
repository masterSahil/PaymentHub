"use client";

import React, { useEffect, useState, Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useAuth } from "@/context/AuthContext";
import { CardSkeleton } from "@/components/Skeletons";
import type { ReceiptData } from "@/components/ReceiptView";
import CopyButton from "@/components/ui/CopyButton";
import { getReceiptPdfUrl } from "@/lib/receipt-url";
import { Check, Download, UserPlus } from "lucide-react";

function SuccessContent() {
  const searchParams = useSearchParams();
  const { user, loading: authLoading } = useAuth();
  const orderId = searchParams.get("orderId");
  const refFromQuery = searchParams.get("ref");
  const amountFromQuery = searchParams.get("amount");

  const [order, setOrder] = useState<ReceiptData | null>(null);

  useEffect(() => {
    if (!orderId) return;
    let active = true;
    fetch(`/api/orders/${orderId}/receipt`, { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (active && data?.order) setOrder(data.order);
      })
      .catch((err) => {
        if (active) console.error("[Order Success Receipt Fetch Error]", err);
      });
    return () => {
      active = false;
    };
  }, [orderId]);

  const orderRef = order?.invoiceNumber || refFromQuery || "—";
  const amountFormatted = order?.amount
    ? `INR ${Number(order.amount).toFixed(2)}`
    : amountFromQuery
    ? `INR ${Number(amountFromQuery).toFixed(2)}`
    : "INR 0.00";

  const dateFormatted = order?.createdAt
    ? new Date(order.createdAt).toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
        hour: "numeric",
        minute: "2-digit",
        hour12: true,
      })
    : "—";

  return (
    <div className="min-h-[80vh] flex flex-col justify-between py-10 px-4 sm:px-6">
      {/* Center Success Card */}
      <div className="max-w-md mx-auto w-full bg-white rounded-2xl border border-slate-200/90 p-8 text-center space-y-6 shadow-sm my-auto">
        {/* Green Burst Checkmark matching screenshot */}
        <div className="relative inline-flex items-center justify-center">
          <div className="w-20 h-20 rounded-full bg-emerald-500 text-white flex items-center justify-center shadow-lg shadow-emerald-500/30">
            <Check className="w-10 h-10 stroke-[3]" />
          </div>
          {/* Burst particles */}
          <div className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-emerald-400" />
          <div className="absolute -bottom-1 -left-1 w-2.5 h-2.5 rounded-full bg-emerald-400" />
          <div className="absolute top-2 -left-2 w-1.5 h-1.5 rounded-full bg-emerald-300" />
          <div className="absolute bottom-2 -right-2 w-1.5 h-1.5 rounded-full bg-emerald-300" />
        </div>

        <div>
          <h1 className="text-2xl font-bold text-slate-900">Payment Successful!</h1>
          <p className="text-sm text-slate-500 mt-1">
            Your order has been placed successfully.
          </p>
        </div>

        {/* Order Details box matching screenshot */}
        <div className="bg-slate-50/80 rounded-2xl border border-slate-200/80 p-4 text-sm space-y-3 text-left">
          <div className="flex justify-between items-center gap-2">
            <span className="text-slate-500">Order Reference</span>
            <span className="inline-flex items-center gap-1 font-bold text-slate-900">
              <span>{orderRef}</span>
              {orderRef !== "—" && (
                <CopyButton value={orderRef} label="Invoice number" />
              )}
            </span>
          </div>
          <div className="flex justify-between items-center">
            <span className="text-slate-500">Amount Paid</span>
            <span className="font-extrabold text-slate-900">{amountFormatted}</span>
          </div>
          <div className="flex justify-between items-center">
            <span className="text-slate-500">Payment Method</span>
            <span className="font-medium text-slate-800">
              {order?.paymentDetails?.paymentMethod || "Razorpay"}
            </span>
          </div>
          {order?.razorpayPaymentId && (
            <div className="flex justify-between items-center gap-3">
              <span className="text-slate-500">Payment ID</span>
              <span className="font-mono text-xs font-semibold text-slate-800 truncate">
                {order.razorpayPaymentId}
              </span>
            </div>
          )}
          <div className="flex justify-between items-center">
            <span className="text-slate-500">Transaction Date</span>
            <span className="text-slate-700">{dateFormatted}</span>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="space-y-2.5 pt-2">
          {orderId ? (
            <a
              href={getReceiptPdfUrl(orderId)}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full py-3 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 active:bg-blue-800 text-white font-semibold text-sm shadow-xs flex items-center justify-center gap-2 transition-colors"
            >
              <Download className="w-4 h-4" />
              <span>View Receipt</span>
            </a>
          ) : (
            <Link
              href="/my-orders"
              className="w-full py-3 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 active:bg-blue-800 text-white font-semibold text-sm shadow-xs flex items-center justify-center gap-2 transition-colors"
            >
              <Download className="w-4 h-4" />
              <span>View Receipt</span>
            </Link>
          )}

          <Link
            href="/"
            className="w-full py-3 px-4 rounded-xl bg-white hover:bg-slate-50 text-slate-700 font-semibold text-xs border border-slate-200 flex items-center justify-center transition-colors"
          >
            Back to Store
          </Link>

          {!authLoading && !user && orderId && (
            <div className="mt-3 p-3.5 rounded-xl bg-blue-50/70 border border-blue-200/80 text-left space-y-2">
              <div className="text-xs font-bold text-slate-900">
                Save this receipt to an account
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">
                Sign in or create an account with your checkout email to view this order in My Receipts and request refunds anytime.
              </p>
              <div className="flex items-center gap-2 pt-0.5">
                <Link
                  href={`/login?redirect=${encodeURIComponent(`/orders/${orderId}/receipt`)}`}
                  className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold transition-colors"
                >
                  Sign In
                </Link>
                <Link
                  href={`/register?redirect=${encodeURIComponent(`/orders/${orderId}/receipt`)}${
                    order?.user?.email
                      ? `&email=${encodeURIComponent(order.user.email)}`
                      : ""
                  }`}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold transition-colors"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  <span>Create Account</span>
                </Link>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Footer message matching screenshot */}
      <div className="text-center pt-8">
        <p className="text-xs text-slate-500 font-medium">
          Thank you for shopping with PaymentHub!
        </p>
      </div>
    </div>
  );
}

export default function PaymentSuccessPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-[80vh] flex items-center justify-center p-4">
          <CardSkeleton />
        </div>
      }
    >
      <SuccessContent />
    </Suspense>
  );
}

