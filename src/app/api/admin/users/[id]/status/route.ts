import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/api-utils";
import { recordActivity, toAuditActor } from "@/lib/activity";
import { PERMISSIONS } from "@/lib/permissions";
import { getErrorMessage } from "@/lib/utils";

/** Toggle or explicitly set a customer's active/inactive status. */
export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await requirePermission(PERMISSIONS.USERS_WRITE);
    if (auth.errorResponse) return auth.errorResponse;

    const { id } = await context.params;
    const trimmedId = id.trim();
    if (!trimmedId) {
      return NextResponse.json(
        { error: "Customer ID is required." },
        { status: 400 }
      );
    }

    let requestedIsActive: boolean | undefined;
    try {
      const body = (await req.json()) as { isActive?: unknown };
      if (typeof body?.isActive === "boolean") {
        requestedIsActive = body.isActive;
      } else if (body && "isActive" in body && body.isActive !== undefined) {
        return NextResponse.json(
          { error: "isActive must be a boolean." },
          { status: 400 }
        );
      }
    } catch {
      // Allow empty body to act as a pure toggle.
    }

    const existing = await prisma.user.findFirst({
      where: { id: trimmedId, deletedAt: null },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        isActive: true,
      },
    });

    if (!existing) {
      return NextResponse.json(
        { error: "Customer not found." },
        { status: 404 }
      );
    }

    if (existing.role !== "user") {
      return NextResponse.json(
        { error: "Only customer accounts can have their status toggled." },
        { status: 400 }
      );
    }

    const nextIsActive =
      typeof requestedIsActive === "boolean"
        ? requestedIsActive
        : !existing.isActive;

    const updated = await prisma.user.update({
      where: { id: trimmedId },
      data: { isActive: nextIsActive },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        isActive: true,
        createdAt: true,
      },
    });

    const actionVerb = updated.isActive ? "activated" : "deactivated";
    await recordActivity({
      req,
      actor: toAuditActor(auth.session),
      action: updated.isActive ? "user.activated" : "user.deactivated",
      category: "user",
      entityType: "User",
      entityId: updated.id,
      entityLabel: updated.email,
      status: updated.isActive ? "success" : "warning",
      summary: `${auth.session.name} ${actionVerb} customer ${updated.name} (${updated.email}).`,
      metadata: {
        isActive: { from: existing.isActive, to: updated.isActive },
      },
      notification: {
        type: updated.isActive ? "success" : "warning",
        title: updated.isActive ? "Customer Activated" : "Customer Deactivated",
        message: `${updated.name} (${updated.email}) was ${actionVerb} by ${auth.session.name}.`,
        href: `/admin/users?open=${encodeURIComponent(updated.id)}`,
        requiredPermission: PERMISSIONS.USERS_READ,
      },
    });

    return NextResponse.json({
      success: true,
      user: {
        ...updated,
        _id: updated.id,
      },
      message: updated.isActive
        ? `${updated.name} has been activated.`
        : `${updated.name} has been deactivated.`,
    });
  } catch (error: unknown) {
    console.error("[Admin User Status PATCH Error]", error);
    return NextResponse.json(
      { error: getErrorMessage(error, "Failed to update customer status.") },
      { status: 500 }
    );
  }
}

