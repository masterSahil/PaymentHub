import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import {
  buildPaginationResult,
  parsePaginationParams,
} from "@/lib/api-utils";
import { getErrorMessage } from "@/lib/utils";

export async function GET(req: NextRequest) {
  try {
    const session = await getCurrentUser();
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { page, limit } = parsePaginationParams(req.nextUrl.searchParams);

    const where = {
      OR: [
        { userId: session.userId },
        { user: { path: ["userId"], equals: session.userId } },
      ],
    };

    const totalCount = await prisma.order.count({ where });
    const pagination = buildPaginationResult(page, limit, totalCount);

    const orders = await prisma.order.findMany({
      where,
      include: {
        refunds: {
          orderBy: { createdAt: "desc" },
        },
      },
      orderBy: { createdAt: "desc" },
      skip: pagination.skip,
      take: pagination.take,
    });

    const formatted = orders.map((o: Record<string, unknown> & { id: string }) => ({
      ...o,
      _id: o.id,
    }));

    return NextResponse.json({
      success: true,
      orders: formatted,
      pagination: {
        page: pagination.page,
        limit: pagination.limit,
        totalCount: pagination.totalCount,
        totalPages: pagination.totalPages,
      },
    });
  } catch (error: unknown) {
    return NextResponse.json(
      { error: getErrorMessage(error, "Failed to load receipts.") },
      { status: 500 }
    );
  }
}
