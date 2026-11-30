import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/api-utils";
import { PERMISSIONS } from "@/lib/permissions";
import { getErrorMessage } from "@/lib/utils";

/** Fetch full profile, order summary, and recent orders for one customer. */
export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await requirePermission(PERMISSIONS.USERS_READ);
    if (auth.errorResponse) return auth.errorResponse;

    const { id } = await context.params;
    const trimmedId = id.trim();
    if (!trimmedId) {
      return NextResponse.json(
        { error: "Customer ID is required." },
        { status: 400 }
      );
    }

    const customer = await prisma.user.findFirst({
      where: { id: trimmedId, deletedAt: null },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        isActive: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    if (!customer || customer.role !== "user") {
      return NextResponse.json(
        { error: "Customer not found." },
        { status: 404 }
      );
    }

    const orders = await prisma.order.findMany({
      where: {
        OR: [
          { userId: customer.id },
          { user: { path: ["userId"], equals: customer.id } },
        ],
      },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        invoiceNumber: true,
        amount: true,
        refundedAmount: true,
        status: true,
        product: true,
        createdAt: true,
      },
    });

    const paidStatuses = new Set([
      "paid",
      "partially_refunded",
      "refunded",
    ]);
    const paidOrders = orders.filter((o) => paidStatuses.has(o.status));
    const totalSpent = paidOrders.reduce(
      (sum, o) => sum + Number(o.amount || 0),
      0
    );
    const totalRefunded = orders.reduce(
      (sum, o) => sum + Number(o.refundedAmount || 0),
      0
    );

    const recentOrders = orders.slice(0, 5).map((order) => {
      const prodObj =
        order.product && typeof order.product === "object"
          ? (order.product as { title?: string })
          : null;
      return {
        id: order.id,
        invoiceNumber: order.invoiceNumber,
        amount: Number(order.amount || 0),
        refundedAmount: Number(order.refundedAmount || 0),
        status: order.status,
        productTitle: prodObj?.title || "Product",
        createdAt: order.createdAt,
      };
    });

    return NextResponse.json({
      success: true,
      customer: {
        ...customer,
        _id: customer.id,
        totalOrders: orders.length,
        paidOrders: paidOrders.length,
        totalSpent,
        totalRefunded,
      },
      recentOrders,
    });
  } catch (error: unknown) {
    console.error("[Admin User Detail GET Error]", error);
    return NextResponse.json(
      { error: getErrorMessage(error, "Failed to load customer details.") },
      { status: 500 }
    );
  }
}

