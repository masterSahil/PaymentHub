import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { getOrderRefundSummary } from "@/lib/refunds";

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
    const order = await prisma.order.findUnique({
      where: { id },
      include: { refunds: true },
    });

    if (!order) {
      return NextResponse.json({ error: "Order not found." }, { status: 404 });
    }

    const orderUser = order.user as { userId?: string } | null;
    const isOwner =
      order.userId === session.userId || orderUser?.userId === session.userId;

    if (!isOwner) {
      return NextResponse.json(
        { error: "You can only request refunds for your own orders." },
        { status: 403 }
      );
    }

    if (order.status !== "paid" && order.status !== "partially_refunded") {
      return NextResponse.json(
        { error: `Orders with status '${order.status}' cannot be refunded.` },
        { status: 400 }
      );
    }

    const hasOpenRefund = order.refunds.some(
      (r: { status: string }) => r.status === "requested" || r.status === "pending"
    );
    if (hasOpenRefund) {
      return NextResponse.json(
        { error: "A refund request for this order is already in progress." },
        { status: 409 }
      );
    }

    const { remainingRefundable } = await getOrderRefundSummary(order.id, order.amount);
    if (remainingRefundable < 1) {
      return NextResponse.json(
        { error: "No refundable balance remains on this order." },
        { status: 400 }
      );
    }

    const body = await req.json();
    const reason = typeof body?.reason === "string" ? body.reason.trim() : "";
    if (reason.length < 5) {
      return NextResponse.json(
        { error: "Please provide a clear refund reason (at least 5 characters)." },
        { status: 400 }
      );
    }

    const requestedAmount =
      body?.amount !== undefined && body?.amount !== ""
        ? Number(Number(body.amount).toFixed(2))
        : remainingRefundable;

    if (!Number.isFinite(requestedAmount) || requestedAmount < 1) {
      return NextResponse.json(
        { error: "Requested refund amount must be at least ₹1.00." },
        { status: 400 }
      );
    }

    if (requestedAmount > remainingRefundable + 0.01) {
      return NextResponse.json(
        {
          error: `Requested amount ₹${requestedAmount.toFixed(2)} exceeds refundable balance ₹${remainingRefundable.toFixed(2)}.`,
        },
        { status: 400 }
      );
    }

    const speedRequested = body?.speed === "optimum" ? "optimum" : "normal";

    const refund = await prisma.refund.create({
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

    return NextResponse.json({
      success: true,
      refund,
      message: "Refund request submitted for admin review.",
    });
  } catch (error: any) {
    console.error("[Customer Refund Request Error]", error);
    return NextResponse.json(
      { error: error.message || "Failed to submit refund request." },
      { status: 500 }
    );
  }
}

