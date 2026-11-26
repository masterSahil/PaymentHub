import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";

export async function GET(req: NextRequest) {
  try {
    const session = await getCurrentUser();
    if (!session || session.role !== "admin") {
      return NextResponse.json({ error: "Admin access required." }, { status: 403 });
    }

    const statusFilter = (req.nextUrl.searchParams.get("status") || "").trim();
    const where = statusFilter && statusFilter !== "all" ? { status: statusFilter } : {};

    const [refunds, allRefunds] = await Promise.all([
      prisma.refund.findMany({
        where,
        include: {
          order: {
            select: {
              id: true,
              invoiceNumber: true,
              amount: true,
              refundedAmount: true,
              status: true,
              razorpayPaymentId: true,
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
      }),
      prisma.refund.findMany({
        select: { status: true, amount: true },
      }),
    ]);

    const summary = {
      total: allRefunds.length,
      requested: allRefunds.filter((r: any) => r.status === "requested").length,
      processed: allRefunds.filter((r: any) => r.status === "processed").length,
      rejected: allRefunds.filter((r: any) => r.status === "rejected").length,
      totalRefundedAmount: Number(
        allRefunds
          .filter((r: any) => r.status === "processed")
          .reduce((sum: number, r: any) => sum + Number(r.amount || 0), 0)
          .toFixed(2)
      ),
    };

    return NextResponse.json({
      success: true,
      refunds,
      summary,
    });
  } catch (error: any) {
    console.error("[Admin Refunds GET Error]", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

