import { NextRequest, NextResponse } from "next/server";
import { parsePaginationParams, requirePermission } from "@/lib/api-utils";
import {
  buildAdminNotificationWhere,
  markNotificationsAsRead,
  queryNotificationFeed,
  type MarkNotificationsBody,
} from "@/lib/notifications";
import { resolveAdminNotificationHref } from "@/lib/notification-links";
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

    const feed = await queryNotificationFeed({
      userId: session.userId,
      baseWhere,
      filteredWhere,
      page,
      limit,
      includeActorName: true,
      resolveHref: resolveAdminNotificationHref,
    });

    return NextResponse.json({
      success: true,
      ...feed,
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

    const body = (await req.json().catch(() => ({}))) as MarkNotificationsBody;
    const baseWhere = buildAdminNotificationWhere({
      userId: session.userId,
      permissions: session.permissions,
    });

    const result = await markNotificationsAsRead({
      userId: session.userId,
      baseWhere,
      body,
    });

    return NextResponse.json({
      success: true,
      ...result,
    });
  } catch (error: unknown) {
    console.error("[Admin Notifications PATCH Error]", error);
    return NextResponse.json(
      { error: getErrorMessage(error, "Failed to update notifications.") },
      { status: 500 }
    );
  }
}
