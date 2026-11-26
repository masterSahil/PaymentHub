export interface RefundSummaryClient {
  processedAmount: number;
  reservedAmount: number;
  remainingRefundable: number;
  hasOpenRefund: boolean;
}

export interface ClientRefundLike {
  amount?: number | string;
  status?: string;
}

const ORDER_STATUS_META: Record<
  string,
  { label: string; badgeClass: string }
> = {
  paid: {
    label: "Paid",
    badgeClass: "bg-emerald-50 text-emerald-700 border border-emerald-200",
  },
  succeeded: {
    label: "Paid",
    badgeClass: "bg-emerald-50 text-emerald-700 border border-emerald-200",
  },
  partially_refunded: {
    label: "Partial Refund",
    badgeClass: "bg-sky-50 text-sky-700 border border-sky-200",
  },
  refunded: {
    label: "Refunded",
    badgeClass: "bg-indigo-50 text-indigo-700 border border-indigo-200",
  },
  pending: {
    label: "Pending",
    badgeClass: "bg-amber-50 text-amber-700 border border-amber-200",
  },
  failed: {
    label: "Failed",
    badgeClass: "bg-rose-50 text-rose-700 border border-rose-200",
  },
};

const REFUND_STATUS_META: Record<
  string,
  { label: string; badgeClass: string }
> = {
  requested: {
    label: "Pending Review",
    badgeClass: "bg-amber-50 text-amber-700 border border-amber-200",
  },
  pending: {
    label: "Processing",
    badgeClass: "bg-sky-50 text-sky-700 border border-sky-200",
  },
  processed: {
    label: "Processed",
    badgeClass: "bg-emerald-50 text-emerald-700 border border-emerald-200",
  },
  rejected: {
    label: "Rejected",
    badgeClass: "bg-slate-100 text-slate-700 border border-slate-200",
  },
  failed: {
    label: "Failed",
    badgeClass: "bg-rose-50 text-rose-700 border border-rose-200",
  },
};

export function getOrderStatusMeta(status?: string) {
  const key = String(status || "pending").toLowerCase();
  return (
    ORDER_STATUS_META[key] || {
      label: key || "Pending",
      badgeClass: "bg-amber-50 text-amber-700 border border-amber-200",
    }
  );
}

export function getRefundStatusMeta(status?: string) {
  const key = String(status || "requested").toLowerCase();
  return (
    REFUND_STATUS_META[key] || {
      label: key || "Requested",
      badgeClass: "bg-slate-100 text-slate-700 border border-slate-200",
    }
  );
}

export function computeClientRefundSummary(
  orderAmount: number,
  refundedAmount?: number,
  refunds: ClientRefundLike[] = []
): RefundSummaryClient {
  const processedFromRows = refunds
    .filter((r) => r.status === "processed")
    .reduce((sum, r) => sum + Number(r.amount || 0), 0);

  const processedAmount = Number(
    Math.max(Number(refundedAmount || 0), processedFromRows).toFixed(2)
  );

  const pendingAmount = refunds
    .filter((r) => r.status === "pending")
    .reduce((sum, r) => sum + Number(r.amount || 0), 0);

  const reservedAmount = Number((processedAmount + pendingAmount).toFixed(2));
  const remainingRefundable = Number(
    Math.max(0, Number(orderAmount || 0) - reservedAmount).toFixed(2)
  );

  const hasOpenRefund = refunds.some(
    (r) => r.status === "requested" || r.status === "pending"
  );

  return {
    processedAmount,
    reservedAmount,
    remainingRefundable,
    hasOpenRefund,
  };
}

