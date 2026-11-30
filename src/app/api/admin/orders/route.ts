import { NextRequest, NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import {
  buildPaginationResult,
  parseDateRangeFilter,
  parsePaginationParams,
  parseSortKey,
  parseSortOrder,
  requirePermission,
} from "@/lib/api-utils";
import { PERMISSIONS } from "@/lib/permissions";
import { getErrorMessage } from "@/lib/utils";

type OrderSortKey =
  | "invoiceNumber"
  | "customer"
  | "product"
  | "amount"
  | "status"
  | "createdAt";

const ORDER_SORT_KEYS = new Set<OrderSortKey>([
  "invoiceNumber",
  "customer",
  "product",
  "amount",
  "status",
  "createdAt",
]);

function buildOrderBy(
  sortBy: OrderSortKey,
  sortOrder: "asc" | "desc"
): Prisma.OrderOrderByWithRelationInput[] {
  switch (sortBy) {
    case "invoiceNumber":
      return [{ invoiceNumber: sortOrder }, { createdAt: "desc" }];
    case "customer":
      return [{ userRef: { name: sortOrder } }, { createdAt: "desc" }];
    case "product":
      return [{ productRef: { title: sortOrder } }, { createdAt: "desc" }];
    case "amount":
      return [{ amount: sortOrder }, { createdAt: "desc" }];
    case "status":
      return [{ status: sortOrder }, { createdAt: "desc" }];
    case "createdAt":
    default:
      return [{ createdAt: sortOrder }, { id: "asc" }];
  }
}

export async function GET(req: NextRequest) {
  try {
    const auth = await requirePermission(PERMISSIONS.ORDERS_READ);
    if (auth.errorResponse) return auth.errorResponse;

    const searchParams = req.nextUrl.searchParams;
    const fetchAll = searchParams.get("all") === "true";
    const { page, limit } = parsePaginationParams(searchParams);
    const search = (searchParams.get("search") || "").trim();
    const sortBy = parseSortKey(
      searchParams.get("sortBy"),
      ORDER_SORT_KEYS,
      "createdAt"
    );
    const sortOrder = parseSortOrder(searchParams.get("sortOrder"));
    const dateFilter = parseDateRangeFilter(searchParams);

    const normalizedStatusSearch = search.toLowerCase().replace(/\s+/g, "_");
    const numericSearch = Number(search);
    const hasNumericSearch =
      search.length > 0 && Number.isFinite(numericSearch) && numericSearch > 0;

    const conditions: Prisma.OrderWhereInput[] = [];
    if (dateFilter) {
      conditions.push({ createdAt: dateFilter });
    }
    if (search) {
      conditions.push({
        OR: [
          { invoiceNumber: { contains: search, mode: "insensitive" } },
          { razorpayOrderId: { contains: search, mode: "insensitive" } },
          { razorpayPaymentId: { contains: search, mode: "insensitive" } },
          { status: { contains: normalizedStatusSearch, mode: "insensitive" } },
          { userRef: { is: { name: { contains: search, mode: "insensitive" } } } },
          { userRef: { is: { email: { contains: search, mode: "insensitive" } } } },
          { user: { path: ["name"], string_contains: search, mode: "insensitive" } },
          { user: { path: ["email"], string_contains: search, mode: "insensitive" } },
          { productRef: { is: { title: { contains: search, mode: "insensitive" } } } },
          ...(hasNumericSearch ? [{ amount: numericSearch }] : []),
        ],
      });
    }

    const where: Prisma.OrderWhereInput =
      conditions.length > 0 ? { AND: conditions } : {};

    const totalCount = await prisma.order.count({ where });
    const pagination = buildPaginationResult(page, limit, totalCount);

    const orders = await prisma.order.findMany({
      where,
      include: {
        refunds: {
          orderBy: { createdAt: "desc" },
        },
      },
      orderBy: buildOrderBy(sortBy, sortOrder),
      ...(fetchAll ? {} : { skip: pagination.skip, take: pagination.take }),
    });

    const formatted = orders.map((o) => ({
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
    console.error("[Admin Orders GET Error]", error);
    return NextResponse.json(
      { error: getErrorMessage(error, "Failed to load orders.") },
      { status: 500 }
    );
  }
}
