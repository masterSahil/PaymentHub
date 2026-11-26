import { prisma } from "@/lib/prisma";
import {
  buildRazorpayFailureDetails,
  buildRazorpayPaymentDetails,
  fetchRazorpayOrderPayments,
  fetchRazorpayRefund,
  getRazorpayClient,
} from "@/lib/razorpay";
import { syncOrderRefundTotals } from "@/lib/refunds";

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

function extractRrn(acquirerData?: Record<string, any> | null): string | null {
  if (!acquirerData) return null;
  return acquirerData.rrn || acquirerData.arn || acquirerData.utr || null;
}

async function syncRazorpayRefundRecord(
  orderId: string,
  userId: string | null,
  paymentId: string | null,
  rzpRefund: any
): Promise<"settled" | "failed" | "imported" | "unchanged"> {
  const internalRefundId =
    typeof rzpRefund?.notes?.internalRefundId === "string"
      ? rzpRefund.notes.internalRefundId
      : null;

  let existing = rzpRefund?.id
    ? await prisma.refund.findUnique({
        where: { razorpayRefundId: rzpRefund.id },
      })
    : null;

  if (!existing && internalRefundId) {
    const byInternalId = await prisma.refund.findUnique({
      where: { id: internalRefundId },
    });
    if (byInternalId && byInternalId.orderId === orderId) {
      existing = byInternalId;
    }
  }

  const nextStatus =
    rzpRefund.status === "processed"
      ? "processed"
      : rzpRefund.status === "failed"
      ? "failed"
      : "pending";
  const rrn = extractRrn(rzpRefund.acquirer_data);
  const amountInr = Number(((Number(rzpRefund.amount) || 0) / 100).toFixed(2));

  if (!existing) {
    if (!rzpRefund?.id || amountInr <= 0) return "unchanged";
    await prisma.refund.create({
      data: {
        orderId,
        userId,
        razorpayRefundId: rzpRefund.id,
        razorpayPaymentId: paymentId,
        amount: amountInr,
        currency: rzpRefund.currency || "INR",
        speedRequested: rzpRefund.speed_requested || "normal",
        speedProcessed: rzpRefund.speed_processed || null,
        status: nextStatus,
        reason: rzpRefund.notes?.reason || "Synced from Razorpay Dashboard",
        rrn,
        requestedBy: "admin",
        processedAt: nextStatus === "processed" ? new Date() : null,
      },
    });
    return "imported";
  }

  const changed =
    existing.razorpayRefundId !== rzpRefund.id ||
    existing.status !== nextStatus ||
    existing.rrn !== rrn ||
    existing.speedProcessed !== (rzpRefund.speed_processed || existing.speedProcessed);

  if (!changed) return "unchanged";

  await prisma.refund.update({
    where: { id: existing.id },
    data: {
      razorpayRefundId: existing.razorpayRefundId || rzpRefund.id,
      status: nextStatus,
      speedProcessed: rzpRefund.speed_processed || existing.speedProcessed,
      rrn: rrn || existing.rrn,
      processedAt:
        nextStatus === "processed"
          ? existing.processedAt || new Date()
          : existing.processedAt,
    },
  });

  if (nextStatus === "processed") return "settled";
  if (nextStatus === "failed") return "failed";
  return "unchanged";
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
    const paymentsRes: any = await fetchRazorpayOrderPayments(order.razorpayOrderId);
    const items: any[] = Array.isArray(paymentsRes?.items) ? paymentsRes.items : [];

    const captured = items.find((p) => p.status === "captured");
    if (captured) {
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
          paymentDetails: paymentDetails as any,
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
            paymentDetails: failureDetails as any,
          },
        });
        orderAction = "updated_to_failed";
        detail = `Marked failed from Razorpay payment ${latestFailed.id}.`;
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
    const rzpRefundsRes = await client.payments.fetchMultipleRefund(
      capturedPaymentId,
      { count: 50 }
    );
    const rzpItems = Array.isArray(rzpRefundsRes?.items) ? rzpRefundsRes.items : [];

    for (const rzpRefund of rzpItems) {
      const syncResult = await syncRazorpayRefundRecord(
        order.id,
        order.userId,
        capturedPaymentId,
        rzpRefund
      );
      if (syncResult === "settled") {
        refundsSettled += 1;
        shouldResyncTotals = true;
      } else if (syncResult === "failed") {
        refundsFailed += 1;
        shouldResyncTotals = true;
      } else if (syncResult === "imported") {
        dashboardRefundsImported += 1;
        shouldResyncTotals = true;
      }
    }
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

  const [pendingOrders, pendingRefunds, recentPaidOrders] = await Promise.all([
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
        status: "pending",
        razorpayRefundId: { not: null },
      },
      select: { id: true, orderId: true, razorpayRefundId: true },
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
  ]);

  const orderIdsToSync = new Map<string, string>();
  for (const o of [...pendingOrders, ...recentPaidOrders]) {
    orderIdsToSync.set(o.id, o.invoiceNumber);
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
    } catch (err: any) {
      console.error(`[Reconcile Order Error] ${invoiceNumber}:`, err);
      summary.errors.push(`${invoiceNumber}: ${err.message || "Sync failed"}`);
    }
  }

  // Fallback check on any standalone pending refund whose order wasn't in the top 25 paid orders
  for (const refund of pendingRefunds) {
    summary.refundsChecked += 1;
    if (orderIdsToSync.has(refund.orderId) || !refund.razorpayRefundId) {
      continue;
    }
    try {
      const rzpRefund = await fetchRazorpayRefund(refund.razorpayRefundId);
      const syncResult = await syncRazorpayRefundRecord(
        refund.orderId,
        null,
        null,
        rzpRefund
      );
      if (syncResult === "settled") {
        summary.refundsSettled += 1;
        await syncOrderRefundTotals(refund.orderId);
      } else if (syncResult === "failed") {
        summary.refundsFailed += 1;
        await syncOrderRefundTotals(refund.orderId);
      }
    } catch (err: any) {
      console.error(`[Reconcile Refund Error] ${refund.razorpayRefundId}:`, err);
      summary.errors.push(
        `Refund ${refund.razorpayRefundId}: ${err.message || "Sync failed"}`
      );
    }
  }

  return summary;
}

