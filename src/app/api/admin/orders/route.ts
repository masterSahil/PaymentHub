import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { getErrorMessage } from "@/lib/utils";

export async function GET(req: NextRequest) {
  try {
    const session = await getCurrentUser();
    if (!session || session.role !== "admin") {
      return NextResponse.json({ error: "Admin access required." }, { status: 403 });
    }

    const searchParams = req.nextUrl.searchParams;
    const page = Math.max(1, Number.parseInt(searchParams.get("page") || "1", 10) || 1);
    const limit = Math.min(
      50,
      Math.max(1, Number.parseInt(searchParams.get("limit") || "10", 10) || 10)
    );
    const search = (searchParams.get("search") || "").trim();

    const where = search
      ? {
          OR: [
            { invoiceNumber: { contains: search, mode: "insensitive" as const } },
            { razorpayOrderId: { contains: search, mode: "insensitive" as const } },
            { razorpayPaymentId: { contains: search, mode: "insensitive" as const } },
            { userRef: { is: { name: { contains: search, mode: "insensitive" as const } } } },
            { userRef: { is: { email: { contains: search, mode: "insensitive" as const } } } },
            { productRef: { is: { title: { contains: search, mode: "insensitive" as const } } } },
          ],
        }
      : {};

    const [totalCount, orders] = await Promise.all([
      prisma.order.count({ where }),
      prisma.order.findMany({
        where,
        include: {
          refunds: {
            orderBy: { createdAt: "desc" },
          },
        },
        orderBy: { createdAt: "desc" },
        skip: (page - 1) * limit,
        take: limit,
      }),
    ]);

    const totalPages = Math.max(1, Math.ceil(totalCount / limit));
    const formatted = orders.map((o: Record<string, unknown> & { id: string }) => ({
      ...o,
      _id: o.id,
    }));

    return NextResponse.json({
      success: true,
      orders: formatted,
      pagination: {
        page,
        limit,
        totalCount,
        totalPages,
      },
    });
  } catch (error: unknown) {
    console.error("[Admin Orders GET Error]", error);
    return NextResponse.json(
      { error: getErrorMessage(error, "Failed to load orders.") },
      { status: 500 }
    );
  }
}
