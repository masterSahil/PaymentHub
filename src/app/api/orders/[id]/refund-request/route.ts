import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { recordActivity, toAuditActor } from "@/lib/activity";
import { PERMISSIONS } from "@/lib/permissions";
import { fromPaise, toPaise } from "@/lib/refunds";
import { getErrorMessage } from "@/lib/utils";

/**
 * ==============================================================================
 * CUSTOMER REFUND APPEAL API (POST /api/orders/[id]/refund-request)
 * ==============================================================================
 * Lets a verified buyer request a Full or Partial refund with a reason.
 * Creates a "requested" Refund record for Admin review (never calls Razorpay directly).
 */

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getCurrentUser();
    if (!session) {
      return NextResponse.json(
        { error: "Authentication required to request a refund." },
        { status: 401 }
      );
    }

    const { id } = await params;
    const body = await req.json();
    const reason = typeof body?.reason === "string" ? body.reason.trim() : "";
    if (reason.length < 5) {
      return NextResponse.json(
        { error: "Please provide a clear refund reason (at least 5 characters)." },
        { status: 400 }
      );
    }

    const rawAmountProvided =
      body?.amount !== undefined && body?.amount !== "" && body?.amount !== null;
    const requestedAmountInput = rawAmountProvided
      ? Number(Number(body.amount).toFixed(2))
      : null;

    if (
      requestedAmountInput !== null &&
      (!Number.isFinite(requestedAmountInput) || Math.round(requestedAmountInput * 100) < 100)
    ) {
      return NextResponse.json(
        { error: "Requested refund amount must be at least ₹1.00." },
        { status: 400 }
      );
    }

    const speedRequested = body?.speed === "optimum" ? "optimum" : "normal";

    const txResult = await prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT id FROM "orders" WHERE id = ${id} FOR UPDATE`;

      const order = await tx.order.findUnique({
        where: { id },
        include: { refunds: true },
      });

      if (!order) {
        return { error: "Order not found.", status: 404 as const };
      }

      const orderUser = order.user as { userId?: string } | null;
      const isOwner =
        order.userId === session.userId || orderUser?.userId === session.userId;

      if (!isOwner) {
        return {
          error: "You can only request refunds for your own orders.",
          status: 403 as const,
        };
      }

      if (order.status !== "paid" && order.status !== "partially_refunded") {
        return {
          error: `Orders with status '${order.status}' cannot be refunded.`,
          status: 400 as const,
        };
      }

      const hasOpenRefund = order.refunds.some(
        (r: { status: string }) => r.status === "requested" || r.status === "pending"
      );
      if (hasOpenRefund) {
        return {
          error: "A refund request for this order is already in progress.",
          status: 409 as const,
        };
      }

      const reservedPaise = order.refunds
        .filter((r: { status: string }) => r.status === "pending" || r.status === "processed")
        .reduce(
          (sum: number, r: { amount: number }) => sum + toPaise(Number(r.amount || 0)),
          0
        );
      const remainingPaise = Math.max(
        0,
        toPaise(Number(order.amount || 0)) - reservedPaise
      );
      const remainingRefundable = fromPaise(remainingPaise);

      if (remainingPaise < 100) {
        return {
          error: "No refundable balance remains on this order.",
          status: 400 as const,
        };
      }

      const requestedAmount =
        requestedAmountInput !== null ? requestedAmountInput : remainingRefundable;
      const requestedPaise = toPaise(requestedAmount);

      if (requestedPaise > remainingPaise) {
        return {
          error: `Requested amount ₹${requestedAmount.toFixed(2)} exceeds refundable balance ₹${remainingRefundable.toFixed(2)}.`,
          status: 400 as const,
        };
      }

      const refund = await tx.refund.create({
        data: {
          orderId: order.id,
          userId: session.userId,
          razorpayPaymentId: order.razorpayPaymentId,
          amount: requestedAmount,
          currency: order.currency || "INR",
          speedRequested,
          status: "requested",
          reason,
          requestedBy: "customer",
        },
      });

      return { refund, invoiceNumber: order.invoiceNumber };
    });

    if ("error" in txResult) {
      return NextResponse.json(
        { error: txResult.error },
        { status: txResult.status }
      );
    }

    await recordActivity({
      req,
      actor: toAuditActor(session),
      action: "refund.requested",
      category: "refund",
      entityType: "Refund",
      entityId: txResult.refund.id,
      entityLabel: txResult.invoiceNumber,
      status: "warning",
      summary: `${session.name} requested a ₹${txResult.refund.amount.toFixed(2)} refund for order ${txResult.invoiceNumber}.`,
      metadata: {
        orderId: txResult.refund.orderId,
        invoiceNumber: txResult.invoiceNumber,
        amount: txResult.refund.amount,
        speedRequested: txResult.refund.speedRequested,
        reason: txResult.refund.reason,
      },
      notification: {
        type: "warning",
        title: "New Refund Request",
        message: `${session.name} requested ₹${txResult.refund.amount.toFixed(2)} refund on ${txResult.invoiceNumber}.`,
        href: `/admin/refunds?open=${encodeURIComponent(txResult.refund.id)}`,
        requiredPermission: PERMISSIONS.REFUNDS_READ,
      },
      customerNotification: {
        targetUserId: session.userId,
        type: "info",
        title: "Refund Request Submitted",
        message: `Your ₹${txResult.refund.amount.toFixed(2)} refund request for ${txResult.invoiceNumber} is under review.`,
        href: `/my-orders?open=${encodeURIComponent(txResult.refund.orderId)}`,
      },
    });

    return NextResponse.json({
      success: true,
      refund: txResult.refund,
      message: "Refund request submitted for admin review.",
    });
  } catch (error: unknown) {
    console.error("[Customer Refund Request Error]", error);
    return NextResponse.json(
      { error: getErrorMessage(error, "Failed to submit refund request.") },
      { status: 500 }
    );
  }
}

