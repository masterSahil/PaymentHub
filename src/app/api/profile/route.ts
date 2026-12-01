import { NextRequest, NextResponse } from "next/server";
import {
  clearAuthCookie,
  getCurrentUser,
  setAuthCookie,
  signToken,
} from "@/lib/auth";
import { recordActivity, toAuditActor } from "@/lib/activity";
import { isAdminPortalUser, PERMISSIONS } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { buildSoftDeletedKey, getErrorMessage } from "@/lib/utils";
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

export async function DELETE(req: NextRequest) {
  try {
    const session = await getCurrentUser();
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    if (isAdminPortalUser(session)) {
      return NextResponse.json(
        { error: "Administrator accounts cannot be deleted from customer settings." },
        { status: 403 }
      );
    }

    const body = (await req.json().catch(() => ({}))) as {
      password?: unknown;
    };
    const password = typeof body?.password === "string" ? body.password : "";

    if (!password) {
      return NextResponse.json(
        { error: "Please enter your current password to confirm account deletion." },
        { status: 400 }
      );
    }

    const user = await prisma.user.findFirst({
      where: { id: session.userId, deletedAt: null },
      select: {
        id: true,
        name: true,
        email: true,
        password: true,
        role: true,
        roleId: true,
        permissions: true,
      },
    });

    if (!user) {
      const response = NextResponse.json(
        { error: "Account not found." },
        { status: 404 }
      );
      clearAuthCookie(response);
      return response;
    }

    if (
      user.role !== "user" ||
      isAdminPortalUser({
        role: user.role,
        roleId: user.roleId,
        permissions: user.permissions,
      })
    ) {
      return NextResponse.json(
        { error: "Administrator accounts cannot be deleted from customer settings." },
        { status: 403 }
      );
    }

    const isMatch = await bcrypt.compare(password, user.password || "");
    if (!isMatch) {
      return NextResponse.json(
        { error: "Incorrect password. Please try again." },
        { status: 400 }
      );
    }

    const deleted = await prisma.$transaction(async (tx) => {
      const result = await tx.user.updateMany({
        where: { id: user.id, deletedAt: null },
        data: {
          deletedAt: new Date(),
          isActive: false,
          password: "",
          roleId: null,
          permissions: [],
          email: buildSoftDeletedKey(user.email, user.id),
        },
      });

      if (result.count === 0) {
        return false;
      }

      await tx.notificationRead.deleteMany({
        where: { userId: user.id },
      });
      await tx.notification.deleteMany({
        where: { audience: "user", targetUserId: user.id },
      });

      return true;
    });

    if (!deleted) {
      const response = NextResponse.json(
        { error: "Account not found." },
        { status: 404 }
      );
      clearAuthCookie(response);
      return response;
    }

    await recordActivity({
      req,
      actor: toAuditActor(session),
      action: "user.deleted",
      category: "user",
      entityType: "User",
      entityId: user.id,
      entityLabel: user.email,
      status: "warning",
      summary: `${user.name} (${user.email}) permanently deleted their customer account.`,
      notification: {
        type: "warning",
        title: "Customer Account Deleted",
        message: `${user.name} (${user.email}) deleted their account.`,
        href: "/admin/users",
        requiredPermission: PERMISSIONS.USERS_READ,
      },
    });

    const response = NextResponse.json({
      success: true,
      message: "Your account has been permanently deleted.",
    });
    clearAuthCookie(response);
    return response;
  } catch (error: unknown) {
    console.error("[Profile Delete Error]", error);
    return NextResponse.json(
      { error: getErrorMessage(error, "Failed to delete account.") },
      { status: 500 }
    );
  }
}
