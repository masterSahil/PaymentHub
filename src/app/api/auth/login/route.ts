import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import bcrypt from "bcryptjs";
import {
  claimGuestOrdersForUser,
  clearAuthCookie,
  setAuthCookie,
  signToken,
} from "@/lib/auth";
import { recordActivity } from "@/lib/activity";
import { recordAuditLog } from "@/lib/audit";
import { issueEmailOtp } from "@/lib/email-otp";
import {
  ACCOUNT_DEACTIVATED_CODE,
  ACCOUNT_DEACTIVATED_MESSAGE,
} from "@/lib/constants";
import {
  isAdminPortalUser,
  PERMISSIONS,
  resolveEffectivePermissions,
  resolveRoleDisplayName,
} from "@/lib/permissions";
import { getErrorMessage } from "@/lib/utils";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const email = typeof body?.email === "string" ? body.email : "";
    const password = typeof body?.password === "string" ? body.password : "";

    if (!email.trim() || !password) {
      return NextResponse.json(
        { error: "Email and password are required." },
        { status: 400 }
      );
    }

    const normalizedEmail = email.toLowerCase().trim();
    const user = await prisma.user.findFirst({
      where: { email: normalizedEmail, deletedAt: null },
      include: {
        assignedRole: {
          select: { id: true, name: true, permissions: true, deletedAt: true },
        },
      },
    });

    if (!user || !user.password) {
      await recordAuditLog({
        req,
        actor: { email: normalizedEmail },
        action: "auth.login_failed",
        category: "auth",
        entityType: "User",
        entityLabel: normalizedEmail,
        status: "failure",
        summary: `Failed login attempt for unknown email ${normalizedEmail}.`,
      });
      return NextResponse.json(
        { error: "Invalid email or password." },
        { status: 401 }
      );
    }

    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      await recordAuditLog({
        req,
        actor: {
          id: user.id,
          name: user.name,
          email: user.email,
          role: user.role,
        },
        action: "auth.login_failed",
        category: "auth",
        entityType: "User",
        entityId: user.id,
        entityLabel: user.email,
        status: "failure",
        summary: `Failed login attempt (invalid password) for ${user.email}.`,
      });
      return NextResponse.json(
        { error: "Invalid email or password." },
        { status: 401 }
      );
    }

    if (!user.isActive) {
      await recordActivity({
        req,
        actor: {
          id: user.id,
          name: user.name,
          email: user.email,
          role: user.role,
        },
        action: "auth.login_blocked",
        category: "auth",
        entityType: "User",
        entityId: user.id,
        entityLabel: user.email,
        status: "warning",
        summary: `Blocked login attempt for deactivated account ${user.name} (${user.email}).`,
        notification: {
          type: "warning",
          title: "Blocked Deactivated Login",
          message: `${user.name} (${user.email}) attempted to sign in while deactivated.`,
          href:
            user.role === "user"
              ? `/admin/users?open=${encodeURIComponent(user.id)}`
              : `/admin/team?tab=members&openMember=${encodeURIComponent(user.id)}`,
          requiredPermission:
            user.role === "user"
              ? PERMISSIONS.USERS_READ
              : PERMISSIONS.TEAM_READ,
        },
      });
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

    if (!user.emailVerifiedAt) {
      const otpResult = await issueEmailOtp({
        email: user.email,
        purpose: "verify_email",
        recipientName: user.name,
      });

      if (!otpResult.ok) {
        return NextResponse.json(
          {
            error: otpResult.error,
            code: otpResult.code,
            ...(otpResult.retryAfterSeconds !== undefined
              ? { retryAfterSeconds: otpResult.retryAfterSeconds }
              : {}),
          },
          { status: otpResult.status }
        );
      }

      await recordAuditLog({
        req,
        actor: {
          id: user.id,
          name: user.name,
          email: user.email,
          role: user.role,
        },
        action: "auth.login_verification_required",
        category: "auth",
        entityType: "User",
        entityId: user.id,
        entityLabel: user.email,
        status: "warning",
        summary: `Email verification OTP sent to unverified account ${user.email} during sign-in.`,
      });

      const response = NextResponse.json(
        {
          error:
            "Please verify your email address with the 6-digit code sent to your inbox.",
          code: "EMAIL_VERIFICATION_REQUIRED",
          requiresVerification: true,
          email: user.email,
          expiresInSeconds: otpResult.expiresInSeconds,
          cooldownSeconds: otpResult.cooldownSeconds,
          ...(otpResult.devOtp ? { devOtp: otpResult.devOtp } : {}),
        },
        { status: 403 }
      );
      clearAuthCookie(response);
      return response;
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
      action: isAdminActor ? "auth.admin_login" : "auth.login",
      category: "auth",
      entityType: "User",
      entityId: user.id,
      entityLabel: user.email,
      status: "success",
      summary: `${isAdminActor ? "Admin" : "User"} ${user.name} (${user.email}) signed in${
        claimedGuestOrders > 0
          ? ` and claimed ${claimedGuestOrders} guest order(s)`
          : ""
      }.`,
      metadata: {
        role: user.role,
        roleName,
        ...(claimedGuestOrders > 0 ? { claimedGuestOrders } : {}),
      },
      notification: {
        type: "info",
        title: isAdminActor ? "Admin Signed In" : "User Signed In",
        message: `${user.name} (${user.email}) signed in.`,
        href: "/admin/audit-logs",
        requiredPermission: PERMISSIONS.AUDIT_LOGS_READ,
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
    console.error("[Login Error]", error);
    return NextResponse.json(
      { error: getErrorMessage(error, "Login failed.") },
      { status: 500 }
    );
  }
}
