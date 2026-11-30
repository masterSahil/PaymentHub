import { NextRequest, NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { parseDateRangeFilter, requirePermission } from "@/lib/api-utils";
import { hasPermission, PERMISSIONS } from "@/lib/permissions";
import { getErrorMessage } from "@/lib/utils";

export async function GET(req: NextRequest) {
  try {
    const auth = await requirePermission(PERMISSIONS.DASHBOARD_VIEW);
    if (auth.errorResponse) return auth.errorResponse;

    const canViewRefunds = hasPermission(
      auth.session.permissions,
      PERMISSIONS.REFUNDS_READ
    );

    const sp = req.nextUrl.searchParams;
    const fetchAll = sp.get("all") === "true";
    const dateFilter = parseDateRangeFilter(sp);

    const sevenDaysAgo = new Date();
    sevenDaysAgo.setHours(0, 0, 0, 0);
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 6);

    const pendingRefundWhere: Prisma.RefundWhereInput = {
      status: { in: ["requested", "pending"] },
      ...(dateFilter ? { createdAt: dateFilter } : {}),
    };

    const [
      totalOrders,
      paidOrders,
      groupedRefunds,
      pendingRefundRequests,
      totalUsers,
      totalProducts,
    ] = await Promise.all([
      prisma.order.count(),
      prisma.order.findMany({
        where: { status: { in: ["paid", "partially_refunded", "refunded"] } },
        select: { amount: true, refundedAmount: true, createdAt: true },
      }),
      prisma.refund.groupBy({
        by: ["status"],
        _count: { _all: true },
        _sum: { amount: true },
      }),
      canViewRefunds
        ? prisma.refund.findMany({
            where: pendingRefundWhere,
            include: {
              order: {
                select: {
                  id: true,
                  invoiceNumber: true,
                  amount: true,
                  refundedAmount: true,
                  status: true,
                  razorpayPaymentId: true,
                  paymentDetails: true,
                  user: true,
                  product: true,
                  refunds: {
                    select: {
                      amount: true,
                      status: true,
                    },
                  },
                },
              },
            },
            orderBy: { createdAt: "desc" },
            ...(fetchAll ? {} : { take: 5 }),
          })
        : Promise.resolve([]),
      prisma.user.count({ where: { role: "user", deletedAt: null } }),
      prisma.product.count({ where: { deletedAt: null } }),
    ]);

    let refundsAccepted = 0;
    let refundsPending = 0;
    let refundsRejected = 0;
    let refundedSum = 0;

    for (const group of groupedRefunds) {
      if (group.status === "processed") {
        refundsAccepted += group._count._all;
        refundedSum += Number(group._sum.amount || 0);
      } else if (group.status === "requested" || group.status === "pending") {
        refundsPending += group._count._all;
      } else if (group.status === "rejected") {
        refundsRejected += group._count._all;
      }
    }
    const totalRefundedAmount = Number(refundedSum.toFixed(2));

    const totalRevenue = Number(
      paidOrders
        .reduce(
          (acc: number, order: { amount: number | null; refundedAmount: number | null }) =>
            acc + Math.max(0, (order.amount || 0) - (order.refundedAmount || 0)),
          0
        )
        .toFixed(2)
    );
    const successRate =
      totalOrders > 0 ? Math.round((paidOrders.length / totalOrders) * 100) : 0;

    // Build real 7-day payment activity buckets
    const buckets: Array<{ dateKey: string; day: string; amount: number; ordersCount: number }> = [];
    for (let i = 0; i < 7; i++) {
      const d = new Date(sevenDaysAgo);
      d.setDate(sevenDaysAgo.getDate() + i);
      const dateKey = d.toISOString().slice(0, 10);
      const day = d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
      buckets.push({ dateKey, day, amount: 0, ordersCount: 0 });
    }

    let weeklyVolume = 0;
    for (const order of paidOrders) {
      const orderDate = new Date(order.createdAt);
      const netAmount = Math.max(0, (order.amount || 0) - (order.refundedAmount || 0));
      if (orderDate >= sevenDaysAgo) {
        const key = orderDate.toISOString().slice(0, 10);
        const bucket = buckets.find((b) => b.dateKey === key);
        if (bucket) {
          bucket.amount = Number((bucket.amount + netAmount).toFixed(2));
          bucket.ordersCount += 1;
        }
        weeklyVolume += netAmount;
      }
    }

    const maxDayAmount = Math.max(...buckets.map((b) => b.amount), 0);
    const dailyActivity = buckets.map((b) => ({
      day: b.day,
      amount: b.amount,
      ordersCount: b.ordersCount,
      heightPercent:
        maxDayAmount > 0 ? Math.max(8, Math.round((b.amount / maxDayAmount) * 100)) : 4,
    }));

    return NextResponse.json({
      success: true,
      stats: {
        totalRevenue,
        totalOrders,
        paidOrdersCount: paidOrders.length,
        totalUsers,
        totalProducts,
        successRate,
        weeklyVolume: Number(weeklyVolume.toFixed(2)),
        totalRefundedAmount,
        refundsAccepted,
        refundsPending,
        refundsRejected,
        dailyActivity,
        currency: "INR",
      },
      pendingRefunds: pendingRefundRequests,
    });
  } catch (error: unknown) {
    console.error("[Admin Stats GET Error]", error);
    return NextResponse.json(
      { error: getErrorMessage(error, "Failed to load admin stats.") },
      { status: 500 }
    );
  }
}
