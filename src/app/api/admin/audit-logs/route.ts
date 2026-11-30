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

type AuditSortKey =
  | "createdAt"
  | "action"
  | "category"
  | "status"
  | "actorEmail";

const AUDIT_SORT_KEYS = new Set<AuditSortKey>([
  "createdAt",
  "action",
  "category",
  "status",
  "actorEmail",
]);

export async function GET(req: NextRequest) {
  try {
    const auth = await requirePermission(PERMISSIONS.AUDIT_LOGS_READ);
    if (auth.errorResponse) return auth.errorResponse;

    const sp = req.nextUrl.searchParams;
    const fetchAll = sp.get("all") === "true";
    const { page, limit } = parsePaginationParams(sp);
    const search = (sp.get("search") || "").trim();
    const category = (sp.get("category") || "all").trim().toLowerCase();
    const status = (sp.get("status") || "all").trim().toLowerCase();
    const actorRole = (sp.get("actorRole") || "all").trim().toLowerCase();
    const sortBy = parseSortKey(
      sp.get("sortBy"),
      AUDIT_SORT_KEYS,
      "createdAt"
    );
    const sortOrder = parseSortOrder(sp.get("sortOrder"));
    const dateFilter = parseDateRangeFilter(sp);

    const conditions: Prisma.AuditLogWhereInput[] = [];
    if (category && category !== "all") {
      conditions.push({ category });
    }
    if (status && status !== "all") {
      conditions.push({ status });
    }
    if (actorRole && actorRole !== "all") {
      conditions.push({ actorRole });
    }
    if (dateFilter) {
      conditions.push({ createdAt: dateFilter });
    }
    if (search) {
      conditions.push({
        OR: [
          { summary: { contains: search, mode: "insensitive" } },
          { action: { contains: search, mode: "insensitive" } },
          { actorName: { contains: search, mode: "insensitive" } },
          { actorEmail: { contains: search, mode: "insensitive" } },
          { entityType: { contains: search, mode: "insensitive" } },
          { entityLabel: { contains: search, mode: "insensitive" } },
          { entityId: { contains: search, mode: "insensitive" } },
        ],
      });
    }

    const where: Prisma.AuditLogWhereInput =
      conditions.length > 0 ? { AND: conditions } : {};

    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);

    const [totalCount, totalAll, todayCount, authCount, alertCount] =
      await Promise.all([
        prisma.auditLog.count({ where }),
        prisma.auditLog.count(),
        prisma.auditLog.count({
          where: { createdAt: { gte: startOfToday } },
        }),
        prisma.auditLog.count({ where: { category: "auth" } }),
        prisma.auditLog.count({
          where: { status: { in: ["warning", "failure"] } },
        }),
      ]);

    const pagination = buildPaginationResult(page, limit, totalCount);

    const orderBy: Prisma.AuditLogOrderByWithRelationInput = {
      [sortBy]: sortOrder,
    };

    const logs = await prisma.auditLog.findMany({
      where,
      orderBy: [orderBy, { id: "desc" }],
      ...(fetchAll ? {} : { skip: pagination.skip, take: pagination.take }),
    });

    return NextResponse.json({
      success: true,
      logs,
      summary: {
        totalLogs: totalAll,
        todayLogs: todayCount,
        authEvents: authCount,
        alertEvents: alertCount,
      },
      pagination: {
        page: pagination.page,
        limit: pagination.limit,
        totalCount: pagination.totalCount,
        totalPages: pagination.totalPages,
      },
    });
  } catch (error: unknown) {
    console.error("[Admin Audit Logs GET Error]", error);
    return NextResponse.json(
      { error: getErrorMessage(error, "Failed to load audit logs.") },
      { status: 500 }
    );
  }
}

