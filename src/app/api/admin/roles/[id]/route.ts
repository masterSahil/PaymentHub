import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/api-utils";
import { recordActivity, toAuditActor } from "@/lib/activity";
import { buildAuditChanges } from "@/lib/audit";
import { PERMISSIONS } from "@/lib/permissions";
import {
  formatRoleRecord,
  ROLE_WITH_COUNT_INCLUDE,
  validateRoleInput,
} from "@/lib/rbac-server";
import { buildSoftDeletedKey, getErrorMessage } from "@/lib/utils";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await requirePermission(PERMISSIONS.TEAM_READ);
    if (auth.errorResponse) return auth.errorResponse;

    const { id } = await context.params;
    const roleId = id.trim();
    if (!roleId) {
      return NextResponse.json(
        { error: "Role ID is required." },
        { status: 400 }
      );
    }

    const existing = await prisma.role.findFirst({
      where: { id: roleId, deletedAt: null },
      include: ROLE_WITH_COUNT_INCLUDE,
    });

    if (!existing) {
      return NextResponse.json({ error: "Role not found." }, { status: 404 });
    }

    return NextResponse.json({
      success: true,
      role: formatRoleRecord(existing),
    });
  } catch (error: unknown) {
    console.error("[Admin Role GET One Error]", error);
    return NextResponse.json(
      { error: getErrorMessage(error, "Failed to load role.") },
      { status: 500 }
    );
  }
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await requirePermission(PERMISSIONS.TEAM_MANAGE);
    if (auth.errorResponse) return auth.errorResponse;

    const { id } = await context.params;
    const roleId = id.trim();
    if (!roleId) {
      return NextResponse.json({ error: "Role ID is required." }, { status: 400 });
    }

    const existing = await prisma.role.findFirst({
      where: { id: roleId, deletedAt: null },
    });
    if (!existing) {
      return NextResponse.json({ error: "Role not found." }, { status: 404 });
    }

    if (existing.isSystem) {
      return NextResponse.json(
        { error: "Built-in system roles cannot be modified." },
        { status: 403 }
      );
    }

    const body = (await req.json().catch(() => ({}))) as {
      name?: unknown;
      description?: unknown;
      permissions?: unknown;
    };

    const validated = await validateRoleInput({
      name: body.name ?? existing.name,
      description:
        body.description !== undefined ? body.description : existing.description,
      permissions: body.permissions ?? existing.permissions,
      excludeRoleId: existing.id,
      actor: auth.session,
    });

    if (!validated.valid) {
      return NextResponse.json(
        { error: validated.error },
        { status: validated.status }
      );
    }

    const updated = await prisma.role.update({
      where: { id: existing.id },
      data: {
        name: validated.name,
        description: validated.description,
        permissions: validated.permissions,
      },
      include: ROLE_WITH_COUNT_INCLUDE,
    });

    const changes = buildAuditChanges(
      existing as unknown as Record<string, unknown>,
      updated as unknown as Record<string, unknown>,
      ["name", "description", "permissions"]
    );

    await recordActivity({
      req,
      actor: toAuditActor(auth.session),
      action: "role.updated",
      category: "team",
      entityType: "Role",
      entityId: updated.id,
      entityLabel: updated.name,
      summary: `${auth.session.name} updated role "${updated.name}".`,
      metadata: {
        roleName: updated.name,
        permissionsCount: updated.permissions.length,
        changes,
      },
      notification: {
        type: "info",
        title: "Role Updated",
        message: `${auth.session.name} updated permissions for "${updated.name}".`,
        href: `/admin/team?tab=roles&openRole=${encodeURIComponent(updated.id)}`,
        requiredPermission: PERMISSIONS.TEAM_READ,
      },
    });

    return NextResponse.json({
      success: true,
      role: formatRoleRecord(updated),
      message: `Role "${updated.name}" updated successfully.`,
    });
  } catch (error: unknown) {
    console.error("[Admin Role PATCH Error]", error);
    return NextResponse.json(
      { error: getErrorMessage(error, "Failed to update role.") },
      { status: 500 }
    );
  }
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await requirePermission(PERMISSIONS.TEAM_MANAGE);
    if (auth.errorResponse) return auth.errorResponse;

    const { id } = await context.params;
    const roleId = id.trim();
    if (!roleId) {
      return NextResponse.json({ error: "Role ID is required." }, { status: 400 });
    }

    const deleteOutcome = await prisma.$transaction(async (tx) => {
      const existing = await tx.role.findFirst({
        where: { id: roleId, deletedAt: null },
        include: ROLE_WITH_COUNT_INCLUDE,
      });

      if (!existing) {
        return { ok: false as const, error: "Role not found.", status: 404 };
      }

      if (existing.isSystem) {
        return {
          ok: false as const,
          error: "Built-in system roles cannot be deleted.",
          status: 403,
        };
      }

      if (existing._count.users > 0) {
        return {
          ok: false as const,
          error: `Cannot delete "${existing.name}" because ${existing._count.users} team ${
            existing._count.users === 1 ? "member is" : "members are"
          } currently assigned to it. Reassign them first.`,
          status: 400,
        };
      }

      await tx.role.update({
        where: { id: existing.id },
        data: {
          deletedAt: new Date(),
          name: buildSoftDeletedKey(existing.name, existing.id),
          slug: buildSoftDeletedKey(existing.slug, existing.id),
        },
      });
      return { ok: true as const, existing };
    });

    if (!deleteOutcome.ok) {
      return NextResponse.json(
        { error: deleteOutcome.error },
        { status: deleteOutcome.status }
      );
    }

    const { existing } = deleteOutcome;

    await recordActivity({
      req,
      actor: toAuditActor(auth.session),
      action: "role.deleted",
      category: "team",
      entityType: "Role",
      entityId: existing.id,
      entityLabel: existing.name,
      status: "warning",
      summary: `${auth.session.name} deleted role "${existing.name}".`,
      metadata: { roleName: existing.name },
      notification: {
        type: "warning",
        title: "Role Deleted",
        message: `${auth.session.name} deleted role "${existing.name}".`,
        href: "/admin/team",
        requiredPermission: PERMISSIONS.TEAM_READ,
      },
    });

    return NextResponse.json({
      success: true,
      message: `Role "${existing.name}" deleted.`,
    });
  } catch (error: unknown) {
    console.error("[Admin Role DELETE Error]", error);
    return NextResponse.json(
      { error: getErrorMessage(error, "Failed to delete role.") },
      { status: 500 }
    );
  }
}
