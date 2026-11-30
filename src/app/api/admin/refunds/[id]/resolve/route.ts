import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/api-utils";
import { recordActivity, toAuditActor } from "@/lib/activity";
import { PERMISSIONS } from "@/lib/permissions";
import { executeRazorpayRefundForOrder, resolveRefundHttpError } from "@/lib/refunds";

/**
 * ==============================================================================
 * ADMIN REFUND APPEAL RESOLVER (POST /api/admin/refunds/[id]/resolve)
 * ==============================================================================
 * Lets an Admin approve (Full or custom Partial amount + Normal/Instant speed)
 * or reject a customer's "requested" refund appeal.
 */

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await requirePermission(PERMISSIONS.REFUNDS_RESOLVE);
    if (auth.errorResponse) return auth.errorResponse;
    const session = auth.session;

    const { id } = await params;
    const refund = await prisma.refund.findUnique({
      where: { id },
      include: {
        order: {
          select: { invoiceNumber: true, userId: true },
        },
      },
    });

    if (!refund) {
      return NextResponse.json({ error: "Refund request not found." }, { status: 404 });
    }

    if (refund.status !== "requested") {
      return NextResponse.json(
        { error: `Refund request has already been '${refund.status}'.` },
        { status: 409 }
      );
    }

    const body = await req.json();
    const action = body?.action;
    const adminNote = typeof body?.adminNote === "string" ? body.adminNote.trim() : "";

    if (action === "reject") {
      if (adminNote.length < 3) {
        return NextResponse.json(
          { error: "Please provide a reason for rejecting this refund request." },
          { status: 400 }
        );
      }

      const updated = await prisma.refund.update({
        where: { id: refund.id },
        data: {
          status: "rejected",
          adminNote,
        },
      });

      const invoiceLabel = refund.order?.invoiceNumber || refund.orderId;
      const customerUserId = refund.userId || refund.order?.userId || null;
      await recordActivity({
        req,
        actor: toAuditActor(session),
        action: "refund.rejected",
        category: "refund",
        entityType: "Refund",
        entityId: updated.id,
        entityLabel: invoiceLabel,
        status: "warning",
        summary: `${session.name} rejected refund request on ${invoiceLabel} (₹${Number(refund.amount).toFixed(2)}).`,
        metadata: {
          orderId: refund.orderId,
          invoiceNumber: invoiceLabel,
          amount: refund.amount,
          adminNote,
        },
        notification: {
          type: "warning",
          title: "Refund Request Rejected",
          message: `Refund on ${invoiceLabel} was rejected by ${session.name}.`,
          href: `/admin/refunds?open=${encodeURIComponent(updated.id)}`,
          requiredPermission: PERMISSIONS.REFUNDS_READ,
        },
        customerNotification: customerUserId
          ? {
              targetUserId: customerUserId,
              type: "warning",
              title: "Refund Request Declined",
              message: `Your refund request on ${invoiceLabel} was declined. Open order details to view the note.`,
              href: `/my-orders?open=${encodeURIComponent(refund.orderId)}`,
            }
          : false,
      });

      return NextResponse.json({
        success: true,
        refund: updated,
        message: "Refund request rejected.",
      });
    }

    if (action === "approve") {
      const amount =
        body?.amount !== undefined && body?.amount !== ""
          ? Number(body.amount)
          : refund.amount;
      const speed =
        body?.speed === "optimum" || body?.speed === "normal"
          ? body.speed
          : refund.speedRequested === "optimum"
          ? "optimum"
          : "normal";

      const result = await executeRazorpayRefundForOrder({
        orderId: refund.orderId,
        amountInInr: amount,
        speed,
        reason: refund.reason,
        adminNote: adminNote || undefined,
        existingRefundId: refund.id,
        requestedBy: "customer",
      });

      const invoiceLabel = refund.order?.invoiceNumber || refund.orderId;
      const customerUserId = refund.userId || refund.order?.userId || null;
      await recordActivity({
        req,
        actor: toAuditActor(session),
        action: "refund.approved",
        category: "refund",
        entityType: "Refund",
        entityId: result.refund.id,
        entityLabel: invoiceLabel,
        summary: `${session.name} approved ₹${Number(result.refund.amount).toFixed(2)} refund on ${invoiceLabel}.`,
        metadata: {
          orderId: refund.orderId,
          invoiceNumber: invoiceLabel,
          amount: result.refund.amount,
          speed,
          razorpayRefundId: result.refund.razorpayRefundId,
        },
        notification: {
          type: "success",
          title: "Refund Approved",
          message: `₹${Number(result.refund.amount).toFixed(2)} refund approved for ${invoiceLabel} by ${session.name}.`,
          href: `/admin/refunds?open=${encodeURIComponent(result.refund.id)}`,
          requiredPermission: PERMISSIONS.REFUNDS_READ,
        },
        customerNotification: customerUserId
          ? {
              targetUserId: customerUserId,
              type: "success",
              title: "Refund Approved",
              message: `Your ₹${Number(result.refund.amount).toFixed(2)} refund for ${invoiceLabel} has been approved.`,
              href: `/my-orders?open=${encodeURIComponent(refund.orderId)}`,
            }
          : false,
      });

      return NextResponse.json({
        success: true,
        refund: result.refund,
        order: result.order,
        message: "Refund approved and processed via Razorpay.",
      });
    }

    return NextResponse.json(
      { error: "Invalid action. Expected 'approve' or 'reject'." },
      { status: 400 }
    );
  } catch (error: unknown) {
    console.error("[Admin Refund Resolve Error]", error);
    const parsed = resolveRefundHttpError(error, "Failed to resolve refund request.");
    return NextResponse.json(
      { error: parsed.message, code: parsed.code },
      { status: parsed.statusCode }
    );
  }
}

