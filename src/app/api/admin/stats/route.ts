import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { getErrorMessage } from "@/lib/utils";

export async function GET() {
  try {
    const session = await getCurrentUser();
    if (!session || session.role !== "admin") {
      return NextResponse.json({ error: "Admin access required." }, { status: 403 });
    }

    const sevenDaysAgo = new Date();
    sevenDaysAgo.setHours(0, 0, 0, 0);
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 6);

    const [totalOrders, paidOrders, totalUsers, totalProducts, recentOrders] =
      await Promise.all([
        prisma.order.count(),
        prisma.order.findMany({
          where: { status: { in: ["paid", "partially_refunded", "refunded"] } },
          select: { amount: true, refundedAmount: true, createdAt: true },
        }),
        prisma.user.count(),
        prisma.product.count(),
        prisma.order.findMany({
          orderBy: { createdAt: "desc" },
          take: 5,
        }),
      ]);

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
    const buckets: Array<{ dateKey: string; day: string; amount: number }> = [];
    for (let i = 0; i < 7; i++) {
      const d = new Date(sevenDaysAgo);
      d.setDate(sevenDaysAgo.getDate() + i);
      const dateKey = d.toISOString().slice(0, 10);
      const day = d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
      buckets.push({ dateKey, day, amount: 0 });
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
        }
        weeklyVolume += netAmount;
      }
    }

    const maxDayAmount = Math.max(...buckets.map((b) => b.amount), 0);
    const dailyActivity = buckets.map((b) => ({
      day: b.day,
      amount: b.amount,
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
        dailyActivity,
        currency: "INR",
      },
      recentOrders: recentOrders.map((o: Record<string, unknown> & { id: string }) => ({
        ...o,
        _id: o.id,
      })),
    });
  } catch (error: unknown) {
    console.error("[Admin Stats GET Error]", error);
    return NextResponse.json(
      { error: getErrorMessage(error, "Failed to load admin stats.") },
      { status: 500 }
    );
  }
}
