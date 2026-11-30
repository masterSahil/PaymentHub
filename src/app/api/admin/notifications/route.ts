import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  buildPaginationResult,
  parsePaginationParams,
  requirePermission,
} from "@/lib/api-utils";
import { buildAdminNotificationWhere } from "@/lib/notifications";
import { PERMISSIONS } from "@/lib/permissions";
import { getErrorMessage } from "@/lib/utils";

export async function GET(req: NextRequest) {
  try {
    const auth = await requirePermission(PERMISSIONS.NOTIFICATIONS_READ);
    if (auth.errorResponse) return auth.errorResponse;
    const { session } = auth;

    const sp = req.nextUrl.searchParams;
    const { page, limit } = parsePaginationParams(sp, {
      defaultLimit: 12,
      maxLimit: 50,
    });
    const category = (sp.get("category") || "all").trim().toLowerCase();
    const rawStatus = (sp.get("status") || "all").trim().toLowerCase();
    const status =
      rawStatus === "unread" || rawStatus === "read" ? rawStatus : "all";
    const search = (sp.get("search") || "").trim();

    const baseWhere = buildAdminNotificationWhere({
      userId: session.userId,
      permissions: session.permissions,
    });
    const filteredWhere = buildAdminNotificationWhere({
      userId: session.userId,
      permissions: session.permissions,
      category,
      status,
      search,
    });

    const [totalCount, unreadCount, totalAllCount] = await Promise.all([
      prisma.notification.count({ where: filteredWhere }),
      prisma.notification.count({
        where: {
          AND: [
            baseWhere,
            { reads: { none: { userId: session.userId } } },
          ],
        },
      }),
      prisma.notification.count({ where: baseWhere }),
    ]);

    const pagination = buildPaginationResult(page, limit, totalCount);

    const rows = await prisma.notification.findMany({
      where: filteredWhere,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      skip: pagination.skip,
      take: pagination.take,
      include: {
        reads: {
          where: { userId: session.userId },
          select: { readAt: true },
        },
      },
    });

    const notifications = rows.map((row) => ({
      id: row.id,
      type: row.type,
      category: row.category,
      title: row.title,
      message: row.message,
      href: row.href,
      actorName: row.actorName,
      entityType: row.entityType,
      entityId: row.entityId,
      createdAt: row.createdAt,
      isRead: row.reads.length > 0,
      readAt: row.reads[0]?.readAt ?? null,
    }));

    return NextResponse.json({
      success: true,
      notifications,
      unreadCount,
      totalAllCount,
      pagination: {
        page: pagination.page,
        limit: pagination.limit,
        totalCount: pagination.totalCount,
        totalPages: pagination.totalPages,
      },
    });
  } catch (error: unknown) {
    console.error("[Admin Notifications GET Error]", error);
    return NextResponse.json(
      { error: getErrorMessage(error, "Failed to load notifications.") },
      { status: 500 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const auth = await requirePermission(PERMISSIONS.NOTIFICATIONS_MANAGE);
    if (auth.errorResponse) return auth.errorResponse;
    const { session } = auth;

    const body = (await req.json().catch(() => ({}))) as {
      id?: unknown;
      ids?: unknown;
      markAll?: unknown;
    };

    const baseWhere = buildAdminNotificationWhere({
      userId: session.userId,
      permissions: session.permissions,
    });

    let targetIds: string[] = [];

    if (body.markAll === true) {
      const unreadRows = await prisma.notification.findMany({
        where: {
          AND: [
            baseWhere,
            { reads: { none: { userId: session.userId } } },
          ],
        },
        select: { id: true },
      });
      targetIds = unreadRows.map((r) => r.id);
    } else {
      const candidateIds = new Set<string>();
      if (typeof body.id === "string" && body.id.trim()) {
        candidateIds.add(body.id.trim());
      }
      if (Array.isArray(body.ids)) {
        for (const item of body.ids) {
          if (typeof item === "string" && item.trim()) {
            candidateIds.add(item.trim());
          }
        }
      }
      if (candidateIds.size > 0) {
        const visibleRows = await prisma.notification.findMany({
          where: {
            AND: [baseWhere, { id: { in: Array.from(candidateIds) } }],
          },
          select: { id: true },
        });
        targetIds = visibleRows.map((r) => r.id);
      }
    }

    if (targetIds.length > 0) {
      await prisma.notificationRead.createMany({
        data: targetIds.map((notificationId) => ({
          notificationId,
          userId: session.userId,
        })),
        skipDuplicates: true,
      });
    }

    const unreadCount = await prisma.notification.count({
      where: {
        AND: [baseWhere, { reads: { none: { userId: session.userId } } }],
      },
    });

    return NextResponse.json({
      success: true,
      markedCount: targetIds.length,
      unreadCount,
    });
  } catch (error: unknown) {
    console.error("[Admin Notifications PATCH Error]", error);
    return NextResponse.json(
      { error: getErrorMessage(error, "Failed to update notifications.") },
      { status: 500 }
    );
  }
}

