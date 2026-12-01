import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/prisma";
import { recordAuditLog } from "@/lib/audit";
import { issueEmailOtp } from "@/lib/email-otp";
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
      select: { id: true },
    });

    if (existing) {
      return NextResponse.json(
        { error: "An account with this email already exists." },
        { status: 409 }
      );
    }

    const hashedPassword = await bcrypt.hash(password, 10);
    const otpResult = await issueEmailOtp({
      email: normalizedEmail,
      purpose: "register",
      recipientName: name,
      payload: {
        name,
        passwordHash: hashedPassword,
      },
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
      actor: { name, email: normalizedEmail, role: "guest" },
      action: "auth.register_otp_sent",
      category: "auth",
      entityType: "User",
      entityLabel: normalizedEmail,
      status: "success",
      summary: `Verification OTP sent to ${normalizedEmail} to complete account registration.`,
    });

    return NextResponse.json(
      {
        success: true,
        requiresVerification: true,
        email: normalizedEmail,
        expiresInSeconds: otpResult.expiresInSeconds,
        cooldownSeconds: otpResult.cooldownSeconds,
        ...(otpResult.devOtp ? { devOtp: otpResult.devOtp } : {}),
        message: `We sent a 6-digit verification code to ${normalizedEmail}.`,
      },
      { status: 202 }
    );
  } catch (error: unknown) {
    console.error("[Register Error]", error);
    return NextResponse.json(
      { error: getErrorMessage(error, "Failed to initiate registration.") },
      { status: 500 }
    );
  }
}
