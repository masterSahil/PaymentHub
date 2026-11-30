import { NextRequest, NextResponse } from "next/server";
import { requirePermission } from "@/lib/api-utils";
import { recordActivity, toAuditActor } from "@/lib/activity";
import { PERMISSIONS } from "@/lib/permissions";
import { executeRazorpayRefundForOrder, resolveRefundHttpError } from "@/lib/refunds";

/**
 * ==============================================================================
 * ADMIN DIRECT REFUND API (POST /api/admin/orders/[id]/refund)
 * ==============================================================================
 * Lets an Admin initiate a Full or Partial refund directly on an order.
 */

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await requirePermission(PERMISSIONS.ORDERS_REFUND);
    if (auth.errorResponse) return auth.errorResponse;
    const session = auth.session;

    const { id } = await params;
    const body = await req.json();

    const amount = Number(body?.amount);
    const speed = body?.speed === "optimum" ? "optimum" : "normal";
    const reason =
      typeof body?.reason === "string" && body.reason.trim().length >= 3
        ? body.reason.trim()
        : "Admin initiated refund";
    const adminNote =
      typeof body?.adminNote === "string" ? body.adminNote.trim() : undefined;

    const result = await executeRazorpayRefundForOrder({
      orderId: id,
      amountInInr: amount,
      speed,
      reason,
      adminNote,
      requestedBy: "admin",
    });

    const invoiceLabel = result.order?.invoiceNumber || id;
    const customerUserId = result.order?.userId || null;
    await recordActivity({
      req,
      actor: toAuditActor(session),
      action: "refund.initiated",
      category: "refund",
      entityType: "Refund",
      entityId: result.refund.id,
      entityLabel: invoiceLabel,
      summary: `${session.name} initiated ₹${Number(result.refund.amount).toFixed(2)} direct refund on ${invoiceLabel}.`,
      metadata: {
        orderId: id,
        invoiceNumber: invoiceLabel,
        amount: result.refund.amount,
        speed,
        reason,
        razorpayRefundId: result.refund.razorpayRefundId,
      },
      notification: {
        type: "success",
        title: "Direct Refund Initiated",
        message: `₹${Number(result.refund.amount).toFixed(2)} refund initiated on ${invoiceLabel} by ${session.name}.`,
        href: `/admin/orders?open=${encodeURIComponent(id)}`,
        requiredPermission: PERMISSIONS.ORDERS_READ,
      },
      customerNotification: customerUserId
        ? {
            targetUserId: customerUserId,
            type: "success",
            title: "Refund Initiated",
            message: `A ₹${Number(result.refund.amount).toFixed(2)} refund was initiated for your order ${invoiceLabel}.`,
            href: `/my-orders?open=${encodeURIComponent(id)}`,
          }
        : false,
    });

    return NextResponse.json({
      success: true,
      refund: result.refund,
      order: result.order,
      message: "Refund initiated via Razorpay.",
    });
  } catch (error: unknown) {
    console.error("[Admin Direct Refund Error]", error);
    const parsed = resolveRefundHttpError(error, "Failed to initiate refund.");
    return NextResponse.json(
      { error: parsed.message, code: parsed.code },
      { status: parsed.statusCode }
    );
  }
}

