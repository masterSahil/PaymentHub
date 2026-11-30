import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { parsePaginationParams } from "@/lib/api-utils";
import {
  buildCustomerNotificationWhere,
  markNotificationsAsRead,
  queryNotificationFeed,
  type MarkNotificationsBody,
} from "@/lib/notifications";
import { resolveCustomerNotificationHref } from "@/lib/notification-links";
import { getErrorMessage } from "@/lib/utils";

export async function GET(req: NextRequest) {
  try {
    const session = await getCurrentUser();
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const sp = req.nextUrl.searchParams;
    const { page, limit } = parsePaginationParams(sp, {
      defaultLimit: 10,
      maxLimit: 30,
    });
    const rawStatus = (sp.get("status") || "all").trim().toLowerCase();
    const status =
      rawStatus === "unread" || rawStatus === "read" ? rawStatus : "all";

    const baseWhere = buildCustomerNotificationWhere({ userId: session.userId });
    const filteredWhere = buildCustomerNotificationWhere({
      userId: session.userId,
      status,
    });

    const feed = await queryNotificationFeed({
      userId: session.userId,
      baseWhere,
      filteredWhere,
      page,
      limit,
      resolveHref: resolveCustomerNotificationHref,
    });

    return NextResponse.json({
      success: true,
      ...feed,
    });
  } catch (error: unknown) {
    console.error("[Customer Notifications GET Error]", error);
    return NextResponse.json(
      { error: getErrorMessage(error, "Failed to load notifications.") },
      { status: 500 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const session = await getCurrentUser();
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = (await req.json().catch(() => ({}))) as MarkNotificationsBody;
    const baseWhere = buildCustomerNotificationWhere({ userId: session.userId });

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
    console.error("[Customer Notifications PATCH Error]", error);
    return NextResponse.json(
      { error: getErrorMessage(error, "Failed to update notifications.") },
      { status: 500 }
    );
  }
}
