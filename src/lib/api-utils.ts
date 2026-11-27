import { NextResponse } from "next/server";
import { getCurrentUser, type UserSessionPayload } from "@/lib/auth";

export type SortOrder = "asc" | "desc";

export interface PaginationMeta {
  page: number;
  limit: number;
  totalCount: number;
  totalPages: number;
}

/**
 * Verifies the current request belongs to an authenticated admin user.
 * Returns either the session payload or a ready-to-return 403 JSON response.
 */
export async function requireAdmin(): Promise<
  | { session: UserSessionPayload; errorResponse?: undefined }
  | { session?: undefined; errorResponse: NextResponse }
> {
  const session = await getCurrentUser();
  if (!session || session.role !== "admin") {
    return {
      errorResponse: NextResponse.json(
        { error: "Admin access required." },
        { status: 403 }
      ),
    };
  }
  return { session };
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
