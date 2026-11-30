import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser, setAuthCookie, signToken } from "@/lib/auth";
import { recordActivity, toAuditActor } from "@/lib/activity";
import { PERMISSIONS } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { getErrorMessage } from "@/lib/utils";
import bcrypt from "bcryptjs";

export async function PUT(req: NextRequest) {
  try {
    const session = await getCurrentUser();
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await req.json();
    const name = typeof body?.name === "string" ? body.name.trim() : undefined;
    const currentPassword =
      typeof body?.currentPassword === "string" ? body.currentPassword : "";
    const newPassword =
      typeof body?.newPassword === "string" ? body.newPassword : "";

    const user = await prisma.user.findFirst({
      where: { id: session.userId, deletedAt: null },
    });

    if (!user) {
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }

    const updateData: { name?: string; password?: string } = {};

    // 1. Update Name/Username if provided
    if (name !== undefined) {
      if (name.length < 2) {
        return NextResponse.json(
          { error: "Name must be at least 2 characters long." },
          { status: 400 }
        );
      }
      updateData.name = name;
    }

    // 2. Update Password if provided
    if (newPassword) {
      if (!currentPassword) {
        return NextResponse.json(
          { error: "Current password is required to set a new password." },
          { status: 400 }
        );
      }

      const isMatch = await bcrypt.compare(currentPassword, user.password || "");
      if (!isMatch) {
        return NextResponse.json(
          { error: "Incorrect current password." },
          { status: 400 }
        );
      }

      if (newPassword.length < 6) {
        return NextResponse.json(
          { error: "New password must be at least 6 characters long." },
          { status: 400 }
        );
      }

      updateData.password = await bcrypt.hash(newPassword, 10);
    }

    const updatedUser =
      Object.keys(updateData).length > 0
        ? await prisma.user.update({
            where: { id: session.userId },
            data: updateData,
          })
        : user;

    const nameChanged = Boolean(
      updateData.name && updateData.name !== user.name
    );
    const passwordChanged = Boolean(updateData.password);

    if (nameChanged || passwordChanged) {
      const changeLabel = [
        nameChanged ? "display name" : null,
        passwordChanged ? "password" : null,
      ]
        .filter(Boolean)
        .join(" and ");

      await recordActivity({
        req,
        actor: toAuditActor({
          ...session,
          name: updatedUser.name,
        }),
        action: "profile.updated",
        category: "user",
        entityType: "User",
        entityId: updatedUser.id,
        entityLabel: updatedUser.email,
        summary: `${updatedUser.name} (${updatedUser.email}) updated their ${changeLabel}.`,
        metadata: {
          nameChanged,
          passwordChanged,
          ...(nameChanged ? { name: { from: user.name, to: updatedUser.name } } : {}),
        },
        notification: {
          type: "info",
          title: "Profile Updated",
          message: `${updatedUser.name} updated their ${changeLabel}.`,
          href:
            updatedUser.role === "user"
              ? `/admin/users?open=${encodeURIComponent(updatedUser.id)}`
              : `/admin/team?tab=members&openMember=${encodeURIComponent(updatedUser.id)}`,
          requiredPermission:
            updatedUser.role === "user"
              ? PERMISSIONS.USERS_READ
              : PERMISSIONS.TEAM_READ,
        },
        customerNotification:
          updatedUser.role === "user"
            ? {
                targetUserId: updatedUser.id,
                type: "info",
                title: "Account Updated",
                message: `Your ${changeLabel} was updated successfully.`,
                href: "/profile",
              }
            : false,
      });
    }

    // Re-issue updated token
    const token = signToken({
      userId: updatedUser.id,
      email: updatedUser.email,
      name: updatedUser.name,
      role: updatedUser.role,
      roleId: session.roleId,
      roleName: session.roleName,
    });

    const response = NextResponse.json({
      success: true,
      message: "Profile updated successfully.",
      user: {
        id: updatedUser.id,
        _id: updatedUser.id,
        name: updatedUser.name,
        email: updatedUser.email,
        role: updatedUser.role,
        roleId: session.roleId ?? null,
        roleName: session.roleName ?? null,
        permissions: session.permissions,
      },
    });

    setAuthCookie(response, token);

    return response;
  } catch (error: unknown) {
    console.error("[Profile Update Error]", error);
    return NextResponse.json(
      { error: getErrorMessage(error, "Failed to update profile.") },
      { status: 500 }
    );
  }
}
