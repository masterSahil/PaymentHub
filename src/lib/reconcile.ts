import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import {
  buildRazorpayFailureDetails,
  buildRazorpayPaymentDetails,
  fetchRazorpayOrderPayments,
  getRazorpayClient,
  type RazorpayPaymentEntity,
  type RazorpayRefundEntity,
} from "@/lib/razorpay";
import {
  hasOrderRefundDrift,
  syncOrderRefundTotals,
  upsertRazorpayRefundRecord,
} from "@/lib/refunds";
import { getErrorMessage } from "@/lib/utils";

export interface ReconcileOrderOutcome {
  orderId: string;
  invoiceNumber: string;
  action: "updated_to_paid" | "updated_to_failed" | "refunds_synced" | "unchanged" | "error";
  detail: string;
}

export interface ReconcileBatchSummary {
  ordersChecked: number;
  ordersUpdatedToPaid: number;
  ordersUpdatedToFailed: number;
  refundsChecked: number;
  refundsSettled: number;
  refundsFailed: number;
  dashboardRefundsImported: number;
  errors: string[];
  outcomes: ReconcileOrderOutcome[];
}

/**
 * Reconciles a single Order (and its Razorpay payment attempts + refunds) directly against Razorpay APIs.
 */
export async function reconcileOrderWithRazorpay(orderId: string): Promise<{
  outcome: ReconcileOrderOutcome;
  refundsSettled: number;
  refundsFailed: number;
  dashboardRefundsImported: number;
}> {
  const order = await prisma.order.findUnique({
    where: { id: orderId },
    include: { refunds: true },
  });

  if (!order) {
    throw new Error("Order not found.");
  }

  let orderAction: ReconcileOrderOutcome["action"] = "unchanged";
  let detail = "Already in sync with Razorpay.";
  let capturedPaymentId = order.razorpayPaymentId || null;

  // 1. Check pending/failed orders with Razorpay Order ID
  if (
    (order.status === "pending" || order.status === "failed") &&
    order.razorpayOrderId
  ) {
    const paymentsRes = (await fetchRazorpayOrderPayments(
      order.razorpayOrderId
    )) as unknown as { items?: RazorpayPaymentEntity[] };
    const items = Array.isArray(paymentsRes?.items) ? paymentsRes.items : [];

    const captured = items.find((p) => p.status === "captured");
    if (captured?.id) {
      capturedPaymentId = captured.id;
      const paymentDetails = buildRazorpayPaymentDetails(
        captured,
        "reconciliation_sync"
      );
      await prisma.order.update({
        where: { id: order.id },
        data: {
          status: "paid",
          razorpayPaymentId: captured.id,
          paymentDetails: paymentDetails as unknown as Prisma.InputJsonValue,
        },
      });
      orderAction = "updated_to_paid";
      detail = `Found captured payment ${captured.id} on Razorpay.`;
    } else if (order.status === "pending") {
      const failedAttempts = items.filter((p) => p.status === "failed");
      if (failedAttempts.length > 0) {
        const latestFailed = failedAttempts[failedAttempts.length - 1];
        const failureDetails = buildRazorpayFailureDetails(
          latestFailed,
          {},
          "reconciliation_sync"
        );
        await prisma.order.update({
          where: { id: order.id },
          data: {
            status: "failed",
            razorpayPaymentId: latestFailed.id || order.razorpayPaymentId,
            paymentDetails: failureDetails as unknown as Prisma.InputJsonValue,
          },
        });
        orderAction = "updated_to_failed";
        detail = `Marked failed from Razorpay payment ${latestFailed.id || "attempt"}.`;
      }
    }
  }

  // 2. Sync any Razorpay refunds on capturedPaymentId (catches pending settlements & Dashboard refunds)
  let refundsSettled = 0;
  let refundsFailed = 0;
  let dashboardRefundsImported = 0;
  let shouldResyncTotals = false;

  if (capturedPaymentId) {
    const client = getRazorpayClient();
    const rzpRefundsRes = (await client.payments.fetchMultipleRefund(
      capturedPaymentId,
      { count: 50 }
    )) as unknown as { items?: RazorpayRefundEntity[] };
    const rzpItems = Array.isArray(rzpRefundsRes?.items) ? rzpRefundsRes.items : [];

    for (const rzpRefund of rzpItems) {
      const syncResult = await upsertRazorpayRefundRecord({
        orderId: order.id,
        userId: order.userId,
        paymentId: capturedPaymentId,
        rzpRefund,
        defaultReason: "Synced from Razorpay Dashboard",
        defaultCurrency: order.currency || "INR",
      });
      if (syncResult === "settled") {
        refundsSettled += 1;
        shouldResyncTotals = true;
      } else if (syncResult === "failed") {
        refundsFailed += 1;
        shouldResyncTotals = true;
      } else if (syncResult === "updated") {
        shouldResyncTotals = true;
      } else if (syncResult === "imported") {
        dashboardRefundsImported += 1;
        shouldResyncTotals = true;
      }
    }
  }

  // Also heal local Order.refundedAmount/status drift if Order totals disagree with processed Refund rows
  if (!shouldResyncTotals && hasOrderRefundDrift(order)) {
    shouldResyncTotals = true;
  }

  if (shouldResyncTotals) {
    await syncOrderRefundTotals(order.id);
    if (orderAction === "unchanged") {
      orderAction = "refunds_synced";
      detail = "Synced refund settlement & bank RRN with Razorpay.";
    }
  }

  return {
    outcome: {
      orderId: order.id,
      invoiceNumber: order.invoiceNumber,
      action: orderAction,
      detail,
    },
    refundsSettled,
    refundsFailed,
    dashboardRefundsImported,
  };
}

/**
 * Reconciles all pending orders, pending refunds, and recent paid orders against Razorpay.
 */
export async function runBatchReconciliation(): Promise<ReconcileBatchSummary> {
  const summary: ReconcileBatchSummary = {
    ordersChecked: 0,
    ordersUpdatedToPaid: 0,
    ordersUpdatedToFailed: 0,
    refundsChecked: 0,
    refundsSettled: 0,
    refundsFailed: 0,
    dashboardRefundsImported: 0,
    errors: [],
    outcomes: [],
  };

  const [pendingOrders, openOrDriftedRefunds, recentPaidOrders, refundedOrders] =
    await Promise.all([
      prisma.order.findMany({
        where: {
          status: "pending",
          razorpayOrderId: { not: null },
        },
        select: { id: true, invoiceNumber: true },
        orderBy: { createdAt: "desc" },
        take: 40,
      }),
      prisma.refund.findMany({
        where: {
          OR: [
            { status: "pending" },
            {
              razorpayRefundId: { not: null },
              status: { notIn: ["processed", "failed"] },
            },
          ],
        },
        select: {
          id: true,
          orderId: true,
          razorpayRefundId: true,
          order: { select: { invoiceNumber: true } },
        },
        orderBy: { createdAt: "desc" },
        take: 40,
      }),
      prisma.order.findMany({
        where: {
          status: { in: ["paid", "partially_refunded"] },
          razorpayPaymentId: { not: null },
        },
        select: { id: true, invoiceNumber: true },
        orderBy: { createdAt: "desc" },
        take: 25,
      }),
      prisma.order.findMany({
        where: {
          status: "refunded",
          razorpayPaymentId: { not: null },
        },
        select: {
          id: true,
          invoiceNumber: true,
          status: true,
          amount: true,
          refundedAmount: true,
          refunds: {
            select: { amount: true, status: true },
          },
        },
        orderBy: { updatedAt: "desc" },
        take: 50,
      }),
    ]);

  const orderIdsToSync = new Map<string, string>();
  for (const o of [...pendingOrders, ...recentPaidOrders]) {
    orderIdsToSync.set(o.id, o.invoiceNumber);
  }

  // Only reconcile "refunded" orders if DB refund records don't match Order totals (e.g. deleted/altered refund row)
  for (const o of refundedOrders) {
    if (hasOrderRefundDrift(o)) {
      orderIdsToSync.set(o.id, o.invoiceNumber);
    }
  }

  // Ensure any order with an open/pending or non-terminal Razorpay refund is also reconciled via its Order
  for (const refund of openOrDriftedRefunds) {
    summary.refundsChecked += 1;
    if (!orderIdsToSync.has(refund.orderId) && refund.order?.invoiceNumber) {
      orderIdsToSync.set(refund.orderId, refund.order.invoiceNumber);
    }
  }

  for (const [orderId, invoiceNumber] of orderIdsToSync.entries()) {
    summary.ordersChecked += 1;
    try {
      const res = await reconcileOrderWithRazorpay(orderId);
      if (res.outcome.action === "updated_to_paid") {
        summary.ordersUpdatedToPaid += 1;
      } else if (res.outcome.action === "updated_to_failed") {
        summary.ordersUpdatedToFailed += 1;
      }
      summary.refundsSettled += res.refundsSettled;
      summary.refundsFailed += res.refundsFailed;
      summary.dashboardRefundsImported += res.dashboardRefundsImported;
      if (res.outcome.action !== "unchanged") {
        summary.outcomes.push(res.outcome);
      }
    } catch (err: unknown) {
      console.error(`[Reconcile Order Error] ${invoiceNumber}:`, err);
      summary.errors.push(`${invoiceNumber}: ${getErrorMessage(err, "Sync failed")}`);
    }
  }

  return summary;
}

