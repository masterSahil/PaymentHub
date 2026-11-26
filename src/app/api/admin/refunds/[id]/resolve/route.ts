import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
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
    const session = await getCurrentUser();
    if (!session || session.role !== "admin") {
      return NextResponse.json({ error: "Admin access required." }, { status: 403 });
    }

    const { id } = await params;
    const refund = await prisma.refund.findUnique({
      where: { id },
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

