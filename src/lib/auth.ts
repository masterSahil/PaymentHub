import { cache } from "react";
import jwt from "jsonwebtoken";
import { cookies } from "next/headers";
import type { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  isAdminPortalUser,
  resolveEffectivePermissions,
  resolveRoleDisplayName,
  type PermissionKey,
} from "@/lib/permissions";

export const AUTH_COOKIE_NAME = "paymenthub_auth_token";
export const GUEST_ORDER_COOKIE_NAME = "paymenthub_guest_orders";
const AUTH_COOKIE_MAX_AGE = 7 * 24 * 60 * 60;
const MAX_GUEST_COOKIE_ORDERS = 20;

function getJwtSecret(): string {
  const secret = process.env.JWT_SECRET?.trim();
  if (!secret) {
    throw new Error("JWT_SECRET environment variable must be configured.");
  }
  return secret;
}

export interface UserSessionPayload {
  userId: string;
  email: string;
  name: string;
  role: string;
  roleId?: string | null;
  roleName?: string | null;
  permissions?: PermissionKey[];
}

export interface AuthenticatedSessionUser extends UserSessionPayload {
  permissions: PermissionKey[];
  createdAt: Date;
}

export type AuthSessionResolution =
  | {
      status: "authenticated";
      user: AuthenticatedSessionUser;
      hasCookie: true;
    }
  | {
      status: "deactivated" | "unauthenticated";
      user: null;
      hasCookie: boolean;
    };

export function signToken(payload: UserSessionPayload): string {
  return jwt.sign(payload, getJwtSecret(), { expiresIn: "7d" });
}

export function verifyToken(token: string): UserSessionPayload | null {
  try {
    return jwt.verify(token, getJwtSecret()) as UserSessionPayload;
  } catch {
    return null;
  }
}

/**
 * Resolves the current auth cookie against the database so deactivated or deleted
 * accounts are invalidated immediately across API routes and Server Components.
 */
export const resolveAuthSession = cache(
  async (): Promise<AuthSessionResolution> => {
    const cookieStore = await cookies();
    const token = cookieStore.get(AUTH_COOKIE_NAME)?.value;
    if (!token) {
      return { status: "unauthenticated", user: null, hasCookie: false };
    }

    const payload = verifyToken(token);
    if (!payload?.userId) {
      return { status: "unauthenticated", user: null, hasCookie: true };
    }

    const user = await prisma.user.findFirst({
      where: { id: payload.userId, deletedAt: null },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        roleId: true,
        permissions: true,
        assignedRole: {
          select: {
            id: true,
            name: true,
            permissions: true,
            deletedAt: true,
          },
        },
        isActive: true,
        createdAt: true,
      },
    });

    if (!user) {
      return { status: "unauthenticated", user: null, hasCookie: true };
    }

    if (!user.isActive) {
      return { status: "deactivated", user: null, hasCookie: true };
    }

    const activeRole =
      user.assignedRole && !user.assignedRole.deletedAt
        ? user.assignedRole
        : null;

    const effectivePermissions = resolveEffectivePermissions({
      role: user.role,
      roleId: activeRole ? user.roleId : null,
      rolePermissions: activeRole?.permissions,
      directPermissions: user.permissions,
    });

    return {
      status: "authenticated",
      hasCookie: true,
      user: {
        userId: user.id,
        email: user.email,
        name: user.name,
        role: user.role,
        roleId: activeRole ? user.roleId : null,
        roleName: resolveRoleDisplayName({
          role: user.role,
          roleId: activeRole ? user.roleId : null,
          assignedRoleName: activeRole?.name,
        }),
        permissions: effectivePermissions,
        createdAt: user.createdAt,
      },
    };
  }
);

export async function getCurrentUser(): Promise<AuthenticatedSessionUser | null> {
  const resolution = await resolveAuthSession();
  if (resolution.status !== "authenticated") return null;
  return resolution.user;
}

export function setAuthCookie(response: NextResponse, token: string): void {
  response.cookies.set(AUTH_COOKIE_NAME, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge: AUTH_COOKIE_MAX_AGE,
    path: "/",
  });
}

export function clearAuthCookie(response: NextResponse): void {
  response.cookies.set(AUTH_COOKIE_NAME, "", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge: 0,
    path: "/",
  });
}

/** Reads the signed httpOnly guest-order cookie and returns authorized guest order IDs. */
export async function getGuestOrderIds(): Promise<string[]> {
  try {
    const cookieStore = await cookies();
    const raw = cookieStore.get(GUEST_ORDER_COOKIE_NAME)?.value;
    if (!raw) return [];
    const decoded = jwt.verify(raw, getJwtSecret()) as { orderIds?: unknown };
    if (!Array.isArray(decoded?.orderIds)) return [];
    return decoded.orderIds.filter(
      (id): id is string => typeof id === "string" && id.trim().length > 0
    );
  } catch {
    return [];
  }
}

export async function hasGuestOrderAccess(orderId: string): Promise<boolean> {
  const ids = await getGuestOrderIds();
  return ids.includes(orderId);
}

/** Checks if the caller (authenticated owner/admin or guest cookie holder) owns the order. */
export async function canAccessOrder(
  order: { id: string; userId?: string | null; user?: unknown },
  session: AuthenticatedSessionUser | null
): Promise<boolean> {
  if (session) {
    if (isAdminPortalUser(session)) return true;
    const orderUser =
      order.user && typeof order.user === "object"
        ? (order.user as { userId?: unknown })
        : null;
    if (order.userId === session.userId || orderUser?.userId === session.userId) {
      return true;
    }
  }
  if (!order.userId) {
    return hasGuestOrderAccess(order.id);
  }
  return false;
}

/** Signs and attaches an updated httpOnly cookie granting receipt/verify access for guest orders. */
export function setGuestOrderCookie(
  response: NextResponse,
  orderId: string,
  existingOrderIds: readonly string[] = []
): void {
  const nextIds = Array.from(
    new Set([orderId, ...existingOrderIds])
  ).slice(0, MAX_GUEST_COOKIE_ORDERS);
  const token = jwt.sign({ orderIds: nextIds }, getJwtSecret(), {
    expiresIn: "7d",
  });
  response.cookies.set(GUEST_ORDER_COOKIE_NAME, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge: AUTH_COOKIE_MAX_AGE,
    path: "/",
  });
}

/**
 * Links guest orders matching the user's email to their account upon verified
 * login or registration.
 *
 * When `emailVerified` is true (standard after email OTP verification or for
 * verified accounts), ALL unlinked guest orders placed with that email across
 * any device or browser are claimed safely. Otherwise, claiming is restricted
 * to orders placed in the current browser session's signed guest cookie.
 */
export async function claimGuestOrdersForUser(
  userId: string,
  email: string,
  options?: { emailVerified?: boolean }
): Promise<number> {
  try {
    const normalizedEmail = email.toLowerCase().trim();
    if (!normalizedEmail) return 0;

    if (options?.emailVerified) {
      const result = await prisma.order.updateMany({
        where: {
          userId: null,
          user: { path: ["email"], equals: normalizedEmail },
        },
        data: {
          userId,
        },
      });
      return result.count;
    }

    const guestOrderIds = await getGuestOrderIds();
    if (guestOrderIds.length === 0) return 0;

    const result = await prisma.order.updateMany({
      where: {
        id: { in: guestOrderIds },
        userId: null,
        user: { path: ["email"], equals: normalizedEmail },
      },
      data: {
        userId,
      },
    });
    return result.count;
  } catch (err) {
    console.error("[Claim Guest Orders Error]", err);
    return 0;
  }
}