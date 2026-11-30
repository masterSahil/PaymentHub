import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/api-utils";
import { recordActivity, toAuditActor } from "@/lib/activity";
import { buildAuditChanges } from "@/lib/audit";
import {
  isSuperAdminUser,
  PERMISSIONS,
  resolveRoleDisplayName,
} from "@/lib/permissions";
import {
  formatTeamMemberRecord,
  resolveRoleIdForTransaction,
  TEAM_MEMBER_SELECT,
  validateTeamRoleAssignment,
  type TeamRoleMode,
} from "@/lib/rbac-server";
import { buildSoftDeletedKey, getErrorMessage, isValidEmail } from "@/lib/utils";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await requirePermission(PERMISSIONS.TEAM_READ);
    if (auth.errorResponse) return auth.errorResponse;

    const { id } = await context.params;
    const memberId = id.trim();
    if (!memberId) {
      return NextResponse.json(
        { error: "Team member ID is required." },
        { status: 400 }
      );
    }

    const existing = await prisma.user.findFirst({
      where: { id: memberId, deletedAt: null },
      select: TEAM_MEMBER_SELECT,
    });

    if (!existing || (existing.role !== "admin" && existing.role !== "staff")) {
      return NextResponse.json(
        { error: "Team member not found." },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      member: formatTeamMemberRecord(existing),
    });
  } catch (error: unknown) {
    console.error("[Admin Team GET One Error]", error);
    return NextResponse.json(
      { error: getErrorMessage(error, "Failed to load team member.") },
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
    const memberId = id.trim();
    if (!memberId) {
      return NextResponse.json(
        { error: "Team member ID is required." },
        { status: 400 }
      );
    }

    const existing = await prisma.user.findFirst({
      where: { id: memberId, deletedAt: null },
      select: TEAM_MEMBER_SELECT,
    });

    if (!existing || (existing.role !== "admin" && existing.role !== "staff")) {
      return NextResponse.json(
        { error: "Team member not found." },
        { status: 404 }
      );
    }

    const targetIsSuperAdmin = isSuperAdminUser(existing);
    if (targetIsSuperAdmin && !isSuperAdminUser(auth.session)) {
      return NextResponse.json(
        { error: "Only a Super Admin can modify a Super Admin account." },
        { status: 403 }
      );
    }

    const body = (await req.json().catch(() => ({}))) as {
      name?: unknown;
      email?: unknown;
      password?: unknown;
      isActive?: unknown;
      roleMode?: unknown;
      roleId?: unknown;
      newRole?: {
        name?: unknown;
        description?: unknown;
        permissions?: unknown;
      };
    };

    const name =
      body.name !== undefined
        ? typeof body.name === "string"
          ? body.name.trim()
          : ""
        : existing.name;
    const email =
      body.email !== undefined
        ? typeof body.email === "string"
          ? body.email.trim().toLowerCase()
          : ""
        : existing.email;
    const password = typeof body.password === "string" ? body.password : "";
    const isActive =
      typeof body.isActive === "boolean" ? body.isActive : existing.isActive;

    if (name.length < 2) {
      return NextResponse.json(
        { error: "Full name must be at least 2 characters." },
        { status: 400 }
      );
    }

    if (!isValidEmail(email)) {
      return NextResponse.json(
        { error: "Please enter a valid email address." },
        { status: 400 }
      );
    }

    if (password && password.length < 6) {
      return NextResponse.json(
        { error: "New password must be at least 6 characters." },
        { status: 400 }
      );
    }

    if (auth.session.userId === existing.id && !isActive) {
      return NextResponse.json(
        { error: "You cannot deactivate your own account while signed in." },
        { status: 400 }
      );
    }

    if (targetIsSuperAdmin && !isActive) {
      return NextResponse.json(
        { error: "Primary Super Admin accounts cannot be deactivated." },
        { status: 400 }
      );
    }

    if (email !== existing.email) {
      const duplicateEmail = await prisma.user.findFirst({
        where: { email, deletedAt: null },
        select: { id: true },
      });
      if (duplicateEmail) {
        return NextResponse.json(
          { error: "Another account with this email address already exists." },
          { status: 409 }
        );
      }
    }

    const roleMode: TeamRoleMode | null =
      body.roleMode === "default" ||
      body.roleMode === "existing" ||
      body.roleMode === "create"
        ? body.roleMode
        : null;

    if (targetIsSuperAdmin && roleMode) {
      return NextResponse.json(
        { error: "Super Admin full access role cannot be downgraded." },
        { status: 400 }
      );
    }

    const roleCheck = await validateTeamRoleAssignment({
      roleMode: targetIsSuperAdmin ? null : roleMode,
      roleId: body.roleId,
      newRole: body.newRole,
      actor: auth.session,
    });
    if (!roleCheck.valid) {
      return NextResponse.json(
        { error: roleCheck.error },
        { status: roleCheck.status }
      );
    }

    const hashedPassword = password ? await bcrypt.hash(password, 10) : undefined;

    const updated = await prisma.$transaction(async (tx) => {
      const resolvedRoleId = await resolveRoleIdForTransaction(
        tx,
        roleCheck.plan
      );

      return tx.user.update({
        where: { id: existing.id },
        data: {
          name,
          email,
          ...(hashedPassword ? { password: hashedPassword } : {}),
          isActive,
          ...(resolvedRoleId !== undefined ? { roleId: resolvedRoleId } : {}),
          ...(roleCheck.plan.directPermissions !== undefined
            ? { permissions: roleCheck.plan.directPermissions }
            : {}),
        },
        select: TEAM_MEMBER_SELECT,
      });
    });

    const formatted = formatTeamMemberRecord(updated);
    const existingRoleName =
      resolveRoleDisplayName({
        role: existing.role,
        roleId: existing.roleId,
        assignedRoleName: existing.assignedRole?.name,
      }) ?? "Dashboard Only";

    const changes = buildAuditChanges(
      {
        name: existing.name,
        email: existing.email,
        isActive: existing.isActive,
        roleName: existingRoleName,
      },
      {
        name: formatted.name,
        email: formatted.email,
        isActive: formatted.isActive,
        roleName: formatted.roleName,
      },
      ["name", "email", "isActive", "roleName"]
    );

    await recordActivity({
      req,
      actor: toAuditActor(auth.session),
      action: "team_member.updated",
      category: "team",
      entityType: "User",
      entityId: formatted.id,
      entityLabel: formatted.email,
      summary: `${auth.session.name} updated team member ${formatted.name} (${formatted.roleName}).`,
      metadata: {
        roleName: formatted.roleName,
        passwordChanged: Boolean(hashedPassword),
        changes,
      },
      notification: {
        type: "info",
        title: "Team Member Updated",
        message: `${formatted.name} (${formatted.roleName}) was updated by ${auth.session.name}.`,
        href: `/admin/team?tab=members&openMember=${encodeURIComponent(formatted.id)}`,
        requiredPermission: PERMISSIONS.TEAM_READ,
      },
    });

    return NextResponse.json({
      success: true,
      member: formatted,
      message: `${formatted.name} updated successfully.`,
    });
  } catch (error: unknown) {
    console.error("[Admin Team PATCH Error]", error);
    return NextResponse.json(
      { error: getErrorMessage(error, "Failed to update team member.") },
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
    const memberId = id.trim();
    if (!memberId) {
      return NextResponse.json(
        { error: "Team member ID is required." },
        { status: 400 }
      );
    }

    const existing = await prisma.user.findFirst({
      where: { id: memberId, deletedAt: null },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        roleId: true,
      },
    });

    if (!existing || (existing.role !== "admin" && existing.role !== "staff")) {
      return NextResponse.json(
        { error: "Team member not found." },
        { status: 404 }
      );
    }

    if (auth.session.userId === existing.id) {
      return NextResponse.json(
        { error: "You cannot delete your own account." },
        { status: 400 }
      );
    }

    if (isSuperAdminUser(existing)) {
      return NextResponse.json(
        { error: "Primary Super Admin accounts cannot be deleted." },
        { status: 403 }
      );
    }

    await prisma.user.update({
      where: { id: existing.id },
      data: {
        deletedAt: new Date(),
        isActive: false,
        roleId: null,
        email: buildSoftDeletedKey(existing.email, existing.id),
      },
    });

    await recordActivity({
      req,
      actor: toAuditActor(auth.session),
      action: "team_member.deleted",
      category: "team",
      entityType: "User",
      entityId: existing.id,
      entityLabel: existing.email,
      status: "warning",
      summary: `${auth.session.name} removed team member ${existing.name} (${existing.email}).`,
      notification: {
        type: "warning",
        title: "Team Member Removed",
        message: `${existing.name} (${existing.email}) was removed by ${auth.session.name}.`,
        href: "/admin/team",
        requiredPermission: PERMISSIONS.TEAM_READ,
      },
    });

    return NextResponse.json({
      success: true,
      message: `${existing.name} removed from admin team.`,
    });
  } catch (error: unknown) {
    console.error("[Admin Team DELETE Error]", error);
    return NextResponse.json(
      { error: getErrorMessage(error, "Failed to delete team member.") },
      { status: 500 }
    );
  }
}
