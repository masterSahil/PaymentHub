import { NextResponse } from "next/server";
import {
  getCurrentUser,
  type AuthenticatedSessionUser,
} from "@/lib/auth";
import {
  hasAnyPermission,
  isAdminPortalUser,
  type PermissionKey,
} from "@/lib/permissions";

export type SortOrder = "asc" | "desc";

export interface PaginationMeta {
  page: number;
  limit: number;
  totalCount: number;
  totalPages: number;
}

/**
 * Verifies the current request belongs to an authenticated admin-portal user.
 * Supports built-in admins and future RBAC team members with assigned permissions.
 */
export async function requireAdmin(): Promise<
  | { session: AuthenticatedSessionUser; errorResponse?: undefined }
  | { session?: undefined; errorResponse: NextResponse }
> {
  const session = await getCurrentUser();
  if (!session || !isAdminPortalUser(session)) {
    return {
      errorResponse: NextResponse.json(
        { error: "Admin access required." },
        { status: 403 }
      ),
    };
  }
  return { session };
}

/**
 * Verifies the current request belongs to an authenticated user holding
 * at least one of the required RBAC permissions.
 */
export async function requirePermission(
  required: PermissionKey | readonly PermissionKey[]
): Promise<
  | { session: AuthenticatedSessionUser; errorResponse?: undefined }
  | { session?: undefined; errorResponse: NextResponse }
> {
  const auth = await requireAdmin();
  if (auth.errorResponse) return auth;

  const list = Array.isArray(required) ? required : [required];
  if (!hasAnyPermission(auth.session.permissions, list)) {
    return {
      errorResponse: NextResponse.json(
        { error: "You do not have permission to perform this action." },
        { status: 403 }
      ),
    };
  }

  return auth;
}

/** Parses a sort direction query param into a Prisma-safe "asc" | "desc". */
export function parseSortOrder(raw: string | null): SortOrder {
  return raw === "asc" ? "asc" : "desc";
}

/** Parses a positive integer query param with optional upper bound. */
export function parsePositiveInt(
  raw: string | null,
  fallback: number,
  max?: number
): number {
  const parsed = Number.parseInt(raw || "", 10);
  if (!Number.isFinite(parsed) || parsed < 1) return fallback;
  return max !== undefined ? Math.min(max, parsed) : parsed;
}

/** Parses an allowlisted sort key with a deterministic fallback. */
export function parseSortKey<T extends string>(
  raw: string | null,
  allowedKeys: ReadonlySet<T>,
  fallback: T
): T {
  if (raw && allowedKeys.has(raw as T)) {
    return raw as T;
  }
  return fallback;
}

/** Parses page & limit search params (optionally prefixed, e.g. "ordersPage"). */
export function parsePaginationParams(
  searchParams: URLSearchParams,
  options?: { prefix?: string; defaultLimit?: number; maxLimit?: number }
): { page: number; limit: number } {
  const prefix = options?.prefix ?? "";
  const defaultLimit = options?.defaultLimit ?? 10;
  const maxLimit = options?.maxLimit ?? 50;

  const pageKey = prefix ? `${prefix}Page` : "page";
  const limitKey = prefix ? `${prefix}Limit` : "limit";

  return {
    page: parsePositiveInt(searchParams.get(pageKey), 1),
    limit: parsePositiveInt(searchParams.get(limitKey), defaultLimit, maxLimit),
  };
}

export interface DateRangeFilterResult {
  gte?: Date;
  lte?: Date;
}

const YMD_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

function parseYmdParts(raw: string | null): { y: number; m: number; d: number } | null {
  if (!raw) return null;
  const match = YMD_RE.exec(raw.trim());
  if (!match) return null;
  const y = Number(match[1]);
  const m = Number(match[2]);
  const d = Number(match[3]);
  const probe = new Date(Date.UTC(y, m - 1, d));
  if (
    probe.getUTCFullYear() !== y ||
    probe.getUTCMonth() !== m - 1 ||
    probe.getUTCDate() !== d
  ) {
    return null;
  }
  return { y, m, d };
}

function localDayStartUtc(y: number, m: number, d: number, tzOffsetMinutes: number): Date {
  return new Date(Date.UTC(y, m - 1, d, 0, 0, 0, 0) + tzOffsetMinutes * 60_000);
}

function localDayEndUtc(y: number, m: number, d: number, tzOffsetMinutes: number): Date {
  return new Date(Date.UTC(y, m - 1, d, 23, 59, 59, 999) + tzOffsetMinutes * 60_000);
}

/**
 * Parses date range filter query params (`dateRange`, `startDate`, `endDate`, `tzOffset`)
 * with optional prefix (e.g. "orders") into a Prisma-compatible `{ gte, lte }` range.
 */
export function parseDateRangeFilter(
  searchParams: URLSearchParams,
  prefix = ""
): DateRangeFilterResult | undefined {
  const rangeKey = prefix ? `${prefix}DateRange` : "dateRange";
  const startKey = prefix ? `${prefix}StartDate` : "startDate";
  const endKey = prefix ? `${prefix}EndDate` : "endDate";

  const dateRange = (searchParams.get(rangeKey) || "all").trim().toLowerCase();
  if (!dateRange || dateRange === "all") {
    return undefined;
  }

  const rawTz = Number.parseInt(searchParams.get("tzOffset") || "0", 10);
  const tzOffsetMinutes =
    Number.isFinite(rawTz) && rawTz >= -840 && rawTz <= 840 ? rawTz : 0;

  if (dateRange === "last_week" || dateRange === "last_month") {
    const nowLocalMs = Date.now() - tzOffsetMinutes * 60_000;
    const localToday = new Date(nowLocalMs);
    const endY = localToday.getUTCFullYear();
    const endM = localToday.getUTCMonth() + 1;
    const endD = localToday.getUTCDate();

    const startLocal = new Date(Date.UTC(endY, endM - 1, endD));
    if (dateRange === "last_week") {
      startLocal.setUTCDate(startLocal.getUTCDate() - 6);
    } else {
      startLocal.setUTCMonth(startLocal.getUTCMonth() - 1);
    }

    return {
      gte: localDayStartUtc(
        startLocal.getUTCFullYear(),
        startLocal.getUTCMonth() + 1,
        startLocal.getUTCDate(),
        tzOffsetMinutes
      ),
      lte: localDayEndUtc(endY, endM, endD, tzOffsetMinutes),
    };
  }

  if (dateRange === "custom") {
    const startParts = parseYmdParts(searchParams.get(startKey));
    const endParts = parseYmdParts(searchParams.get(endKey)) ?? startParts;

    if (!startParts && !endParts) {
      return undefined;
    }

    const s = startParts ?? endParts!;
    const e = endParts ?? startParts!;

    let gte = localDayStartUtc(s.y, s.m, s.d, tzOffsetMinutes);
    let lte = localDayEndUtc(e.y, e.m, e.d, tzOffsetMinutes);

    if (gte.getTime() > lte.getTime()) {
      gte = localDayStartUtc(e.y, e.m, e.d, tzOffsetMinutes);
      lte = localDayEndUtc(s.y, s.m, s.d, tzOffsetMinutes);
    }

    return { gte, lte };
  }

  return undefined;
}

/** Computes clamped pagination metadata alongside Prisma skip/take values. */
export function buildPaginationResult(
  requestedPage: number,
  limit: number,
  totalCount: number
): PaginationMeta & { skip: number; take: number } {
  const totalPages = Math.max(1, Math.ceil(totalCount / limit));
  const safePage = Math.min(Math.max(1, requestedPage), totalPages);
  return {
    page: safePage,
    limit,
    totalCount,
    totalPages,
    skip: (safePage - 1) * limit,
    take: limit,
  };
}
