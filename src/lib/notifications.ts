import { Prisma } from "@prisma/client";
import { buildPaginationResult } from "@/lib/api-utils";
import { prisma } from "@/lib/prisma";
import type { NotificationLinkTarget } from "@/lib/notification-links";
import type { PermissionKey } from "@/lib/permissions";

export type NotificationType = "info" | "success" | "warning" | "error";
export type NotificationAudience = "admin" | "user" | "all";

export interface CreateNotificationInput {
  audience?: NotificationAudience;
  targetUserId?: string | null;
  requiredPermission?: PermissionKey | null;
  type?: NotificationType;
  category: string;
  title: string;
  message: string;
  href?: string | null;
  actorId?: string | null;
  actorName?: string | null;
  entityType?: string | null;
  entityId?: string | null;
  metadata?: Record<string, unknown> | null;
  tx?: Prisma.TransactionClient;
}

/**
 * Creates a persistent notification entry in PostgreSQL.
 * Never throws so primary business transactions are never disrupted.
 */
export async function createNotification(
  input: CreateNotificationInput
): Promise<void> {
  try {
    const db = (input.tx ?? prisma) as Prisma.TransactionClient;
    await db.notification.create({
      data: {
        audience: input.audience ?? "admin",
        targetUserId: input.targetUserId ?? null,
        requiredPermission: input.requiredPermission ?? null,
        type: input.type ?? "info",
        category: input.category,
        title: input.title,
        message: input.message,
        href: input.href ?? null,
        actorId: input.actorId ?? null,
        actorName: input.actorName ?? null,
        entityType: input.entityType ?? null,
        entityId: input.entityId ?? null,
        metadata: input.metadata
          ? (input.metadata as Prisma.InputJsonValue)
          : Prisma.JsonNull,
      },
    });
  } catch (error) {
    console.error("[Notification Write Error]", error);
  }
}

export function buildAdminNotificationWhere(input: {
  userId: string;
  permissions: readonly PermissionKey[];
  category?: string;
  status?: "all" | "unread" | "read";
  search?: string;
}): Prisma.NotificationWhereInput {
  const conditions: Prisma.NotificationWhereInput[] = [
    {
      OR: [
        { audience: "admin", targetUserId: null },
        { audience: "admin", targetUserId: input.userId },
        { audience: "all", targetUserId: null },
        { audience: "all", targetUserId: input.userId },
      ],
    },
    {
      OR: [
        { requiredPermission: null },
        ...(input.permissions.length > 0
          ? [{ requiredPermission: { in: [...input.permissions] } }]
          : []),
      ],
    },
  ];

  if (input.category && input.category !== "all") {
    conditions.push({ category: input.category });
  }

  if (input.status === "unread") {
    conditions.push({ reads: { none: { userId: input.userId } } });
  } else if (input.status === "read") {
    conditions.push({ reads: { some: { userId: input.userId } } });
  }

  if (input.search) {
    conditions.push({
      OR: [
        { title: { contains: input.search, mode: "insensitive" } },
        { message: { contains: input.search, mode: "insensitive" } },
        { actorName: { contains: input.search, mode: "insensitive" } },
        { category: { contains: input.search, mode: "insensitive" } },
      ],
    });
  }

  return { AND: conditions };
}

export function buildCustomerNotificationWhere(input: {
  userId: string;
  status?: "all" | "unread" | "read";
}): Prisma.NotificationWhereInput {
  const conditions: Prisma.NotificationWhereInput[] = [
    {
      OR: [
        { audience: "user", targetUserId: input.userId },
        { audience: "all", targetUserId: null },
        { audience: "all", targetUserId: input.userId },
      ],
    },
    { requiredPermission: null },
  ];

  if (input.status === "unread") {
    conditions.push({ reads: { none: { userId: input.userId } } });
  } else if (input.status === "read") {
    conditions.push({ reads: { some: { userId: input.userId } } });
  }

  return { AND: conditions };
}

export interface MarkNotificationsBody {
  id?: unknown;
  ids?: unknown;
  markAll?: unknown;
}

/**
 * Fetches a paginated notification feed with unread/total counts and per-user read status.
 */
export async function queryNotificationFeed(input: {
  userId: string;
  baseWhere: Prisma.NotificationWhereInput;
  filteredWhere: Prisma.NotificationWhereInput;
  page: number;
  limit: number;
  includeActorName?: boolean;
  resolveHref: (row: NotificationLinkTarget) => string | null;
}) {
  const [totalCount, unreadCount, totalAllCount] = await Promise.all([
    prisma.notification.count({ where: input.filteredWhere }),
    prisma.notification.count({
      where: {
        AND: [
          input.baseWhere,
          { reads: { none: { userId: input.userId } } },
        ],
      },
    }),
    prisma.notification.count({ where: input.baseWhere }),
  ]);

  const pagination = buildPaginationResult(input.page, input.limit, totalCount);

  const rows = await prisma.notification.findMany({
    where: input.filteredWhere,
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    skip: pagination.skip,
    take: pagination.take,
    include: {
      reads: {
        where: { userId: input.userId },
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
    href: input.resolveHref(row),
    ...(input.includeActorName ? { actorName: row.actorName } : {}),
    entityType: row.entityType,
    entityId: row.entityId,
    metadata: row.metadata ?? null,
    createdAt: row.createdAt,
    isRead: row.reads.length > 0,
    readAt: row.reads[0]?.readAt ?? null,
  }));

  return {
    notifications,
    unreadCount,
    totalAllCount,
    pagination: {
      page: pagination.page,
      limit: pagination.limit,
      totalCount: pagination.totalCount,
      totalPages: pagination.totalPages,
    },
  };
}

/**
 * Marks one, many, or all visible notifications as read for a given user.
 */
export async function markNotificationsAsRead(input: {
  userId: string;
  baseWhere: Prisma.NotificationWhereInput;
  body: MarkNotificationsBody;
}): Promise<{ markedCount: number; unreadCount: number }> {
  let targetIds: string[] = [];

  if (input.body.markAll === true) {
    const unreadRows = await prisma.notification.findMany({
      where: {
        AND: [
          input.baseWhere,
          { reads: { none: { userId: input.userId } } },
        ],
      },
      select: { id: true },
    });
    targetIds = unreadRows.map((r) => r.id);
  } else {
    const candidateIds = new Set<string>();
    if (typeof input.body.id === "string" && input.body.id.trim()) {
      candidateIds.add(input.body.id.trim());
    }
    if (Array.isArray(input.body.ids)) {
      for (const item of input.body.ids) {
        if (typeof item === "string" && item.trim()) {
          candidateIds.add(item.trim());
        }
      }
    }
    if (candidateIds.size > 0) {
      const visibleRows = await prisma.notification.findMany({
        where: {
          AND: [input.baseWhere, { id: { in: Array.from(candidateIds) } }],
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
        userId: input.userId,
      })),
      skipDuplicates: true,
    });
  }

  const unreadCount = await prisma.notification.count({
    where: {
      AND: [
        input.baseWhere,
        { reads: { none: { userId: input.userId } } },
      ],
    },
  });

  return {
    markedCount: targetIds.length,
    unreadCount,
  };
}
