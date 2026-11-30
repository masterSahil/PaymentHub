import { NextRequest, NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import {
  buildPaginationResult,
  parseDateRangeFilter,
  parsePaginationParams,
  parseSortKey,
  parseSortOrder,
} from "@/lib/api-utils";
import { getErrorMessage } from "@/lib/utils";

type MyOrderSortKey = "invoiceNumber" | "amount" | "status" | "createdAt";

const MY_ORDER_SORT_KEYS = new Set<MyOrderSortKey>([
  "invoiceNumber",
  "amount",
  "status",
  "createdAt",
]);

export async function GET(req: NextRequest) {
  try {
    const session = await getCurrentUser();
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const sp = req.nextUrl.searchParams;
    const lookupOrderId = (sp.get("orderId") || "").trim();

    if (lookupOrderId) {
      const order = await prisma.order.findFirst({
        where: {
          id: lookupOrderId,
          OR: [
            { userId: session.userId },
            { user: { path: ["userId"], equals: session.userId } },
          ],
        },
        include: {
          refunds: {
            orderBy: { createdAt: "desc" },
          },
        },
      });

      if (!order) {
        return NextResponse.json(
          { error: "Receipt not found." },
          { status: 404 }
        );
      }

      return NextResponse.json({
        success: true,
        order: {
          ...order,
          _id: order.id,
        },
      });
    }

    const { page, limit } = parsePaginationParams(sp);
    const search = (sp.get("search") || "").trim();
    const sortBy = parseSortKey(sp.get("sortBy"), MY_ORDER_SORT_KEYS, "createdAt");
    const sortOrder = parseSortOrder(sp.get("sortOrder"));
    const dateFilter = parseDateRangeFilter(sp);

    const conditions: Prisma.OrderWhereInput[] = [
      {
        OR: [
          { userId: session.userId },
          { user: { path: ["userId"], equals: session.userId } },
        ],
      },
    ];
    if (dateFilter) {
      conditions.push({ createdAt: dateFilter });
    }
    if (search) {
      const normalizedStatus = search.toLowerCase().replace(/\s+/g, "_");
      const numericSearch = Number(search);
      const hasNumeric = Number.isFinite(numericSearch) && numericSearch > 0;
      conditions.push({
        OR: [
          { invoiceNumber: { contains: search, mode: "insensitive" } },
          { razorpayOrderId: { contains: search, mode: "insensitive" } },
          { razorpayPaymentId: { contains: search, mode: "insensitive" } },
          { status: { contains: normalizedStatus, mode: "insensitive" } },
          { productRef: { is: { title: { contains: search, mode: "insensitive" } } } },
          { product: { path: ["title"], string_contains: search, mode: "insensitive" } },
          ...(hasNumeric ? [{ amount: numericSearch }] : []),
        ],
      });
    }

    const where: Prisma.OrderWhereInput = { AND: conditions };

    const totalCount = await prisma.order.count({ where });
    const pagination = buildPaginationResult(page, limit, totalCount);

    const orders = await prisma.order.findMany({
      where,
      include: {
        refunds: {
          orderBy: { createdAt: "desc" },
        },
      },
      orderBy: [{ [sortBy]: sortOrder }, { id: "desc" }],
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
