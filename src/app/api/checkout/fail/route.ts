import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { canAccessOrder, getCurrentUser } from "@/lib/auth";
import { recordActivity, resolveOrderActor } from "@/lib/activity";
import { PERMISSIONS } from "@/lib/permissions";
import {
  buildRazorpayFailureDetails,
  buildRazorpayPaymentDetails,
  fetchRazorpayOrderPayments,
  fetchRazorpayPayment,
  type RazorpayPaymentEntity,
} from "@/lib/razorpay";
import { getErrorMessage } from "@/lib/utils";

/**
 * ==============================================================================
 * RAZORPAY PAYMENT FAILURE SYNC (POST /api/checkout/fail)
 * ==============================================================================
 * Called by checkout UI when Razorpay emits "payment.failed".
 * Never trusts client status blindly — verifies payment state directly against
 * Razorpay's API before marking the Order as "failed" in PostgreSQL.
 */

export async function POST(req: NextRequest) {
  try {
    const session = await getCurrentUser();

    const body = await req.json();
    const {
      orderId,
      razorpay_order_id,
      razorpay_payment_id,
      error_code,
      error_description,
      error_reason,
      error_source,
      error_step,
    } = body || {};

    if (!orderId) {
      return NextResponse.json({ error: "orderId is required." }, { status: 400 });
    }

    // 1. Load order from PostgreSQL and confirm ownership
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
            : "Authentication required to record payment failure.",
        },
        { status: session ? 403 : 401 }
      );
    }

    if (
      razorpay_order_id &&
      order.razorpayOrderId &&
      order.razorpayOrderId !== razorpay_order_id
    ) {
      return NextResponse.json(
        { error: "Razorpay order ID mismatch." },
        { status: 400 }
      );
    }

    // 2. Never downgrade an already paid order
    if (order.status === "paid") {
      return NextResponse.json({
        success: true,
        orderId: order.id,
        status: "paid",
      });
    }

    // 3. Verify real payment state directly with Razorpay API (Zero-Trust)
    let verifiedPayment: RazorpayPaymentEntity | null = null;

    if (typeof razorpay_payment_id === "string" && razorpay_payment_id.trim()) {
      const fetched = (await fetchRazorpayPayment(
        razorpay_payment_id.trim()
      )) as unknown as RazorpayPaymentEntity;
      if (
        order.razorpayOrderId &&
        fetched?.order_id &&
        fetched.order_id !== order.razorpayOrderId
      ) {
        return NextResponse.json(
          { error: "Payment does not belong to this Razorpay order." },
          { status: 400 }
        );
      }
      verifiedPayment = fetched;
    } else if (order.razorpayOrderId) {
      const orderPayments = (await fetchRazorpayOrderPayments(
        order.razorpayOrderId
      )) as unknown as { items?: RazorpayPaymentEntity[] };
      const items = Array.isArray(orderPayments?.items) ? orderPayments.items : [];
      verifiedPayment =
        items.find((p) => p.status === "captured") ||
        items.find((p) => p.status === "failed") ||
        items[0] ||
        null;
    }

    // 4. Safety check: if Razorpay actually captured this payment, recover to "paid"
    if (verifiedPayment?.status === "captured") {
      const paidDetails = buildRazorpayPaymentDetails(
        verifiedPayment,
        "fail_route_recovered_captured"
      );

      const recovered = await prisma.order.updateMany({
        where: {
          id: order.id,
          status: { in: ["pending", "failed"] },
        },
        data: {
          status: "paid",
          razorpayPaymentId: verifiedPayment.id || order.razorpayPaymentId,
          paymentDetails: paidDetails as unknown as Prisma.InputJsonValue,
        },
      });

      if (recovered.count > 0) {
        const { actor, payerLabel } = resolveOrderActor(order, session);
        await recordActivity({
          req,
          actor,
          action: "order.paid",
          category: "order",
          entityType: "Order",
          entityId: order.id,
          entityLabel: order.invoiceNumber,
          summary: `Order ${order.invoiceNumber} (₹${Number(order.amount).toFixed(2)}) recovered as Paid from Razorpay.`,
          metadata: {
            invoiceNumber: order.invoiceNumber,
            amount: order.amount,
            razorpayPaymentId: verifiedPayment.id || order.razorpayPaymentId,
            paymentMethod: paidDetails.paymentMethod,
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
                message: `Payment of ₹${Number(order.amount).toFixed(2)} for ${order.invoiceNumber} was confirmed.`,
                href: `/my-orders?open=${encodeURIComponent(order.id)}`,
              }
            : false,
        });
      }

      return NextResponse.json({
        success: true,
        orderId: order.id,
        status: "paid",
      });
    }

    // 5. Require Razorpay confirmation of failure (or failed attempt on this order)
    if (verifiedPayment && verifiedPayment.status !== "failed") {
      return NextResponse.json(
        {
          error: `Cannot mark order failed while Razorpay payment status is '${verifiedPayment.status}'.`,
        },
        { status: 409 }
      );
    }

    const failureDetails = buildRazorpayFailureDetails(
      verifiedPayment,
      {
        code: error_code,
        description: error_description,
        reason: error_reason,
        source: error_source,
        step: error_step,
      },
      "checkout_failed_verified"
    );

    const updated = await prisma.order.updateMany({
      where: {
        id: order.id,
        status: { in: ["pending", "failed"] },
      },
      data: {
        status: "failed",
        razorpayPaymentId:
          verifiedPayment?.id || razorpay_payment_id || order.razorpayPaymentId,
        paymentDetails: failureDetails as unknown as Prisma.InputJsonValue,
      },
    });

    if (updated.count === 0) {
      return NextResponse.json({
        success: true,
        orderId: order.id,
        status: "paid",
      });
    }

    const { actor, payerLabel } = resolveOrderActor(order, session);

    await recordActivity({
      req,
      actor,
      action: "order.failed",
      category: "order",
      entityType: "Order",
      entityId: order.id,
      entityLabel: order.invoiceNumber,
      status: "failure",
      summary: `Payment failed for order ${order.invoiceNumber}: ${failureDetails.errorDescription || "Gateway failure"}.`,
      metadata: {
        invoiceNumber: order.invoiceNumber,
        amount: order.amount,
        errorCode: failureDetails.errorCode,
        errorDescription: failureDetails.errorDescription,
        isGuest: !order.userId,
      },
      notification: {
        type: "error",
        title: "Order Payment Failed",
        message: `Payment failed on ${order.invoiceNumber} (${payerLabel}).`,
        href: `/admin/orders?open=${encodeURIComponent(order.id)}`,
        requiredPermission: PERMISSIONS.ORDERS_READ,
      },
      customerNotification: order.userId
        ? {
            targetUserId: order.userId,
            type: "error",
            title: "Payment Failed",
            message: `Payment failed for order ${order.invoiceNumber}. Open to view details.`,
            href: `/my-orders?open=${encodeURIComponent(order.id)}`,
          }
        : false,
    });

    return NextResponse.json({
      success: true,
      orderId: order.id,
      status: "failed",
      errorDescription: failureDetails.errorDescription,
    });
  } catch (error: unknown) {
    console.error("[Razorpay Fail Sync Error]", error);
    return NextResponse.json(
      { error: getErrorMessage(error, "Failed to record payment failure.") },
      { status: 500 }
    );
  }
}

