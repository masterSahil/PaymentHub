import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  claimGuestOrdersForUser,
  clearAuthCookie,
  setAuthCookie,
  signToken,
} from "@/lib/auth";
import { recordActivity } from "@/lib/activity";
import {
  ACCOUNT_DEACTIVATED_CODE,
  ACCOUNT_DEACTIVATED_MESSAGE,
} from "@/lib/constants";
import { verifyEmailOtp } from "@/lib/email-otp";
import {
  isAdminPortalUser,
  PERMISSIONS,
  resolveEffectivePermissions,
  resolveRoleDisplayName,
} from "@/lib/permissions";
import { getErrorMessage, isValidEmail } from "@/lib/utils";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const email = typeof body?.email === "string" ? body.email : "";
    const otp = typeof body?.otp === "string" ? body.otp : "";

    const normalizedEmail = email.toLowerCase().trim();
    if (!isValidEmail(normalizedEmail)) {
      return NextResponse.json(
        { error: "Please enter a valid email address." },
        { status: 400 }
      );
    }

    const user = await prisma.user.findFirst({
      where: { email: normalizedEmail, deletedAt: null },
      include: {
        assignedRole: {
          select: { id: true, name: true, permissions: true, deletedAt: true },
        },
      },
    });

    if (!user) {
      return NextResponse.json(
        { error: "Account not found." },
        { status: 404 }
      );
    }

    if (!user.isActive) {
      const response = NextResponse.json(
        {
          error: ACCOUNT_DEACTIVATED_MESSAGE,
          code: ACCOUNT_DEACTIVATED_CODE,
        },
        { status: 403 }
      );
      clearAuthCookie(response);
      return response;
    }

    const verification = await verifyEmailOtp({
      email: normalizedEmail,
      purpose: "verify_email",
      otp,
    });

    if (!verification.ok) {
      return NextResponse.json(
        {
          error: verification.error,
          code: verification.code,
          ...(verification.remainingAttempts !== undefined
            ? { remainingAttempts: verification.remainingAttempts }
            : {}),
        },
        { status: verification.status }
      );
    }

    if (!user.emailVerifiedAt) {
      await prisma.user.update({
        where: { id: user.id },
        data: { emailVerifiedAt: new Date() },
      });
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
    const roleName = resolveRoleDisplayName({
      role: user.role,
      roleId: activeRole ? user.roleId : null,
      assignedRoleName: activeRole?.name,
    });

    const token = signToken({
      userId: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      roleId: activeRole ? user.roleId : null,
      roleName,
    });

    const claimedGuestOrders = await claimGuestOrdersForUser(
      user.id,
      user.email,
      { emailVerified: true }
    );

    const isAdminActor = isAdminPortalUser({
      role: user.role,
      roleId: user.roleId,
      permissions: effectivePermissions,
    });

    await recordActivity({
      req,
      actor: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
      },
      action: "auth.email_verified",
      category: "auth",
      entityType: "User",
      entityId: user.id,
      entityLabel: user.email,
      status: "success",
      summary: `${user.name} (${user.email}) verified their email and signed in${
        claimedGuestOrders > 0
          ? `, claiming ${claimedGuestOrders} guest order(s)`
          : ""
      }.`,
      metadata: {
        role: user.role,
        roleName,
        ...(claimedGuestOrders > 0 ? { claimedGuestOrders } : {}),
      },
      notification: {
        type: "info",
        title: "Account Email Verified",
        message: `${user.name} (${user.email}) verified their email address.`,
        href: isAdminActor ? "/admin/audit-logs" : `/admin/users?open=${encodeURIComponent(user.id)}`,
        requiredPermission: isAdminActor
          ? PERMISSIONS.AUDIT_LOGS_READ
          : PERMISSIONS.USERS_READ,
      },
    });

    const response = NextResponse.json({
      success: true,
      claimedGuestOrders,
      user: {
        id: user.id,
        _id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        roleId: user.roleId,
        roleName,
        permissions: effectivePermissions,
      },
    });

    setAuthCookie(response, token);

    return response;
  } catch (error: unknown) {
    console.error("[Verify Email Error]", error);
    return NextResponse.json(
      { error: getErrorMessage(error, "Failed to verify email.") },
      { status: 500 }
    );
  }
}

