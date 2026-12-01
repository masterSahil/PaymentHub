import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  getLatestPendingRegistrationPayload,
  issueEmailOtp,
} from "@/lib/email-otp";
import type { OtpEmailPurpose } from "@/lib/email";
import { getErrorMessage, isValidEmail } from "@/lib/utils";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const email = typeof body?.email === "string" ? body.email : "";
    const rawPurpose = body?.purpose;

    const purpose: OtpEmailPurpose | null =
      rawPurpose === "register" || rawPurpose === "verify_email"
        ? rawPurpose
        : null;

    if (!purpose) {
      return NextResponse.json(
        { error: "Invalid verification purpose." },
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

    if (purpose === "register") {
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

      const pendingPayload =
        await getLatestPendingRegistrationPayload(normalizedEmail);
      if (!pendingPayload) {
        return NextResponse.json(
          {
            error:
              "Your signup session expired. Please submit the registration form again.",
          },
          { status: 400 }
        );
      }

      const otpResult = await issueEmailOtp({
        email: normalizedEmail,
        purpose: "register",
        recipientName: pendingPayload.name,
        payload: pendingPayload,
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

      return NextResponse.json({
        success: true,
        expiresInSeconds: otpResult.expiresInSeconds,
        cooldownSeconds: otpResult.cooldownSeconds,
        ...(otpResult.devOtp ? { devOtp: otpResult.devOtp } : {}),
        message: `A new verification code has been sent to ${normalizedEmail}.`,
      });
    }

    // purpose === "verify_email"
    const user = await prisma.user.findFirst({
      where: { email: normalizedEmail, deletedAt: null },
      select: {
        id: true,
        name: true,
        email: true,
        isActive: true,
        emailVerifiedAt: true,
      },
    });

    if (!user || !user.isActive || user.emailVerifiedAt) {
      return NextResponse.json(
        { error: "Unable to resend verification code for this account." },
        { status: 400 }
      );
    }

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

    return NextResponse.json({
      success: true,
      expiresInSeconds: otpResult.expiresInSeconds,
      cooldownSeconds: otpResult.cooldownSeconds,
      ...(otpResult.devOtp ? { devOtp: otpResult.devOtp } : {}),
      message: `A new verification code has been sent to ${user.email}.`,
    });
  } catch (error: unknown) {
    console.error("[Resend OTP Error]", error);
    return NextResponse.json(
      { error: getErrorMessage(error, "Failed to resend verification code.") },
      { status: 500 }
    );
  }
}

