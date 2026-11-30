import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import bcrypt from "bcryptjs";
import {
  claimGuestOrdersForUser,
  setAuthCookie,
  signToken,
} from "@/lib/auth";
import { recordActivity } from "@/lib/activity";
import { PERMISSIONS } from "@/lib/permissions";
import { getErrorMessage, isValidEmail } from "@/lib/utils";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const name = typeof body?.name === "string" ? body.name.trim() : "";
    const email = typeof body?.email === "string" ? body.email : "";
    const password = typeof body?.password === "string" ? body.password : "";

    if (!name || !email.trim() || !password) {
      return NextResponse.json(
        { error: "Please provide name, email, and password." },
        { status: 400 }
      );
    }

    if (name.length < 2) {
      return NextResponse.json(
        { error: "Please enter your full name (at least 2 characters)." },
        { status: 400 }
      );
    }

    const normalizedEmail = email.toLowerCase().trim();
    if (!isValidEmail(normalizedEmail)) {
      return NextResponse.json(
        { error: "Please enter a valid email address." },
        { status: 400 }
      );
    }

    if (password.length < 6) {
      return NextResponse.json(
        { error: "Password must be at least 6 characters long." },
        { status: 400 }
      );
    }

    const existing = await prisma.user.findFirst({
      where: { email: normalizedEmail, deletedAt: null },
    });

    if (existing) {
      return NextResponse.json(
        { error: "An account with this email already exists." },
        { status: 409 }
      );
    }

    const hashedPassword = await bcrypt.hash(password, 10);
    const newUser = await prisma.user.create({
      data: {
        name,
        email: normalizedEmail,
        password: hashedPassword,
        role: "user",
      },
    });

    const token = signToken({
      userId: newUser.id,
      email: newUser.email,
      name: newUser.name,
      role: newUser.role,
    });

    await claimGuestOrdersForUser(newUser.id, newUser.email);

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
      summary: `New customer ${newUser.name} (${newUser.email}) registered.`,
      notification: {
        type: "success",
        title: "New User Registered",
        message: `${newUser.name} (${newUser.email}) created a new account.`,
        href: `/admin/users?open=${encodeURIComponent(newUser.id)}`,
        requiredPermission: PERMISSIONS.USERS_READ,
      },
      customerNotification: {
        targetUserId: newUser.id,
        type: "success",
        title: "Welcome to PaymentHub",
        message: "Your account is ready. Explore products or view your receipts anytime.",
        href: "/#products",
      },
    });

    const response = NextResponse.json({
      success: true,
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
    console.error("[Register Error]", error);
    return NextResponse.json(
      { error: getErrorMessage(error, "Failed to register user.") },
      { status: 500 }
    );
  }
}
