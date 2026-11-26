import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  buildRazorpayFailureDetails,
  buildRazorpayPaymentDetails,
  verifyRazorpayWebhookSignature,
} from "@/lib/razorpay";
import { syncOrderRefundTotals } from "@/lib/refunds";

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

    let payload: any;
    try {
      payload = JSON.parse(rawBody);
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
    const internalOrderId: string | undefined =
      paymentEntity?.notes?.internalOrderId ||
      orderEntity?.notes?.internalOrderId ||
      refundEntity?.notes?.internalOrderId;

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
        payload,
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
      const rzpRefundId = String(refundEntity.id);
      const refundAmountInr = Number((Number(refundEntity.amount || 0) / 100).toFixed(2));
      const acquirer = (refundEntity.acquirer_data || {}) as Record<string, any>;
      const rrn = acquirer.rrn || acquirer.arn || acquirer.utr || null;
      const nextRefundStatus =
        eventName === "refund.processed" || refundEntity.status === "processed"
          ? "processed"
          : eventName === "refund.failed" || refundEntity.status === "failed"
          ? "failed"
          : "pending";

      const internalRefundId =
        typeof refundEntity.notes?.internalRefundId === "string"
          ? refundEntity.notes.internalRefundId
          : null;

      let existingRefund = await prisma.refund.findUnique({
        where: { razorpayRefundId: rzpRefundId },
      });

      if (!existingRefund && internalRefundId) {
        const byInternalId = await prisma.refund.findUnique({
          where: { id: internalRefundId },
        });
        if (byInternalId && byInternalId.orderId === order.id) {
          existingRefund = byInternalId;
        }
      }

      if (existingRefund) {
        await prisma.refund.update({
          where: { id: existingRefund.id },
          data: {
            razorpayRefundId: existingRefund.razorpayRefundId || rzpRefundId,
            status: nextRefundStatus,
            speedProcessed: refundEntity.speed_processed || existingRefund.speedProcessed,
            rrn: rrn ? String(rrn) : existingRefund.rrn,
            processedAt:
              nextRefundStatus === "processed"
                ? existingRefund.processedAt || new Date()
                : existingRefund.processedAt,
          },
        });
      } else {
        await prisma.refund.create({
          data: {
            orderId: order.id,
            userId: order.userId,
            razorpayRefundId: rzpRefundId,
            razorpayPaymentId: razorpayPaymentId || order.razorpayPaymentId,
            amount: refundAmountInr,
            currency: refundEntity.currency || order.currency || "INR",
            speedRequested: refundEntity.speed_requested || "normal",
            speedProcessed: refundEntity.speed_processed || null,
            status: nextRefundStatus,
            reason: refundEntity.notes?.reason || "Razorpay refund",
            rrn: rrn ? String(rrn) : null,
            requestedBy: "admin",
            processedAt: nextRefundStatus === "processed" ? new Date() : null,
          },
        });
      }

      const syncedOrder = await syncOrderRefundTotals(order.id);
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

      await prisma.order.updateMany({
        where: {
          id: order.id,
          status: { in: ["pending", "failed"] },
        },
        data: {
          status: "paid",
          razorpayPaymentId: razorpayPaymentId || order.razorpayPaymentId,
          paymentDetails: paymentDetails as Record<string, any>,
        },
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

      await prisma.order.updateMany({
        where: {
          id: order.id,
          status: { in: ["pending", "failed"] },
        },
        data: {
          status: "failed",
          razorpayPaymentId: razorpayPaymentId || order.razorpayPaymentId,
          paymentDetails: failureDetails as Record<string, any>,
        },
      });

      return NextResponse.json({
        received: true,
        orderId: order.id,
        status: "failed",
      });
    }

    return NextResponse.json({ received: true, event: eventName });
  } catch (error: any) {
    console.error("[Razorpay Webhook Error]", error);
    return NextResponse.json(
      { error: error.message || "Webhook processing error." },
      { status: 500 }
    );
  }
}

