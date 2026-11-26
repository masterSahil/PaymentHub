"use client";

import React from "react";
import { Clock, Zap } from "lucide-react";
import { formatINR } from "@/lib/utils";

export function validateRefundAmount(
  rawAmount: string,
  maxRefundable: number
): string | undefined {
  const trimmed = rawAmount.trim();
  if (!trimmed) {
    return "Please enter a refund amount.";
  }
  const parsed = Number(trimmed);
  if (!Number.isFinite(parsed) || parsed < 1) {
    return "Refund amount must be at least ₹1.00.";
  }
  if (Math.round(parsed * 100) > Math.round(maxRefundable * 100)) {
    return `Amount cannot exceed refundable balance of ${formatINR(maxRefundable)}.`;
  }
  return undefined;
}

export function OrderRefundBalanceSummary({
  orderAmount,
  alreadyRefunded,
  remainingRefundable,
  customerName,
}: {
  orderAmount: number;
  alreadyRefunded: number;
  remainingRefundable: number;
  customerName?: string;
}) {
  return (
    <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-2.5 text-xs">
      {customerName && (
        <div className="flex items-center justify-between pb-2 border-b border-slate-200/70">
          <span className="text-slate-500">Customer</span>
          <span className="font-bold text-slate-900">{customerName}</span>
        </div>
      )}
      <div className="grid grid-cols-3 gap-2.5">
        <div>
          <p className="text-[11px] text-slate-500">Order Total</p>
          <p className="font-bold text-slate-900 mt-0.5">
            {formatINR(orderAmount)}
          </p>
        </div>
        <div>
          <p className="text-[11px] text-slate-500">Refunded</p>
          <p className="font-bold text-slate-700 mt-0.5">
            {formatINR(alreadyRefunded)}
          </p>
        </div>
        <div>
          <p className="text-[11px] text-slate-500">Max Refundable</p>
          <p className="font-bold text-blue-600 mt-0.5">
            {formatINR(remainingRefundable)}
          </p>
        </div>
      </div>
    </div>
  );
}

export function RefundSpeedSelector({
  value,
  onChange,
}: {
  value: "normal" | "optimum";
  onChange: (next: "normal" | "optimum") => void;
}) {
  return (
    <div className="grid grid-cols-2 gap-2.5 text-xs">
      <button
        type="button"
        onClick={() => onChange("normal")}
        className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
          value === "normal"
            ? "border-blue-600 bg-blue-50/70 ring-1 ring-blue-600/20"
            : "border-slate-200 hover:border-slate-300"
        }`}
      >
        <div className="flex items-center gap-1.5 font-bold text-slate-900">
          <Clock className="w-3.5 h-3.5 text-slate-500" />
          <span>Standard</span>
        </div>
        <p className="text-[11px] text-slate-500 mt-0.5">5-7 business days</p>
      </button>

      <button
        type="button"
        onClick={() => onChange("optimum")}
        className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
          value === "optimum"
            ? "border-blue-600 bg-blue-50/70 ring-1 ring-blue-600/20"
            : "border-slate-200 hover:border-slate-300"
        }`}
      >
        <div className="flex items-center gap-1.5 font-bold text-slate-900">
          <Zap className="w-3.5 h-3.5 text-amber-500" />
          <span>Instant</span>
        </div>
        <p className="text-[11px] text-slate-500 mt-0.5">Same-day if eligible</p>
      </button>
    </div>
  );
}
