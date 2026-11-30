"use client";

import React, { useState } from "react";
import { RotateCcw } from "lucide-react";
import { formatINR, getErrorMessage } from "@/lib/utils";
import SlideOverDrawer from "@/components/ui/SlideOverDrawer";
import { FormAlert, FormField, getInputClassName } from "@/components/ui/FormField";
import {
  OrderRefundBalanceSummary,
  RefundSpeedSelector,
  validateRefundAmount,
} from "@/components/RefundFormControls";

interface RefundRequestDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  orderId: string;
  invoiceNumber: string;
  orderAmount: number;
  alreadyRefunded: number;
  remainingRefundable: number;
  onSubmitted: () => Promise<void> | void;
}

const QUICK_REASONS = [
  "Product did not meet expectations",
  "Duplicate or accidental purchase",
  "Technical issue with item / service",
];

function RefundRequestForm({
  orderId,
  orderAmount,
  alreadyRefunded,
  remainingRefundable,
  onSubmitted,
  onSubmittingChange,
  onClose,
}: Omit<RefundRequestDrawerProps, "isOpen" | "invoiceNumber"> & {
  onSubmittingChange: (submitting: boolean) => void;
}) {
  const [mode, setMode] = useState<"full" | "partial">("full");
  const [amountInput, setAmountInput] = useState(remainingRefundable.toFixed(2));
  const [speed, setSpeed] = useState<"normal" | "optimum">("normal");
  const [reason, setReason] = useState("");
  const [fieldErrors, setFieldErrors] = useState<{
    amount?: string;
    reason?: string;
  }>({});
  const [submitError, setSubmitError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);

    const nextErrors: { amount?: string; reason?: string } = {};
    const cleanReason = reason.trim();
    if (cleanReason.length < 5) {
      nextErrors.reason = "Please enter at least 5 characters explaining your refund reason.";
    }

    if (mode === "partial") {
      const amountErr = validateRefundAmount(amountInput, remainingRefundable);
      if (amountErr) nextErrors.amount = amountErr;
    }

    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      return;
    }

    setFieldErrors({});
    onSubmittingChange(true);
    try {
      const parsedAmount = Number(amountInput);
      const res = await fetch(`/api/orders/${orderId}/refund-request`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          amount: mode === "full" ? undefined : Number(parsedAmount.toFixed(2)),
          speed,
          reason: cleanReason,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setSubmitError(data.error || "Could not submit refund request.");
        return;
      }

      await onSubmitted();
      onClose();
    } catch (err: unknown) {
      setSubmitError(
        getErrorMessage(err, "Network error while submitting refund request.")
      );
    } finally {
      onSubmittingChange(false);
    }
  };

  return (
    <form
      id="refund-request-form"
      noValidate
      onSubmit={handleSubmit}
      className="p-6 space-y-5 text-sm"
    >
      <OrderRefundBalanceSummary
        orderAmount={orderAmount}
        alreadyRefunded={alreadyRefunded}
        remainingRefundable={remainingRefundable}
      />

      <FormField label="Refund Type">
        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() => {
              setMode("full");
              setAmountInput(remainingRefundable.toFixed(2));
              setFieldErrors((prev) => ({ ...prev, amount: undefined }));
            }}
            className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
              mode === "full"
                ? "border-blue-600 bg-blue-50/70 ring-1 ring-blue-600/20"
                : "border-slate-200 hover:border-slate-300"
            }`}
          >
            <p className="font-bold text-slate-900">Full Remaining</p>
            <p className="text-xs text-slate-500 mt-0.5">
              {formatINR(remainingRefundable)}
            </p>
          </button>

          <button
            type="button"
            onClick={() => setMode("partial")}
            className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
              mode === "partial"
                ? "border-blue-600 bg-blue-50/70 ring-1 ring-blue-600/20"
                : "border-slate-200 hover:border-slate-300"
            }`}
          >
            <p className="font-bold text-slate-900">Partial Amount</p>
            <p className="text-xs text-slate-500 mt-0.5">
              Choose custom ₹ amount
            </p>
          </button>
        </div>
      </FormField>

      {mode === "partial" && (
        <FormField
          label="Requested Amount (INR)"
          requiredMark
          error={fieldErrors.amount}
        >
          <input
            type="number"
            step="0.01"
            value={amountInput}
            onChange={(e) => {
              setAmountInput(e.target.value);
              if (fieldErrors.amount) {
                setFieldErrors((prev) => ({ ...prev, amount: undefined }));
              }
            }}
            placeholder="Enter amount (e.g. 250.00)"
            className={getInputClassName(Boolean(fieldErrors.amount), "font-bold")}
          />
        </FormField>
      )}

      <FormField label="Preferred Refund Speed">
        <RefundSpeedSelector value={speed} onChange={setSpeed} />
      </FormField>

      <FormField
        label="Reason for Refund"
        requiredMark
        error={fieldErrors.reason}
      >
        <div className="flex flex-wrap gap-1.5 mb-2">
          {QUICK_REASONS.map((preset) => (
            <button
              key={preset}
              type="button"
              onClick={() => {
                setReason(preset);
                setFieldErrors((prev) => ({ ...prev, reason: undefined }));
              }}
              className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs text-slate-700 font-medium cursor-pointer transition-colors"
            >
              {preset}
            </button>
          ))}
        </div>
        <textarea
          rows={3}
          value={reason}
          onChange={(e) => {
            setReason(e.target.value);
            if (fieldErrors.reason) {
              setFieldErrors((prev) => ({ ...prev, reason: undefined }));
            }
          }}
          placeholder="Explain why you are requesting a refund..."
          className={getInputClassName(Boolean(fieldErrors.reason))}
        />
      </FormField>

      {submitError && <FormAlert message={submitError} />}
    </form>
  );
}

export default function RefundRequestDrawer({
  isOpen,
  onClose,
  orderId,
  invoiceNumber,
  orderAmount,
  alreadyRefunded,
  remainingRefundable,
  onSubmitted,
}: RefundRequestDrawerProps) {
  const [submitting, setSubmitting] = useState(false);

  return (
    <SlideOverDrawer
      isOpen={isOpen}
      onClose={onClose}
      title="Request Refund"
      subtitle={invoiceNumber}
      icon={<RotateCcw className="w-4 h-4" />}
      disabledClose={submitting}
      footer={
        <div className="flex items-center justify-end gap-2.5">
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            className="px-4 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-sm font-semibold text-slate-700 cursor-pointer disabled:opacity-50 transition-colors"
          >
            Cancel
          </button>
          <button
            type="submit"
            form="refund-request-form"
            disabled={submitting}
            className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-sm font-semibold text-white shadow-xs disabled:opacity-50 cursor-pointer transition-colors"
          >
            {submitting ? "Submitting..." : "Submit Request"}
          </button>
        </div>
      }
    >
      <RefundRequestForm
        key={`${orderId}-${remainingRefundable}`}
        onClose={onClose}
        orderId={orderId}
        orderAmount={orderAmount}
        alreadyRefunded={alreadyRefunded}
        remainingRefundable={remainingRefundable}
        onSubmitted={onSubmitted}
        onSubmittingChange={setSubmitting}
      />
    </SlideOverDrawer>
  );
}
