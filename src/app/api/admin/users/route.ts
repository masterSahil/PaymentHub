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

type UserSortKey = "name" | "email" | "orderCount" | "isActive" | "createdAt";

const USER_SORT_KEYS = new Set<UserSortKey>([
  "name",
  "email",
  "orderCount",
  "isActive",
  "createdAt",
]);

/** Aggregates order counts per user ID in 2 queries instead of N+1 counts. */
async function buildOrderCountByUserId(): Promise<Map<string, number>> {
  const [groupedOrders, legacyUnlinkedOrders] = await Promise.all([
    prisma.order.groupBy({
      by: ["userId"],
      where: { userId: { not: null } },
      _count: { _all: true },
    }),
    prisma.order.findMany({
      where: { userId: null },
      select: { user: true },
    }),
  ]);

  const counts = new Map<string, number>();
  for (const row of groupedOrders) {
    if (row.userId) {
      counts.set(row.userId, row._count._all);
    }
  }
  for (const row of legacyUnlinkedOrders) {
    const userJson =
      row.user && typeof row.user === "object"
        ? (row.user as { userId?: unknown })
        : null;
    if (typeof userJson?.userId === "string" && userJson.userId) {
      counts.set(userJson.userId, (counts.get(userJson.userId) ?? 0) + 1);
    }
  }
  return counts;
}

export async function GET(req: NextRequest) {
  try {
    const auth = await requirePermission(PERMISSIONS.USERS_READ);
    if (auth.errorResponse) return auth.errorResponse;

    const searchParams = req.nextUrl.searchParams;
    const fetchAll = searchParams.get("all") === "true";
    const { page, limit } = parsePaginationParams(searchParams);
    const search = (searchParams.get("search") || "").trim();
    const statusFilter = (searchParams.get("status") || "all").trim().toLowerCase();
    const sortBy = parseSortKey(
      searchParams.get("sortBy"),
      USER_SORT_KEYS,
      "createdAt"
    );
    const sortOrder = parseSortOrder(searchParams.get("sortOrder"));
    const dateFilter = parseDateRangeFilter(searchParams);

    // Only include active/non-deleted customer accounts (exclude admin roles)
    const where: Prisma.UserWhereInput = {
      role: "user",
      deletedAt: null,
      ...(statusFilter === "active" ? { isActive: true } : {}),
      ...(statusFilter === "inactive" ? { isActive: false } : {}),
      ...(dateFilter ? { createdAt: dateFilter } : {}),
      ...(search
        ? {
            OR: [
              { name: { contains: search, mode: "insensitive" } },
              { email: { contains: search, mode: "insensitive" } },
            ],
          }
        : {}),
    };

    const now = new Date();
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);

    // Fetch global customer stats alongside filtered count and aggregated order counts
    const [allCustomersForStats, filteredTotalCount, orderCountMap] =
      await Promise.all([
        prisma.user.findMany({
          where: { role: "user", deletedAt: null },
          select: { id: true, createdAt: true },
        }),
        prisma.user.count({ where }),
        buildOrderCountByUserId(),
      ]);

    const totalCustomers = allCustomersForStats.length;
    let newThisMonth = 0;
    let activeBuyers = 0;
    let repeatBuyers = 0;

    for (const u of allCustomersForStats) {
      if (new Date(u.createdAt) >= startOfMonth) newThisMonth += 1;
      const count = orderCountMap.get(u.id) ?? 0;
      if (count > 0) activeBuyers += 1;
      if (count > 1) repeatBuyers += 1;
    }

    const pagination = buildPaginationResult(page, limit, filteredTotalCount);

    let customersWithStats: Array<{
      id: string;
      _id: string;
      name: string;
      email: string;
      role: string;
      isActive: boolean;
      createdAt: Date;
      orderCount: number;
    }>;

    if (sortBy === "orderCount") {
      const matchingCustomers = await prisma.user.findMany({
        where,
        select: {
          id: true,
          name: true,
          email: true,
          role: true,
          isActive: true,
          createdAt: true,
        },
        orderBy: { createdAt: "desc" },
      });

      const withCounts = matchingCustomers.map((u) => ({
        id: u.id,
        _id: u.id,
        name: u.name,
        email: u.email,
        role: u.role,
        isActive: u.isActive,
        createdAt: u.createdAt,
        orderCount: orderCountMap.get(u.id) ?? 0,
      }));

      withCounts.sort((a, b) => {
        const diff = a.orderCount - b.orderCount;
        if (diff !== 0) return sortOrder === "asc" ? diff : -diff;
        return b.createdAt.getTime() - a.createdAt.getTime();
      });

      customersWithStats = fetchAll
        ? withCounts
        : withCounts.slice(pagination.skip, pagination.skip + pagination.take);
    } else {
      const orderBy: Prisma.UserOrderByWithRelationInput = {
        [sortBy]: sortOrder,
      };

      const pageCustomers = await prisma.user.findMany({
        where,
        select: {
          id: true,
          name: true,
          email: true,
          role: true,
          isActive: true,
          createdAt: true,
        },
        orderBy: [orderBy, { id: "asc" }],
        ...(fetchAll ? {} : { skip: pagination.skip, take: pagination.take }),
      });

      customersWithStats = pageCustomers.map((u) => ({
        id: u.id,
        _id: u.id,
        name: u.name,
        email: u.email,
        role: u.role,
        isActive: u.isActive,
        createdAt: u.createdAt,
        orderCount: orderCountMap.get(u.id) ?? 0,
      }));
    }

    return NextResponse.json({
      success: true,
      users: customersWithStats,
      pagination: {
        page: pagination.page,
        limit: pagination.limit,
        totalCount: pagination.totalCount,
        totalPages: pagination.totalPages,
      },
      stats: {
        totalCustomers,
        newThisMonth,
        activeBuyers,
        repeatBuyers,
      },
    });
  } catch (error: unknown) {
    console.error("[Admin Users GET Error]", error);
    return NextResponse.json(
      { error: getErrorMessage(error, "Failed to load customers.") },
      { status: 500 }
    );
  }
}
