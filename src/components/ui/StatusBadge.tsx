import React from "react";
import { getOrderStatusMeta, getRefundStatusMeta } from "@/lib/refund-status";

/** Pill badge for order payment status using shared status metadata. */
export function OrderStatusBadge({
  status,
  labelOverride,
}: {
  status?: string;
  labelOverride?: string;
}) {
  const meta = getOrderStatusMeta(status);
  return (
    <span
      className={`px-2.5 py-0.5 rounded-lg text-xs font-semibold inline-block whitespace-nowrap ${meta.badgeClass}`}
    >
      {labelOverride ?? meta.label}
    </span>
  );
}

/** Pill badge for refund status using shared status metadata. */
export function RefundStatusBadge({ status }: { status?: string }) {
  const meta = getRefundStatusMeta(status);
  return (
    <span
      className={`px-2.5 py-0.5 rounded-lg text-xs font-semibold inline-block whitespace-nowrap ${meta.badgeClass}`}
    >
      {meta.label}
    </span>
  );
}

/** Pill badge for binary active/inactive or in-stock/out-of-stock states. */
export function BooleanStatusBadge({
  active,
  activeLabel = "Active",
  inactiveLabel = "Inactive",
}: {
  active: boolean;
  activeLabel?: string;
  inactiveLabel?: string;
}) {
  return (
    <span
      className={`px-2.5 py-0.5 rounded-lg text-xs font-semibold border inline-block whitespace-nowrap ${
        active
          ? "bg-emerald-50 text-emerald-700 border-emerald-200"
          : "bg-rose-50 text-rose-700 border-rose-200"
      }`}
    >
      {active ? activeLabel : inactiveLabel}
    </span>
  );
}

