import crypto from "crypto";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import {
  sendVerificationOtpEmail,
  type OtpEmailPurpose,
} from "@/lib/email";

export const OTP_TTL_MINUTES = 10;
export const OTP_TTL_SECONDS = OTP_TTL_MINUTES * 60;
export const RESEND_COOLDOWN_SECONDS = 60;
export const OTP_RATE_WINDOW_MINUTES = 15;
export const MAX_OTP_REQUESTS_PER_WINDOW = 5;
export const OTP_MAX_ATTEMPTS = 5;

const SIX_DIGIT_OTP_RE = /^\d{6}$/;

export interface PendingRegistrationPayload {
  name: string;
  passwordHash: string;
}

function getOtpSecret(): string {
  const secret = process.env.JWT_SECRET?.trim();
  if (!secret) {
    throw new Error("JWT_SECRET environment variable must be configured.");
  }
  return secret;
}

function hashOtp(email: string, purpose: OtpEmailPurpose, otp: string): string {
  return crypto
    .createHmac("sha256", getOtpSecret())
    .update(`${purpose}:${email.toLowerCase().trim()}:${otp}`)
    .digest("hex");
}

function verifyOtpDigest(
  email: string,
  purpose: OtpEmailPurpose,
  otp: string,
  storedHash: string
): boolean {
  const candidate = hashOtp(email, purpose, otp);
  const a = Buffer.from(candidate, "hex");
  const b = Buffer.from(storedHash, "hex");
  if (a.length === 0 || a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export type IssueOtpResult =
  | {
      ok: true;
      expiresInSeconds: number;
      cooldownSeconds: number;
      devOtp?: string;
    }
  | {
      ok: false;
      status: number;
      code: "OTP_COOLDOWN" | "OTP_RATE_LIMITED" | "EMAIL_DELIVERY_FAILED";
      error: string;
      retryAfterSeconds?: number;
    };

/**
 * Generates, hashes, and persists a single-use 6-digit OTP with rate limiting
 * and resend cooldowns, then dispatches the verification email.
 */
export async function issueEmailOtp(input: {
  email: string;
  purpose: OtpEmailPurpose;
  recipientName?: string;
  payload?: PendingRegistrationPayload | null;
}): Promise<IssueOtpResult> {
  const normalizedEmail = input.email.toLowerCase().trim();
  const now = new Date();
  const windowStart = new Date(
    now.getTime() - OTP_RATE_WINDOW_MINUTES * 60_000
  );
  const otp = crypto.randomInt(100_000, 1_000_000).toString();
  const otpHash = hashOtp(normalizedEmail, input.purpose, otp);
  const expiresAt = new Date(now.getTime() + OTP_TTL_SECONDS * 1000);

  const txResult = await prisma.$transaction(async (tx) => {
    // Serialize issuance per (email, purpose) window
    const recentRecords = await tx.emailVerificationOtp.findMany({
      where: {
        email: normalizedEmail,
        purpose: input.purpose,
        createdAt: { gte: windowStart },
      },
      orderBy: { createdAt: "desc" },
      select: { id: true, createdAt: true, consumedAt: true },
    });

    if (recentRecords.length >= MAX_OTP_REQUESTS_PER_WINDOW) {
      return {
        ok: false as const,
        status: 429,
        code: "OTP_RATE_LIMITED" as const,
        error: `Too many verification codes requested. Please wait ${OTP_RATE_WINDOW_MINUTES} minutes and try again.`,
      };
    }

    const latest = recentRecords[0];
    if (latest && !latest.consumedAt) {
      const elapsedSeconds = Math.floor(
        (now.getTime() - latest.createdAt.getTime()) / 1000
      );
      if (elapsedSeconds < RESEND_COOLDOWN_SECONDS) {
        const retryAfterSeconds = RESEND_COOLDOWN_SECONDS - elapsedSeconds;
        return {
          ok: false as const,
          status: 429,
          code: "OTP_COOLDOWN" as const,
          retryAfterSeconds,
          error: `Please wait ${retryAfterSeconds}s before requesting another verification code.`,
        };
      }
    }

    // Invalidate any prior unconsumed OTPs for this (email, purpose)
    await tx.emailVerificationOtp.updateMany({
      where: {
        email: normalizedEmail,
        purpose: input.purpose,
        consumedAt: null,
      },
      data: { consumedAt: now },
    });

    const created = await tx.emailVerificationOtp.create({
      data: {
        email: normalizedEmail,
        purpose: input.purpose,
        otpHash,
        payload: input.payload
          ? (input.payload as unknown as Prisma.InputJsonValue)
          : Prisma.JsonNull,
        maxAttempts: OTP_MAX_ATTEMPTS,
        expiresAt,
      },
      select: { id: true },
    });

    return { ok: true as const, otpId: created.id };
  });

  if (!txResult.ok) {
    return txResult;
  }

  try {
    const emailRes = await sendVerificationOtpEmail({
      to: normalizedEmail,
      otp,
      purpose: input.purpose,
      recipientName: input.recipientName,
      expiresInMinutes: OTP_TTL_MINUTES,
    });

    return {
      ok: true,
      expiresInSeconds: OTP_TTL_SECONDS,
      cooldownSeconds: RESEND_COOLDOWN_SECONDS,
      ...(emailRes.devOtp ? { devOtp: emailRes.devOtp } : {}),
    };
  } catch (err) {
    // Roll back unconsumed state if email provider fails so the user isn't cooldown-blocked
    await prisma.emailVerificationOtp
      .delete({ where: { id: txResult.otpId } })
      .catch(() => {});

    return {
      ok: false,
      status: 503,
      code: "EMAIL_DELIVERY_FAILED",
      error:
        err instanceof Error
          ? err.message
          : "Unable to send verification email right now.",
    };
  }
}

export type VerifyOtpResult =
  | {
      ok: true;
      payload: unknown;
    }
  | {
      ok: false;
      status: number;
      code:
        | "OTP_FORMAT_INVALID"
        | "OTP_NOT_FOUND"
        | "OTP_EXPIRED"
        | "OTP_LOCKED"
        | "OTP_INVALID";
      error: string;
      remainingAttempts?: number;
    };

interface LockedOtpRow {
  id: string;
  otpHash: string;
  payload: unknown;
  attempts: number;
  maxAttempts: number;
  expiresAt: Date;
}

/**
 * Atomically verifies and consumes an active 6-digit OTP using row-level locking
 * and constant-time HMAC comparison to prevent brute-force and race conditions.
 */
export async function verifyEmailOtp(input: {
  email: string;
  purpose: OtpEmailPurpose;
  otp: string;
}): Promise<VerifyOtpResult> {
  const normalizedEmail = input.email.toLowerCase().trim();
  const cleanOtp = input.otp.trim();

  if (!SIX_DIGIT_OTP_RE.test(cleanOtp)) {
    return {
      ok: false,
      status: 400,
      code: "OTP_FORMAT_INVALID",
      error: "Please enter the 6-digit verification code sent to your email.",
    };
  }

  const now = new Date();

  return prisma.$transaction(async (tx) => {
    const rows = await tx.$queryRaw<LockedOtpRow[]>`
      SELECT id, "otpHash", payload, attempts, "maxAttempts", "expiresAt"
      FROM "email_verification_otps"
      WHERE email = ${normalizedEmail}
        AND purpose = ${input.purpose}
        AND "consumedAt" IS NULL
      ORDER BY "createdAt" DESC
      LIMIT 1
      FOR UPDATE
    `;

    const record = rows[0];
    if (!record) {
      return {
        ok: false,
        status: 400,
        code: "OTP_NOT_FOUND",
        error: "No active verification code found. Please request a new code.",
      };
    }

    if (new Date(record.expiresAt).getTime() < now.getTime()) {
      await tx.emailVerificationOtp.update({
        where: { id: record.id },
        data: { consumedAt: now },
      });
      return {
        ok: false,
        status: 400,
        code: "OTP_EXPIRED",
        error: "Verification code has expired. Please request a new code.",
      };
    }

    if (record.attempts >= record.maxAttempts) {
      await tx.emailVerificationOtp.update({
        where: { id: record.id },
        data: { consumedAt: now },
      });
      return {
        ok: false,
        status: 429,
        code: "OTP_LOCKED",
        error:
          "Too many incorrect attempts. Please request a new verification code.",
      };
    }

    const matches = verifyOtpDigest(
      normalizedEmail,
      input.purpose,
      cleanOtp,
      record.otpHash
    );

    if (!matches) {
      const nextAttempts = record.attempts + 1;
      const lockedOut = nextAttempts >= record.maxAttempts;
      await tx.emailVerificationOtp.update({
        where: { id: record.id },
        data: {
          attempts: nextAttempts,
          ...(lockedOut ? { consumedAt: now } : {}),
        },
      });

      const remainingAttempts = Math.max(0, record.maxAttempts - nextAttempts);
      return {
        ok: false,
        status: lockedOut ? 429 : 400,
        code: lockedOut ? "OTP_LOCKED" : "OTP_INVALID",
        remainingAttempts,
        error: lockedOut
          ? "Too many incorrect attempts. Please request a new verification code."
          : `Invalid verification code. ${remainingAttempts} attempt${
              remainingAttempts === 1 ? "" : "s"
            } remaining.`,
      };
    }

    await tx.emailVerificationOtp.update({
      where: { id: record.id },
      data: { consumedAt: now },
    });

    return {
      ok: true,
      payload: record.payload,
    };
  });
}

/** Retrieves the latest pending registration payload when resending a signup OTP. */
export async function getLatestPendingRegistrationPayload(
  email: string
): Promise<PendingRegistrationPayload | null> {
  const normalizedEmail = email.toLowerCase().trim();
  const latest = await prisma.emailVerificationOtp.findFirst({
    where: {
      email: normalizedEmail,
      purpose: "register",
    },
    orderBy: { createdAt: "desc" },
    select: { payload: true, createdAt: true },
  });

  if (!latest?.payload || typeof latest.payload !== "object") {
    return null;
  }

  // Only reuse pending signup payload within the active signup session (30 minutes)
  if (Date.now() - latest.createdAt.getTime() > 30 * 60_000) {
    return null;
  }

  const rec = latest.payload as { name?: unknown; passwordHash?: unknown };
  if (
    typeof rec.name === "string" &&
    rec.name.trim().length >= 2 &&
    typeof rec.passwordHash === "string" &&
    rec.passwordHash.length > 0
  ) {
    return {
      name: rec.name.trim(),
      passwordHash: rec.passwordHash,
    };
  }

  return null;
}

