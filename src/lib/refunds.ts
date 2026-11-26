import { prisma } from "@/lib/prisma";
import { createRazorpayRefund } from "@/lib/razorpay";

/**
 * Computes how much of an order has been refunded (processed) or reserved (pending + processed).
 */
export async function getOrderRefundSummary(orderId: string, orderAmount: number) {
  const refunds = await prisma.refund.findMany({
    where: {
      orderId,
      status: { in: ["pending", "processed"] },
    },
    select: {
      amount: true,
      status: true,
    },
  });

  let processedAmount = 0;
  let reservedAmount = 0;

  for (const r of refunds) {
    reservedAmount += Number(r.amount || 0);
    if (r.status === "processed") {
      processedAmount += Number(r.amount || 0);
    }
  }

  processedAmount = Number(processedAmount.toFixed(2));
  reservedAmount = Number(reservedAmount.toFixed(2));
  const remainingRefundable = Math.max(
    0,
    Number((orderAmount - reservedAmount).toFixed(2))
  );

  return {
    processedAmount,
    reservedAmount,
    remainingRefundable,
  };
}

/**
 * Recomputes Order.refundedAmount and Order.status ("paid" / "partially_refunded" / "refunded")
 * from processed Refund records in PostgreSQL.
 */
export async function syncOrderRefundTotals(orderId: string) {
  const order = await prisma.order.findUnique({
    where: { id: orderId },
    select: { id: true, amount: true, status: true },
  });

  if (!order) return null;

  const processedRefunds = await prisma.refund.findMany({
    where: {
      orderId,
      status: "processed",
    },
    select: { amount: true },
  });

  const refundedAmount = Number(
    processedRefunds
      .reduce((sum: number, r: { amount: number }) => sum + Number(r.amount || 0), 0)
      .toFixed(2)
  );

  let nextStatus = order.status;
  if (refundedAmount >= order.amount - 0.01 && order.amount > 0) {
    nextStatus = "refunded";
  } else if (refundedAmount > 0) {
    nextStatus = "partially_refunded";
  } else if (order.status === "refunded" || order.status === "partially_refunded") {
    nextStatus = "paid";
  }

  return prisma.order.update({
    where: { id: orderId },
    data: {
      refundedAmount,
      status: nextStatus,
    },
  });
}

export interface ExecuteRefundParams {
  orderId: string;
  amountInInr: number;
  speed: "normal" | "optimum";
  reason: string;
  adminNote?: string;
  existingRefundId?: string;
  requestedBy: "customer" | "admin";
}

/**
 * Validates remaining refundable balance, calls Razorpay Payments Refund API,
 * persists the Refund record, and syncs Order totals atomically.
 */
export async function executeRazorpayRefundForOrder(params: ExecuteRefundParams) {
  const order = await prisma.order.findUnique({
    where: { id: params.orderId },
  });

  if (!order) {
    throw new Error("Order not found.");
  }

  if (order.status !== "paid" && order.status !== "partially_refunded") {
    throw new Error(`Order status '${order.status}' is not eligible for refund.`);
  }

  if (!order.razorpayPaymentId) {
    throw new Error("Order does not have a Razorpay Payment ID to refund.");
  }

  const amount = Number(Number(params.amountInInr).toFixed(2));
  if (!Number.isFinite(amount) || amount < 1) {
    throw new Error("Refund amount must be at least ₹1.00.");
  }

  const { remainingRefundable } = await getOrderRefundSummary(order.id, order.amount);
  if (amount > remainingRefundable + 0.01) {
    throw new Error(
      `Refund amount ₹${amount.toFixed(2)} exceeds remaining refundable balance ₹${remainingRefundable.toFixed(2)}.`
    );
  }

  const rzpRefund = await createRazorpayRefund({
    paymentId: order.razorpayPaymentId,
    amountInInr: amount,
    speed: params.speed,
    receipt: `RF-${order.invoiceNumber}`,
    notes: {
      internalOrderId: order.id,
      invoiceNumber: order.invoiceNumber,
      reason: params.reason.slice(0, 200),
    },
  });

  const acquirer = (rzpRefund.acquirer_data || {}) as Record<string, any>;
  const rrn = acquirer.rrn || acquirer.arn || acquirer.utr || null;
  const rzpStatus = rzpRefund.status === "processed" ? "processed" : rzpRefund.status === "failed" ? "failed" : "pending";
  const processedAt = rzpStatus === "processed" ? new Date() : null;

  const savedRefund = params.existingRefundId
    ? await prisma.refund.update({
        where: { id: params.existingRefundId },
        data: {
          amount,
          razorpayRefundId: rzpRefund.id,
          razorpayPaymentId: order.razorpayPaymentId,
          speedRequested: params.speed,
          speedProcessed: rzpRefund.speed_processed || null,
          status: rzpStatus,
          adminNote: params.adminNote || null,
          rrn: rrn ? String(rrn) : null,
          processedAt,
        },
      })
    : await prisma.refund.create({
        data: {
          orderId: order.id,
          userId: order.userId,
          razorpayRefundId: rzpRefund.id,
          razorpayPaymentId: order.razorpayPaymentId,
          amount,
          currency: order.currency || "INR",
          speedRequested: params.speed,
          speedProcessed: rzpRefund.speed_processed || null,
          status: rzpStatus,
          reason: params.reason,
          adminNote: params.adminNote || null,
          rrn: rrn ? String(rrn) : null,
          requestedBy: params.requestedBy,
          processedAt,
        },
      });

  const updatedOrder = await syncOrderRefundTotals(order.id);

  return {
    refund: savedRefund,
    order: updatedOrder,
  };
}

