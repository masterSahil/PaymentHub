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
import { ADMIN_REFUND_WITH_ORDER_INCLUDE } from "@/lib/refunds";
import { getErrorMessage } from "@/lib/utils";

type RefundSortKey =
  | "order"
  | "customer"
  | "amount"
  | "speed"
  | "status"
  | "createdAt";

const REFUND_SORT_KEYS = new Set<RefundSortKey>([
  "order",
  "customer",
  "amount",
  "speed",
  "status",
  "createdAt",
]);

function buildRefundOrderBy(
  sortBy: RefundSortKey,
  sortOrder: "asc" | "desc"
): Prisma.RefundOrderByWithRelationInput[] {
  switch (sortBy) {
    case "order":
      return [{ order: { invoiceNumber: sortOrder } }, { createdAt: "desc" }];
    case "customer":
      return [{ order: { userRef: { name: sortOrder } } }, { createdAt: "desc" }];
    case "amount":
      return [{ amount: sortOrder }, { createdAt: "desc" }];
    case "speed":
      return [{ speedRequested: sortOrder }, { createdAt: "desc" }];
    case "status":
      return [{ status: sortOrder }, { createdAt: "desc" }];
    case "createdAt":
    default:
      return [{ createdAt: sortOrder }, { id: "asc" }];
  }
}

export async function GET(req: NextRequest) {
  try {
    const auth = await requirePermission(PERMISSIONS.REFUNDS_READ);
    if (auth.errorResponse) return auth.errorResponse;

    const searchParams = req.nextUrl.searchParams;
    const lookupId = (searchParams.get("id") || "").trim();
    const lookupRzpRefundId = (
      searchParams.get("razorpayRefundId") || ""
    ).trim();
    const lookupOrderId = (searchParams.get("orderId") || "").trim();

    if (lookupId || lookupRzpRefundId || lookupOrderId) {
      const lookupWhere: Prisma.RefundWhereInput = lookupId
        ? { id: lookupId }
        : lookupRzpRefundId
        ? { razorpayRefundId: lookupRzpRefundId }
        : { orderId: lookupOrderId };

      const refund = await prisma.refund.findFirst({
        where: lookupWhere,
        orderBy: { createdAt: "desc" },
        include: ADMIN_REFUND_WITH_ORDER_INCLUDE,
      });

      if (!refund) {
        return NextResponse.json(
          { error: "Refund record not found." },
          { status: 404 }
        );
      }

      return NextResponse.json({
        success: true,
        refund,
      });
    }

    const fetchAll = searchParams.get("all") === "true";
    const statusFilter = (searchParams.get("status") || "").trim();
    const search = (searchParams.get("search") || "").trim();
    const { page, limit } = parsePaginationParams(searchParams);
    const sortBy = parseSortKey(
      searchParams.get("sortBy"),
      REFUND_SORT_KEYS,
      "createdAt"
    );
    const sortOrder = parseSortOrder(searchParams.get("sortOrder"));
    const dateFilter = parseDateRangeFilter(searchParams);

    const conditions: Prisma.RefundWhereInput[] = [];
    if (statusFilter && statusFilter !== "all") {
      conditions.push({ status: statusFilter });
    }
    if (dateFilter) {
      conditions.push({ createdAt: dateFilter });
    }
    if (search) {
      conditions.push({
        OR: [
          { razorpayRefundId: { contains: search, mode: "insensitive" } },
          { rrn: { contains: search, mode: "insensitive" } },
          { reason: { contains: search, mode: "insensitive" } },
          {
            order: {
              is: {
                invoiceNumber: { contains: search, mode: "insensitive" },
              },
            },
          },
          {
            order: {
              is: {
                userRef: {
                  is: { name: { contains: search, mode: "insensitive" } },
                },
              },
            },
          },
          {
            order: {
              is: {
                userRef: {
                  is: { email: { contains: search, mode: "insensitive" } },
                },
              },
            },
          },
          {
            order: {
              is: {
                user: { path: ["name"], string_contains: search, mode: "insensitive" },
              },
            },
          },
          {
            order: {
              is: {
                user: { path: ["email"], string_contains: search, mode: "insensitive" },
              },
            },
          },
        ],
      });
    }

    const where: Prisma.RefundWhereInput =
      conditions.length > 0 ? { AND: conditions } : {};

    const [totalCount, groupedRefunds] = await Promise.all([
      prisma.refund.count({ where }),
      prisma.refund.groupBy({
        by: ["status"],
        _count: { _all: true },
        _sum: { amount: true },
      }),
    ]);

    const pagination = buildPaginationResult(page, limit, totalCount);

    const refunds = await prisma.refund.findMany({
      where,
      include: ADMIN_REFUND_WITH_ORDER_INCLUDE,
      orderBy: buildRefundOrderBy(sortBy, sortOrder),
      ...(fetchAll ? {} : { skip: pagination.skip, take: pagination.take }),
    });

    let total = 0;
    let requested = 0;
    let processed = 0;
    let rejected = 0;
    let totalRefundedAmount = 0;

    for (const group of groupedRefunds) {
      total += group._count._all;
      if (group.status === "requested") requested += group._count._all;
      if (group.status === "processed") {
        processed += group._count._all;
        totalRefundedAmount += Number(group._sum.amount || 0);
      }
      if (group.status === "rejected") rejected += group._count._all;
    }

    const summary = {
      total,
      requested,
      processed,
      rejected,
      totalRefundedAmount: Number(totalRefundedAmount.toFixed(2)),
    };

    return NextResponse.json({
      success: true,
      refunds,
      pagination: {
        page: pagination.page,
        limit: pagination.limit,
        totalCount: pagination.totalCount,
        totalPages: pagination.totalPages,
      },
      summary,
    });
  } catch (error: unknown) {
    console.error("[Admin Refunds GET Error]", error);
    return NextResponse.json(
      { error: getErrorMessage(error, "Failed to load refunds.") },
      { status: 500 }
    );
  }
}
