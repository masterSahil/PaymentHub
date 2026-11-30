import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/api-utils";
import { PERMISSIONS } from "@/lib/permissions";
import { getErrorMessage } from "@/lib/utils";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await requirePermission(PERMISSIONS.ORDERS_READ);
    if (auth.errorResponse) return auth.errorResponse;

    const { id } = await context.params;
    const orderId = id.trim();
    if (!orderId) {
      return NextResponse.json(
        { error: "Order ID is required." },
        { status: 400 }
      );
    }

    const order = await prisma.order.findUnique({
      where: { id: orderId },
      include: {
        refunds: {
          orderBy: { createdAt: "desc" },
        },
      },
    });

    if (!order) {
      return NextResponse.json({ error: "Order not found." }, { status: 404 });
    }

    return NextResponse.json({
      success: true,
      order: {
        ...order,
        _id: order.id,
      },
    });
  } catch (error: unknown) {
    console.error("[Admin Order GET Error]", error);
    return NextResponse.json(
      { error: getErrorMessage(error, "Failed to load order.") },
      { status: 500 }
    );
  }
}

