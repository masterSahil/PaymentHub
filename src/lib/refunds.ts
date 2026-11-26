import crypto from "crypto";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { createRazorpayRefund, extractRazorpayError } from "@/lib/razorpay";

const MAX_RAZORPAY_RECEIPT_LENGTH = 40;

export class RefundExecutionError extends Error {
  statusCode: number;
  code?: string;

  constructor(message: string, statusCode = 400, code?: string) {
    super(message);
    this.name = "RefundExecutionError";
    this.statusCode = statusCode;
    this.code = code;
  }
}

export function resolveRefundHttpError(
  error: unknown,
  fallbackMessage: string
): { message: string; statusCode: number; code?: string } {
  if (error instanceof RefundExecutionError) {
    return {
      message: error.message,
      statusCode: error.statusCode,
      code: error.code,
    };
  }
  return extractRazorpayError(error, fallbackMessage);
}

function toPaise(amountInInr: number): number {
  return Math.round(Number(amountInInr || 0) * 100);
}

function fromPaise(paise: number): number {
  return Number((paise / 100).toFixed(2));
}

/**
 * Builds a deterministic-prefix, collision-free refund receipt <= 40 chars
 * so multiple partial refunds or retries on the same order never hit
 * Razorpay's "Duplicate receipt found for this refund request." error.
 */
export function buildUniqueRefundReceipt(invoiceNumber: string, refundId: string): string {
  const cleanInvoice = invoiceNumber.replace(/[^a-zA-Z0-9-]/g, "").slice(-14) || "ORD";
  const cleanRefundId = refundId.replace(/[^a-zA-Z0-9]/g, "").slice(-8) || "REF";
  const nonce = crypto.randomBytes(2).toString("hex");
  return `RF-${cleanInvoice}-${cleanRefundId}-${nonce}`.slice(0, MAX_RAZORPAY_RECEIPT_LENGTH);
}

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

  let processedPaise = 0;
  let reservedPaise = 0;

  for (const r of refunds) {
    const rowPaise = toPaise(Number(r.amount || 0));
    reservedPaise += rowPaise;
    if (r.status === "processed") {
      processedPaise += rowPaise;
    }
  }

  const orderPaise = toPaise(orderAmount);
  const remainingPaise = Math.max(0, orderPaise - reservedPaise);

  return {
    processedAmount: fromPaise(processedPaise),
    reservedAmount: fromPaise(reservedPaise),
    remainingRefundable: fromPaise(remainingPaise),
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

  const refundedPaise = processedRefunds.reduce(
    (sum: number, r: { amount: number }) => sum + toPaise(Number(r.amount || 0)),
    0
  );
  const refundedAmount = fromPaise(refundedPaise);
  const orderPaise = toPaise(Number(order.amount || 0));

  let nextStatus = order.status;
  if (orderPaise > 0 && refundedPaise >= orderPaise) {
    nextStatus = "refunded";
  } else if (refundedPaise > 0) {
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
 * Validates remaining refundable balance under an order row lock, reserves a Refund
 * record with a unique receipt, calls Razorpay Payments Refund API, finalizes
 * (or rolls back the reservation on gateway failure), and syncs Order totals.
 */
export async function executeRazorpayRefundForOrder(params: ExecuteRefundParams) {
  const numericAmount = Number(params.amountInInr);
  if (!Number.isFinite(numericAmount)) {
    throw new RefundExecutionError("Refund amount must be a valid number.", 400);
  }

  const amountPaise = toPaise(numericAmount);
  if (amountPaise < 100) {
    throw new RefundExecutionError("Refund amount must be at least ₹1.00.", 400);
  }
  const amount = fromPaise(amountPaise);

  // Phase 1: Acquire a row-level lock on the order and reserve the refund amount atomically
  const reservation = await prisma.$transaction(async (tx: Prisma.TransactionClient) => {
    await tx.$executeRaw`SELECT id FROM "orders" WHERE id = ${params.orderId} FOR UPDATE`;

    const order = await tx.order.findUnique({
      where: { id: params.orderId },
    });

    if (!order) {
      throw new RefundExecutionError("Order not found.", 404);
    }

    if (order.status !== "paid" && order.status !== "partially_refunded") {
      throw new RefundExecutionError(
        `Order status '${order.status}' is not eligible for refund.`,
        409
      );
    }

    if (!order.razorpayPaymentId) {
      throw new RefundExecutionError(
        "Order does not have a Razorpay Payment ID to refund.",
        400
      );
    }

    const activeRefunds = await tx.refund.findMany({
      where: {
        orderId: order.id,
        status: { in: ["pending", "processed"] },
      },
      select: { amount: true },
    });

    const reservedPaise = activeRefunds.reduce(
      (sum: number, r: { amount: number }) => sum + toPaise(Number(r.amount || 0)),
      0
    );
    const remainingPaise = Math.max(0, toPaise(Number(order.amount || 0)) - reservedPaise);

    if (amountPaise > remainingPaise) {
      throw new RefundExecutionError(
        `Refund amount ₹${amount.toFixed(2)} exceeds remaining refundable balance ₹${fromPaise(remainingPaise).toFixed(2)}.`,
        400
      );
    }

    if (params.existingRefundId) {
      const existing = await tx.refund.findUnique({
        where: { id: params.existingRefundId },
      });

      if (!existing || existing.orderId !== order.id) {
        throw new RefundExecutionError("Refund request not found.", 404);
      }

      if (existing.status !== "requested") {
        throw new RefundExecutionError(
          `Refund request has already been '${existing.status}'.`,
          409
        );
      }

      const claimed = await tx.refund.updateMany({
        where: {
          id: existing.id,
          status: "requested",
        },
        data: {
          amount,
          razorpayPaymentId: order.razorpayPaymentId,
          speedRequested: params.speed,
          status: "pending",
          adminNote: params.adminNote || null,
        },
      });

      if (claimed.count === 0) {
        throw new RefundExecutionError(
          "Refund request is already being processed.",
          409
        );
      }

      return {
        order,
        refundId: existing.id,
        previousAppealState: {
          amount: existing.amount,
          speedRequested: existing.speedRequested,
          adminNote: existing.adminNote,
        },
      };
    }

    const created = await tx.refund.create({
      data: {
        orderId: order.id,
        userId: order.userId,
        razorpayPaymentId: order.razorpayPaymentId,
        amount,
        currency: order.currency || "INR",
        speedRequested: params.speed,
        status: "pending",
        reason: params.reason,
        adminNote: params.adminNote || null,
        requestedBy: params.requestedBy,
      },
    });

    return {
      order,
      refundId: created.id,
      previousAppealState: null,
    };
  });

  // Phase 2: Call Razorpay Refund API outside the DB lock with a guaranteed-unique receipt
  let rzpRefund: Awaited<ReturnType<typeof createRazorpayRefund>>;
  try {
    const uniqueReceipt = buildUniqueRefundReceipt(
      reservation.order.invoiceNumber,
      reservation.refundId
    );

    rzpRefund = await createRazorpayRefund({
      paymentId: reservation.order.razorpayPaymentId as string,
      amountInInr: amount,
      speed: params.speed,
      receipt: uniqueReceipt,
      notes: {
        internalOrderId: reservation.order.id,
        internalRefundId: reservation.refundId,
        invoiceNumber: reservation.order.invoiceNumber,
        reason: params.reason.slice(0, 200),
      },
    });
  } catch (gatewayErr: unknown) {
    // Roll back reservation so remaining balance is never trapped on gateway failure
    if (reservation.previousAppealState) {
      await prisma.refund.update({
        where: { id: reservation.refundId },
        data: {
          status: "requested",
          amount: reservation.previousAppealState.amount,
          speedRequested: reservation.previousAppealState.speedRequested,
          adminNote: reservation.previousAppealState.adminNote,
        },
      });
    } else {
      await prisma.refund.deleteMany({
        where: {
          id: reservation.refundId,
          razorpayRefundId: null,
        },
      });
    }

    const parsed = extractRazorpayError(gatewayErr, "Failed to initiate refund with Razorpay.");
    throw new RefundExecutionError(parsed.message, parsed.statusCode, parsed.code);
  }

  // Phase 3: Persist authoritative Razorpay refund details and sync order totals
  const acquirer = (rzpRefund.acquirer_data || {}) as Record<string, unknown>;
  const rrn = acquirer.rrn || acquirer.arn || acquirer.utr || null;
  const rzpStatus =
    rzpRefund.status === "processed"
      ? "processed"
      : rzpRefund.status === "failed"
      ? "failed"
      : "pending";
  const processedAt = rzpStatus === "processed" ? new Date() : null;

  const savedRefund = await prisma.refund.update({
    where: { id: reservation.refundId },
    data: {
      razorpayRefundId: rzpRefund.id,
      razorpayPaymentId: reservation.order.razorpayPaymentId,
      speedProcessed: rzpRefund.speed_processed || null,
      status: rzpStatus,
      rrn: rrn ? String(rrn) : null,
      processedAt,
    },
  });

  const updatedOrder = await syncOrderRefundTotals(reservation.order.id);

  return {
    refund: savedRefund,
    order: updatedOrder,
  };
}

