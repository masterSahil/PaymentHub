import type { NextRequest } from "next/server";
import type { Prisma } from "@prisma/client";
import type { UserSessionPayload } from "@/lib/auth";
import {
  recordAuditLog,
  type AuditActor,
  type AuditCategory,
  type AuditStatus,
} from "@/lib/audit";
import {
  createNotification,
  type NotificationType,
} from "@/lib/notifications";
import type { PermissionKey } from "@/lib/permissions";

export function toAuditActor(
  session: Pick<UserSessionPayload, "userId" | "name" | "email" | "role">
): AuditActor {
  return {
    id: session.userId,
    name: session.name,
    email: session.email,
    role: session.role,
  };
}

/** Resolves an AuditActor and display label for an order (authenticated user or guest). */
export function resolveOrderActor(
  order: { user?: unknown },
  session: Pick<UserSessionPayload, "userId" | "name" | "email" | "role"> | null
): { actor: AuditActor; payerLabel: string } {
  if (session) {
    const actor = toAuditActor(session);
    return { actor, payerLabel: actor.name || "Customer" };
  }
  const orderUser =
    order.user && typeof order.user === "object"
      ? (order.user as { name?: unknown; email?: unknown })
      : null;
  const name = typeof orderUser?.name === "string" && orderUser.name.trim()
    ? orderUser.name.trim()
    : "Guest";
  const email = typeof orderUser?.email === "string" && orderUser.email.trim()
    ? orderUser.email.trim()
    : null;
  return {
    actor: { name, email, role: "guest" },
    payerLabel: name || "Customer",
  };
}

export interface ActivityNotificationConfig {
  type?: NotificationType;
  title: string;
  message: string;
  href?: string | null;
  requiredPermission?: PermissionKey | null;
  audience?: "admin" | "user" | "all";
  targetUserId?: string | null;
}

export interface CustomerNotificationConfig {
  targetUserId: string;
  type?: NotificationType;
  title: string;
  message: string;
  href?: string | null;
}

export interface RecordActivityInput {
  req?: NextRequest | Request;
  actor?: AuditActor | null;
  action: string;
  category: AuditCategory;
  entityType: string;
  entityId?: string | null;
  entityLabel?: string | null;
  status?: AuditStatus;
  summary: string;
  metadata?: Record<string, unknown> | null;
  notification?: ActivityNotificationConfig | false;
  customerNotification?: CustomerNotificationConfig | false | null;
  tx?: Prisma.TransactionClient;
}

/**
 * Single entry point for domain mutations & security events:
 * records an immutable AuditLog and (when configured) dispatches an Admin Notification.
 */
export async function recordActivity(input: RecordActivityInput): Promise<void> {
  const tasks: Promise<void>[] = [
    recordAuditLog({
      req: input.req,
      actor: input.actor,
      action: input.action,
      category: input.category,
      entityType: input.entityType,
      entityId: input.entityId,
      entityLabel: input.entityLabel,
      status: input.status,
      summary: input.summary,
      metadata: input.metadata,
      tx: input.tx,
    }),
  ];

  if (input.notification) {
    tasks.push(
      createNotification({
        audience: input.notification.audience ?? "admin",
        targetUserId: input.notification.targetUserId ?? null,
        requiredPermission: input.notification.requiredPermission ?? null,
        type: input.notification.type ?? "info",
        category: input.category,
        title: input.notification.title,
        message: input.notification.message,
        href: input.notification.href ?? null,
        actorId: input.actor?.id ?? null,
        actorName: input.actor?.name ?? input.actor?.email ?? null,
        entityType: input.entityType,
        entityId: input.entityId ?? null,
        metadata: input.metadata,
        tx: input.tx,
      })
    );
  }

  if (input.customerNotification && input.customerNotification.targetUserId) {
    tasks.push(
      createNotification({
        audience: "user",
        targetUserId: input.customerNotification.targetUserId,
        requiredPermission: null,
        type: input.customerNotification.type ?? "info",
        category: input.category,
        title: input.customerNotification.title,
        message: input.customerNotification.message,
        href: input.customerNotification.href ?? null,
        actorId: input.actor?.id ?? null,
        actorName: input.actor?.name ?? input.actor?.email ?? null,
        entityType: input.entityType,
        entityId: input.entityId ?? null,
        metadata: input.metadata,
        tx: input.tx,
      })
    );
  }

  await Promise.all(tasks);
}
