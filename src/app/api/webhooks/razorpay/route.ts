import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { recordActivity } from "@/lib/activity";
import { PERMISSIONS } from "@/lib/permissions";
import {
  buildRazorpayFailureDetails,
  buildRazorpayPaymentDetails,
  verifyRazorpayWebhookSignature,
  type RazorpayPaymentEntity,
  type RazorpayRefundEntity,
} from "@/lib/razorpay";
import { syncOrderRefundTotals, upsertRazorpayRefundRecord } from "@/lib/refunds";
import { getErrorMessage } from "@/lib/utils";

interface RazorpayWebhookPayload {
  event?: string;
  payload?: {
    payment?: { entity?: RazorpayPaymentEntity };
    order?: { entity?: { id?: string; notes?: Record<string, unknown> } };
    refund?: { entity?: RazorpayRefundEntity };
  };
}

/**
 * ==============================================================================
 * RAZORPAY ASYNCHRONOUS WEBHOOK HANDLER (POST /api/webhooks/razorpay)
 * ==============================================================================
 * Receives server-to-server events from Razorpay (payment.captured, order.paid,
 * payment.failed). Always verifies X-Razorpay-Signature against raw body.
 */

export async function POST(req: NextRequest) {
  try {
    // 1. Read exact unparsed raw body BEFORE JSON.parse
    const rawBody = await req.text();
    const signature = req.headers.get("x-razorpay-signature") || "";

    // 2. Verify cryptographic webhook signature
    const isValid = verifyRazorpayWebhookSignature(rawBody, signature);
    if (!isValid) {
      console.warn("[Razorpay Webhook] Invalid or missing X-Razorpay-Signature.");
      return NextResponse.json(
        { error: "Invalid webhook signature." },
        { status: 401 }
      );
    }

    let payload: RazorpayWebhookPayload;
    try {
      payload = JSON.parse(rawBody) as RazorpayWebhookPayload;
    } catch {
      return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
    }

    // 3. Extract event details from Razorpay payload structure
    const eventName: string = payload?.event || "unknown";
    const paymentEntity = payload?.payload?.payment?.entity;
    const orderEntity = payload?.payload?.order?.entity;
    const refundEntity = payload?.payload?.refund?.entity;

    const razorpayOrderId: string | undefined =
      paymentEntity?.order_id || orderEntity?.id;
    const razorpayPaymentId: string | undefined =
      paymentEntity?.id || refundEntity?.payment_id;
    const rawInternalOrderId =
      paymentEntity?.notes?.internalOrderId ||
      orderEntity?.notes?.internalOrderId ||
      refundEntity?.notes?.internalOrderId;
    const internalOrderId =
      typeof rawInternalOrderId === "string" ? rawInternalOrderId : undefined;

    // 4. Find matching Order in PostgreSQL
    const order = await prisma.order.findFirst({
      where: razorpayOrderId
        ? { razorpayOrderId }
        : razorpayPaymentId
        ? { razorpayPaymentId }
        : internalOrderId
        ? { id: internalOrderId }
        : { id: "__none__" },
    });

    // 5. Write audit log entry into PostgreSQL
    await prisma.paymentWebhookLog.create({
      data: {
        event: eventName,
        orderId: order?.id || internalOrderId || null,
        chargeId: refundEntity?.id || razorpayPaymentId || null,
        payload: payload as unknown as Prisma.InputJsonValue,
        headers: {
          "x-razorpay-signature": signature,
          "x-razorpay-event-id": req.headers.get("x-razorpay-event-id") || null,
        },
        status: order ? "processed" : "order_not_found",
      },
    });

    if (!order) {
      return NextResponse.json({ received: true, note: "Order not found." });
    }

    // 6. Handle refund lifecycle events BEFORE paid idempotency guard
    if (
      (eventName === "refund.created" ||
        eventName === "refund.processed" ||
        eventName === "refund.failed") &&
      refundEntity?.id
    ) {
      const nextRefundStatus =
        eventName === "refund.processed" || refundEntity.status === "processed"
          ? "processed"
          : eventName === "refund.failed" || refundEntity.status === "failed"
          ? "failed"
          : "pending";

      await upsertRazorpayRefundRecord({
        orderId: order.id,
        userId: order.userId,
        paymentId: razorpayPaymentId || order.razorpayPaymentId,
        rzpRefund: refundEntity,
        statusOverride: nextRefundStatus,
        defaultReason: "Razorpay refund",
        defaultCurrency: order.currency || "INR",
      });

      const syncedOrder = await syncOrderRefundTotals(order.id);
      await recordActivity({
        req,
        actor: { name: "Razorpay Webhook", role: "system" },
        action: `webhook.${eventName}`,
        category: "refund",
        entityType: "Order",
        entityId: order.id,
        entityLabel: order.invoiceNumber,
        status: nextRefundStatus === "failed" ? "failure" : "success",
        summary: `Webhook "${eventName}" updated refund status (${nextRefundStatus}) for ${order.invoiceNumber}.`,
        metadata: {
          event: eventName,
          razorpayRefundId: refundEntity.id,
          refundStatus: nextRefundStatus,
        },
        notification: {
          type: nextRefundStatus === "failed" ? "error" : "info",
          title: "Razorpay Refund Webhook",
          message: `Event ${eventName} (${nextRefundStatus}) on ${order.invoiceNumber}.`,
          href: `/admin/refunds?razorpayRefundId=${encodeURIComponent(refundEntity.id)}`,
          requiredPermission: PERMISSIONS.REFUNDS_READ,
        },
        customerNotification: order.userId
          ? {
              targetUserId: order.userId,
              type:
                nextRefundStatus === "failed"
                  ? "error"
                  : nextRefundStatus === "processed"
                  ? "success"
                  : "info",
              title:
                nextRefundStatus === "failed"
                  ? "Refund Failed"
                  : nextRefundStatus === "processed"
                  ? "Refund Processed"
                  : "Refund Update",
              message: `Refund status for ${order.invoiceNumber} is now ${nextRefundStatus}.`,
              href: `/my-orders?open=${encodeURIComponent(order.id)}`,
            }
          : false,
      });
      return NextResponse.json({
        received: true,
        event: eventName,
        orderId: order.id,
        orderStatus: syncedOrder?.status || order.status,
      });
    }

    // 7. Idempotency guard for payment capture events
    if (
      order.status === "paid" ||
      order.status === "partially_refunded" ||
      order.status === "refunded"
    ) {
      return NextResponse.json({
        received: true,
        idempotent: true,
        orderId: order.id,
      });
    }

    // 7. Handle success events (payment.captured or order.paid)
    if (eventName === "payment.captured" || eventName === "order.paid") {
      const paymentDetails = buildRazorpayPaymentDetails(
        paymentEntity,
        `webhook:${eventName}`
      );

      const updated = await prisma.order.updateMany({
        where: {
          id: order.id,
          status: { in: ["pending", "failed"] },
        },
        data: {
          status: "paid",
          razorpayPaymentId: razorpayPaymentId || order.razorpayPaymentId,
          paymentDetails: paymentDetails as unknown as Prisma.InputJsonValue,
        },
      });

      if (updated.count === 0) {
        return NextResponse.json({
          received: true,
          idempotent: true,
          orderId: order.id,
        });
      }

      await recordActivity({
        req,
        actor: { name: "Razorpay Webhook", role: "system" },
        action: `webhook.${eventName}`,
        category: "order",
        entityType: "Order",
        entityId: order.id,
        entityLabel: order.invoiceNumber,
        summary: `Webhook "${eventName}" confirmed payment for order ${order.invoiceNumber}.`,
        metadata: { event: eventName, razorpayPaymentId },
        notification: {
          type: "success",
          title: "Payment Confirmed via Webhook",
          message: `${order.invoiceNumber} marked Paid via ${eventName}.`,
          href: `/admin/orders?open=${encodeURIComponent(order.id)}`,
          requiredPermission: PERMISSIONS.ORDERS_READ,
        },
        customerNotification: order.userId
          ? {
              targetUserId: order.userId,
              type: "success",
              title: "Payment Confirmed",
              message: `Your payment for order ${order.invoiceNumber} has been confirmed.`,
              href: `/my-orders?open=${encodeURIComponent(order.id)}`,
            }
          : false,
      });

      return NextResponse.json({
        received: true,
        orderId: order.id,
        status: "paid",
      });
    }

    // 8. Handle failed payment event (only if still pending or failed; never overwrite paid)
    if (eventName === "payment.failed") {
      const failureDetails = buildRazorpayFailureDetails(
        paymentEntity,
        {},
        `webhook:${eventName}`
      );

      const updated = await prisma.order.updateMany({
        where: {
          id: order.id,
          status: { in: ["pending", "failed"] },
        },
        data: {
          status: "failed",
          razorpayPaymentId: razorpayPaymentId || order.razorpayPaymentId,
          paymentDetails: failureDetails as unknown as Prisma.InputJsonValue,
        },
      });

      if (updated.count === 0) {
        return NextResponse.json({
          received: true,
          idempotent: true,
          orderId: order.id,
        });
      }

      await recordActivity({
        req,
        actor: { name: "Razorpay Webhook", role: "system" },
        action: `webhook.${eventName}`,
        category: "order",
        entityType: "Order",
        entityId: order.id,
        entityLabel: order.invoiceNumber,
        status: "failure",
        summary: `Webhook "${eventName}" recorded payment failure for ${order.invoiceNumber}.`,
        metadata: { event: eventName, razorpayPaymentId },
        notification: {
          type: "error",
          title: "Payment Failed Webhook",
          message: `${order.invoiceNumber} payment failed (${eventName}).`,
          href: `/admin/orders?open=${encodeURIComponent(order.id)}`,
          requiredPermission: PERMISSIONS.ORDERS_READ,
        },
        customerNotification: order.userId
          ? {
              targetUserId: order.userId,
              type: "error",
              title: "Payment Failed",
              message: `Payment failed for order ${order.invoiceNumber}. Open to review details.`,
              href: `/my-orders?open=${encodeURIComponent(order.id)}`,
            }
          : false,
      });

      return NextResponse.json({
        received: true,
        orderId: order.id,
        status: "failed",
      });
    }

    return NextResponse.json({ received: true, event: eventName });
  } catch (error: unknown) {
    console.error("[Razorpay Webhook Error]", error);
    return NextResponse.json(
      { error: getErrorMessage(error, "Webhook processing error.") },
      { status: 500 }
    );
  }
}

