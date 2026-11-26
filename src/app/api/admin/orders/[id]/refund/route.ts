import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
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
    const session = await getCurrentUser();
    if (!session || session.role !== "admin") {
      return NextResponse.json({ error: "Admin access required." }, { status: 403 });
    }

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

