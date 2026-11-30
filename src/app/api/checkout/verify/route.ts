import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { canAccessOrder, getCurrentUser } from "@/lib/auth";
import { recordActivity, resolveOrderActor } from "@/lib/activity";
import { PERMISSIONS } from "@/lib/permissions";
import {
  buildRazorpayPaymentDetails,
  fetchRazorpayPayment,
  verifyRazorpayPaymentSignature,
  type RazorpayPaymentEntity,
} from "@/lib/razorpay";
import { getErrorMessage } from "@/lib/utils";

/**
 * ==============================================================================
 * RAZORPAY CHECKOUT SIGNATURE VERIFICATION (POST /api/checkout/verify)
 * ==============================================================================
 * Called immediately after customer finishes payment in the Razorpay modal.
 * Verifies HMAC-SHA256 signature and atomically marks the Order as "paid".
 */

export async function POST(req: NextRequest) {
  try {
    const session = await getCurrentUser();

    const body = await req.json();
    const {
      orderId,
      razorpay_order_id,
      razorpay_payment_id,
      razorpay_signature,
    } = body || {};

    if (!orderId || !razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
      return NextResponse.json(
        { error: "Missing required Razorpay verification fields." },
        { status: 400 }
      );
    }

    // 1. Load order from PostgreSQL and confirm ownership + matching Razorpay Order ID
    const order = await prisma.order.findUnique({
      where: { id: orderId },
    });

    if (!order) {
      return NextResponse.json({ error: "Order not found." }, { status: 404 });
    }

    const allowed = await canAccessOrder(order, session);
    if (!allowed) {
      return NextResponse.json(
        {
          error: session
            ? "Unauthorized order access."
            : "Authentication required to verify payment.",
        },
        { status: session ? 403 : 401 }
      );
    }

    if (order.razorpayOrderId && order.razorpayOrderId !== razorpay_order_id) {
      return NextResponse.json(
        { error: "Razorpay order ID mismatch." },
        { status: 400 }
      );
    }

    // 2. Cryptographically verify Razorpay signature
    const isValid = verifyRazorpayPaymentSignature({
      razorpayOrderId: razorpay_order_id,
      razorpayPaymentId: razorpay_payment_id,
      razorpaySignature: razorpay_signature,
    });

    if (!isValid) {
      return NextResponse.json(
        { error: "Invalid Razorpay payment signature." },
        { status: 400 }
      );
    }

    // 3. Idempotency check (already fulfilled by webhook or earlier call)
    if (order.status === "paid") {
      return NextResponse.json({
        success: true,
        alreadyPaid: true,
        orderId: order.id,
        status: order.status,
      });
    }

    // 4. Fetch rich payment metadata from Razorpay for official GST receipt
    const rzpPayment = (await fetchRazorpayPayment(
      razorpay_payment_id
    )) as unknown as RazorpayPaymentEntity;
    const paymentDetails = buildRazorpayPaymentDetails(
      rzpPayment,
      "checkout_callback"
    );

    // 5. Atomic conditional update (allows pending or retried failed -> paid)
    const updated = await prisma.order.updateMany({
      where: {
        id: order.id,
        status: { in: ["pending", "failed"] },
      },
      data: {
        status: "paid",
        razorpayPaymentId: razorpay_payment_id,
        razorpaySignature: razorpay_signature,
        paymentDetails: paymentDetails as unknown as Prisma.InputJsonValue,
      },
    });

    if (updated.count === 0) {
      return NextResponse.json({
        success: true,
        alreadyPaid: true,
        orderId: order.id,
        status: "paid",
      });
    }

    const { actor, payerLabel } = resolveOrderActor(order, session);

    await recordActivity({
      req,
      actor,
      action: "order.paid",
      category: "order",
      entityType: "Order",
      entityId: order.id,
      entityLabel: order.invoiceNumber,
      summary: `Order ${order.invoiceNumber} (₹${Number(order.amount).toFixed(2)}) payment verified and marked Paid.`,
      metadata: {
        invoiceNumber: order.invoiceNumber,
        amount: order.amount,
        razorpayPaymentId: razorpay_payment_id,
        paymentMethod: paymentDetails.paymentMethod,
        isGuest: !order.userId,
      },
      notification: {
        type: "success",
        title: !order.userId ? "Guest Order Paid" : "Order Paid",
        message: `${payerLabel} completed payment for ${order.invoiceNumber} (₹${Number(order.amount).toFixed(2)}).`,
        href: `/admin/orders?open=${encodeURIComponent(order.id)}`,
        requiredPermission: PERMISSIONS.ORDERS_READ,
      },
      customerNotification: order.userId
        ? {
            targetUserId: order.userId,
            type: "success",
            title: "Payment Confirmed",
            message: `Payment of ₹${Number(order.amount).toFixed(2)} for ${order.invoiceNumber} succeeded. Your receipt is ready.`,
            href: `/my-orders?open=${encodeURIComponent(order.id)}`,
          }
        : false,
    });

    return NextResponse.json({
      success: true,
      orderId: order.id,
      status: "paid",
    });
  } catch (error: unknown) {
    console.error("[Razorpay Verify Error]", error);
    return NextResponse.json(
      { error: getErrorMessage(error, "Failed to verify Razorpay payment.") },
      { status: 500 }
    );
  }
}

