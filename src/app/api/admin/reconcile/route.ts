import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import {
  reconcileOrderWithRazorpay,
  runBatchReconciliation,
} from "@/lib/reconcile";
import { getErrorMessage } from "@/lib/utils";

/**
 * ==============================================================================
 * ADMIN PAYMENT RECONCILIATION API (GET / POST /api/admin/reconcile)
 * ==============================================================================
 * GET: Returns unreconciled pending orders, processing refunds, and recent webhook logs.
 * POST: Reconciles a single order ({ orderId }) or runs full Razorpay sync across pending items.
 */

export async function GET() {
  try {
    const session = await getCurrentUser();
    if (!session || session.role !== "admin") {
      return NextResponse.json({ error: "Admin access required." }, { status: 403 });
    }

    const [
      pendingOrders,
      pendingRefunds,
      failedOrdersCount,
      recentWebhookLogs,
      totalWebhookLogs,
    ] = await Promise.all([
      prisma.order.findMany({
        where: { status: "pending" },
        orderBy: { createdAt: "desc" },
        take: 30,
      }),
      prisma.refund.findMany({
        where: { status: "pending" },
        include: {
          order: {
            select: {
              id: true,
              invoiceNumber: true,
              amount: true,
              user: true,
            },
          },
        },
        orderBy: { createdAt: "desc" },
        take: 30,
      }),
      prisma.order.count({ where: { status: "failed" } }),
      prisma.paymentWebhookLog.findMany({
        orderBy: { createdAt: "desc" },
        take: 20,
      }),
      prisma.paymentWebhookLog.count(),
    ]);

    return NextResponse.json({
      success: true,
      summary: {
        pendingOrdersCount: pendingOrders.length,
        pendingRefundsCount: pendingRefunds.length,
        failedOrdersCount,
        totalWebhookLogs,
      },
      pendingOrders,
      pendingRefunds,
      recentWebhookLogs,
    });
  } catch (error: unknown) {
    console.error("[Admin Reconcile GET Error]", error);
    return NextResponse.json(
      { error: getErrorMessage(error, "Failed to load reconciliation data.") },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = await getCurrentUser();
    if (!session || session.role !== "admin") {
      return NextResponse.json({ error: "Admin access required." }, { status: 403 });
    }

    const body = await req.json().catch(() => ({}));
    const orderId =
      typeof body?.orderId === "string" ? body.orderId.trim() : "";

    if (orderId) {
      const single = await reconcileOrderWithRazorpay(orderId);
      return NextResponse.json({
        success: true,
        mode: "single",
        ...single,
        message: single.outcome.detail,
      });
    }

    const summary = await runBatchReconciliation();
    const changedCount =
      summary.ordersUpdatedToPaid +
      summary.ordersUpdatedToFailed +
      summary.refundsSettled +
      summary.refundsFailed +
      summary.dashboardRefundsImported;

    return NextResponse.json({
      success: true,
      mode: "batch",
      summary,
      message:
        changedCount > 0 || summary.outcomes.length > 0
          ? `Synced ${summary.ordersChecked} orders: ${summary.ordersUpdatedToPaid} marked Paid, ${summary.ordersUpdatedToFailed} marked Failed, ${summary.refundsSettled} refunds settled, ${summary.dashboardRefundsImported} refunds imported.`
          : `Checked ${summary.ordersChecked} orders and ${summary.refundsChecked} pending refunds — all records match Razorpay.`,
    });
  } catch (error: unknown) {
    console.error("[Admin Reconcile POST Error]", error);
    return NextResponse.json(
      { error: getErrorMessage(error, "Reconciliation failed.") },
      { status: 500 }
    );
  }
}

