import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  claimGuestOrdersForUser,
  setAuthCookie,
  signToken,
} from "@/lib/auth";
import { recordActivity } from "@/lib/activity";
import { verifyEmailOtp } from "@/lib/email-otp";
import { PERMISSIONS } from "@/lib/permissions";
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

    const existing = await prisma.user.findFirst({
      where: { email: normalizedEmail, deletedAt: null },
      select: { id: true },
    });
    if (existing) {
      return NextResponse.json(
        { error: "An account with this email already exists. Please sign in." },
        { status: 409 }
      );
    }

    const verification = await verifyEmailOtp({
      email: normalizedEmail,
      purpose: "register",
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

    const payload =
      verification.payload && typeof verification.payload === "object"
        ? (verification.payload as { name?: unknown; passwordHash?: unknown })
        : null;

    const name = typeof payload?.name === "string" ? payload.name.trim() : "";
    const passwordHash =
      typeof payload?.passwordHash === "string" ? payload.passwordHash : "";

    if (name.length < 2 || !passwordHash) {
      return NextResponse.json(
        {
          error:
            "Pending registration details expired. Please submit the registration form again.",
        },
        { status: 400 }
      );
    }

    const newUser = await prisma.user.create({
      data: {
        name,
        email: normalizedEmail,
        password: passwordHash,
        role: "user",
        emailVerifiedAt: new Date(),
      },
    });

    const token = signToken({
      userId: newUser.id,
      email: newUser.email,
      name: newUser.name,
      role: newUser.role,
    });

    const claimedGuestOrders = await claimGuestOrdersForUser(
      newUser.id,
      newUser.email,
      { emailVerified: true }
    );

    await recordActivity({
      req,
      actor: {
        id: newUser.id,
        name: newUser.name,
        email: newUser.email,
        role: newUser.role,
      },
      action: "user.registered",
      category: "user",
      entityType: "User",
      entityId: newUser.id,
      entityLabel: newUser.email,
      summary: `New verified customer ${newUser.name} (${newUser.email}) registered${
        claimedGuestOrders > 0
          ? ` and claimed ${claimedGuestOrders} guest order(s)`
          : ""
      }.`,
      metadata: {
        ...(claimedGuestOrders > 0 ? { claimedGuestOrders } : {}),
      },
      notification: {
        type: "success",
        title: "New User Registered",
        message: `${newUser.name} (${newUser.email}) verified their email and created an account.`,
        href: `/admin/users?open=${encodeURIComponent(newUser.id)}`,
        requiredPermission: PERMISSIONS.USERS_READ,
      },
      customerNotification: {
        targetUserId: newUser.id,
        type: "success",
        title: "Welcome to PaymentHub",
        message:
          claimedGuestOrders > 0
            ? `Your account is verified and ${claimedGuestOrders} previous guest receipt${
                claimedGuestOrders === 1 ? " has" : "s have"
              } been linked to My Receipts.`
            : "Your email is verified and your account is ready. Explore products or view your receipts anytime.",
        href: claimedGuestOrders > 0 ? "/my-orders" : "/#products",
      },
    });

    const response = NextResponse.json({
      success: true,
      claimedGuestOrders,
      user: {
        id: newUser.id,
        _id: newUser.id,
        name: newUser.name,
        email: newUser.email,
        role: newUser.role,
        permissions: [],
      },
    });

    setAuthCookie(response, token);

    return response;
  } catch (error: unknown) {
    console.error("[Register Verify Error]", error);
    return NextResponse.json(
      { error: getErrorMessage(error, "Failed to verify registration.") },
      { status: 500 }
    );
  }
}

