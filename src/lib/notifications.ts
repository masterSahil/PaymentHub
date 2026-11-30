import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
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
        { audience: "admin" },
        { audience: "all" },
        { targetUserId: input.userId },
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
