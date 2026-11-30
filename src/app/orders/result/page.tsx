"use client";

import React, { Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { CardSkeleton } from "@/components/Skeletons";
import { BrandLogoMark } from "@/components/BrandLogo";
import CopyButton from "@/components/ui/CopyButton";
import { getReceiptPdfUrl } from "@/lib/receipt-url";
import { Check, Clock, XCircle, AlertTriangle, Download, RefreshCw, Home } from "lucide-react";

function ResultContent() {
  const searchParams = useSearchParams();
  const status = searchParams.get("status") || "successful";
  const orderRef = searchParams.get("ref") || "—";
  const amount = searchParams.get("amount") ? `INR ${Number(searchParams.get("amount")).toFixed(2)}` : "INR 0.00";
  const orderId = searchParams.get("orderId");

  const isSuccess = status === "successful" || status === "paid" || status === "succeeded";
  const isPending = status === "pending" || status === "processing";
  const isFailed = status === "failed" || status === "declined";
  const isCancelled = status === "cancelled" || status === "canceled";

  return (
    <div className="min-h-[80vh] flex flex-col justify-between py-10 px-4 sm:px-6">
      {/* Top bar */}
      <div className="max-w-2xl mx-auto w-full flex items-center justify-between pb-6">
        <Link href="/" className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-lg bg-blue-600 flex items-center justify-center text-white">
            <BrandLogoMark className="w-4 h-4" />
          </div>
          <span className="text-lg font-bold tracking-tight text-slate-900">
            PaymentHub
          </span>
        </Link>

        <Link
          href="/"
          className="p-2 rounded-full hover:bg-slate-100 text-slate-600 hover:text-slate-900 transition-colors"
          title="Back to Home"
        >
          <Home className="w-5 h-5" />
        </Link>
      </div>

      {/* Main Status Presentation Card */}
      <div className="max-w-md mx-auto w-full bg-white rounded-2xl border border-slate-200/90 p-8 text-center space-y-6 shadow-sm my-auto">
        {/* Status Icon */}
        <div className="relative inline-flex items-center justify-center">
          {isSuccess && (
            <div className="relative">
              <div className="w-20 h-20 rounded-full bg-emerald-500 text-white flex items-center justify-center shadow-lg shadow-emerald-500/30">
                <Check className="w-10 h-10 stroke-[3]" />
              </div>
              <div className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-emerald-400" />
              <div className="absolute -bottom-1 -left-1 w-2.5 h-2.5 rounded-full bg-emerald-400" />
            </div>
          )}

          {isPending && (
            <div className="w-20 h-20 rounded-full bg-amber-500 text-white flex items-center justify-center shadow-lg shadow-amber-500/30">
              <Clock className="w-10 h-10" />
            </div>
          )}

          {isFailed && (
            <div className="w-20 h-20 rounded-full bg-rose-500 text-white flex items-center justify-center shadow-lg shadow-rose-500/30">
              <XCircle className="w-10 h-10" />
            </div>
          )}

          {isCancelled && (
            <div className="w-20 h-20 rounded-full bg-slate-500 text-white flex items-center justify-center shadow-lg shadow-slate-500/30">
              <AlertTriangle className="w-10 h-10" />
            </div>
          )}
        </div>

        {/* Heading & Subtext */}
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            {isSuccess && "Payment Successful!"}
            {isPending && "Payment Pending Confirmation"}
            {isFailed && "Payment Declined"}
            {isCancelled && "Payment Cancelled"}
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            {isSuccess && "Your order has been placed successfully."}
            {isPending && "Payment gateway is verifying your payment with the issuing bank."}
            {isFailed && "The transaction could not be completed. Please check your card details."}
            {isCancelled && "You cancelled the checkout process. No funds were debited."}
          </p>
        </div>

        {/* Order Details box */}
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
            <span className="text-slate-500">Amount</span>
            <span className="font-extrabold text-slate-900">{amount}</span>
          </div>
          <div className="flex justify-between items-center">
            <span className="text-slate-500">Payment Gateway</span>
            <span className="font-medium text-slate-800">Online Gateway</span>
          </div>
          <div className="flex justify-between items-center">
            <span className="text-slate-500">Status</span>
            <span
              className={`px-2.5 py-0.5 rounded-lg text-xs font-semibold ${
                isSuccess
                  ? "bg-emerald-50 text-emerald-700"
                  : isPending
                  ? "bg-amber-50 text-amber-700"
                  : isFailed
                  ? "bg-rose-50 text-rose-700"
                  : "bg-slate-100 text-slate-700"
              }`}
            >
              {status.toUpperCase()}
            </span>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="space-y-2.5 pt-2">
          {isSuccess && orderId && (
            <a
              href={getReceiptPdfUrl(orderId)}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full py-3 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 active:bg-blue-800 text-white font-semibold text-sm shadow-xs flex items-center justify-center gap-2 transition-colors"
            >
              <Download className="w-4 h-4" />
              <span>View Receipt</span>
            </a>
          )}

          {isFailed && (
            <Link
              href="/checkout"
              className="w-full py-3 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 active:bg-blue-800 text-white font-semibold text-sm shadow-xs flex items-center justify-center gap-2 transition-colors"
            >
              <RefreshCw className="w-4 h-4" />
              <span>Try Again</span>
            </Link>
          )}

          <Link
            href="/"
            className="w-full py-3 px-4 rounded-xl bg-white hover:bg-slate-50 text-slate-700 font-semibold text-sm border border-slate-200 flex items-center justify-center transition-colors"
          >
            Back to Store
          </Link>
        </div>
      </div>

      {/* Footer */}
      <div className="text-center pt-8 space-y-1.5">
        <p className="text-sm text-slate-500 font-medium">
          Thank you for shopping with PaymentHub!
        </p>
        <div className="flex items-center justify-center gap-1.5 text-sm font-bold text-slate-800">
          <div className="w-6 h-6 rounded-lg bg-blue-600 text-white flex items-center justify-center text-xs">
            P
          </div>
          <span>PaymentHub</span>
        </div>
      </div>
    </div>
  );
}

export default function OrderResultPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-[80vh] flex items-center justify-center p-4">
          <CardSkeleton />
        </div>
      }
    >
      <ResultContent />
    </Suspense>
  );
}

