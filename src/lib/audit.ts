import type { NextRequest } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";

export type AuditCategory =
  | "auth"
  | "user"
  | "product"
  | "order"
  | "refund"
  | "reconciliation"
  | "team"
  | "system";

export type AuditStatus = "success" | "failure" | "warning";

export interface AuditActor {
  id?: string | null;
  name?: string | null;
  email?: string | null;
  role?: string | null;
}

export interface RecordAuditLogInput {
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
  tx?: Prisma.TransactionClient;
}

/** Extracts client IP and User-Agent headers safely from a NextRequest/Request. */
export function extractRequestContext(req?: NextRequest | Request): {
  ipAddress: string | null;
  userAgent: string | null;
} {
  if (!req) {
    return { ipAddress: null, userAgent: null };
  }
  const forwarded = req.headers.get("x-forwarded-for");
  const realIp = req.headers.get("x-real-ip");
  const ipAddress = forwarded
    ? forwarded.split(",")[0]?.trim() || null
    : realIp?.trim() || null;
  const userAgent = req.headers.get("user-agent")?.slice(0, 500) || null;
  return { ipAddress, userAgent };
}

/** Computes a clean `{ field: { from, to } }` diff for updated entity records. */
export function buildAuditChanges(
  before: Record<string, unknown>,
  after: Record<string, unknown>,
  fields: readonly string[]
): Record<string, { from: unknown; to: unknown }> {
  const changes: Record<string, { from: unknown; to: unknown }> = {};
  for (const field of fields) {
    const prev = before[field];
    const next = after[field];
    if (JSON.stringify(prev ?? null) !== JSON.stringify(next ?? null)) {
      changes[field] = {
        from: prev ?? null,
        to: next ?? null,
      };
    }
  }
  return changes;
}

/**
 * Persists an audit trail entry in PostgreSQL.
 * Never throws so primary business flows remain resilient if logging fails.
 */
export async function recordAuditLog(
  input: RecordAuditLogInput
): Promise<void> {
  try {
    const db = (input.tx ?? prisma) as Prisma.TransactionClient;
    const { ipAddress, userAgent } = extractRequestContext(input.req);

    await db.auditLog.create({
      data: {
        actorId: input.actor?.id ?? null,
        actorName: input.actor?.name ?? null,
        actorEmail: input.actor?.email ?? null,
        actorRole: input.actor?.role ?? null,
        action: input.action,
        category: input.category,
        entityType: input.entityType,
        entityId: input.entityId ?? null,
        entityLabel: input.entityLabel ?? null,
        status: input.status ?? "success",
        summary: input.summary,
        metadata: input.metadata
          ? (input.metadata as Prisma.InputJsonValue)
          : Prisma.JsonNull,
        ipAddress,
        userAgent,
      },
    });
  } catch (error) {
    console.error("[AuditLog Write Error]", error);
  }
}
