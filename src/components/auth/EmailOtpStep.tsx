"use client";

import React, { useEffect, useState } from "react";
import { FormAlert, FormField, getInputClassName } from "@/components/ui/FormField";
import type { AuthUser } from "@/context/AuthContext";
import { getErrorMessage } from "@/lib/utils";
import { ArrowLeft, Loader2, MailCheck, RefreshCw, ShieldCheck } from "lucide-react";

interface EmailOtpStepProps {
  email: string;
  purpose: "register" | "verify_email";
  initialCooldownSeconds?: number;
  initialDevOtp?: string | null;
  onSuccess: (data: { user?: AuthUser; claimedGuestOrders?: number }) => void;
  onBack?: () => void;
  backLabel?: string;
}

export default function EmailOtpStep({
  email,
  purpose,
  initialCooldownSeconds = 60,
  initialDevOtp = null,
  onSuccess,
  onBack,
  backLabel = "Use a different email",
}: EmailOtpStepProps) {
  const [otp, setOtp] = useState("");
  const [otpError, setOtpError] = useState<string | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [resending, setResending] = useState(false);
  const [cooldown, setCooldown] = useState(initialCooldownSeconds);
  const [devOtp, setDevOtp] = useState<string | null>(initialDevOtp);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setInterval(() => {
      setCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldown]);

  const verifyEndpoint =
    purpose === "register"
      ? "/api/auth/register/verify"
      : "/api/auth/verify-email";

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfoMessage(null);

    const cleanOtp = otp.trim();
    if (!/^\d{6}$/.test(cleanOtp)) {
      setOtpError("Please enter the 6-digit code sent to your email.");
      return;
    }

    setOtpError(undefined);
    setSubmitting(true);
    try {
      const res = await fetch(verifyEndpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, otp: cleanOtp }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Verification failed.");
      }

      onSuccess({
        user: data.user,
        claimedGuestOrders: Number(data.claimedGuestOrders ?? 0),
      });
    } catch (err: unknown) {
      setError(getErrorMessage(err, "Invalid or expired verification code."));
    } finally {
      setSubmitting(false);
    }
  };

  const handleResend = async () => {
    if (cooldown > 0 || resending || submitting) return;
    setError(null);
    setInfoMessage(null);
    setResending(true);

    try {
      const res = await fetch("/api/auth/resend-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, purpose }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (typeof data.retryAfterSeconds === "number") {
          setCooldown(data.retryAfterSeconds);
        }
        throw new Error(data.error || "Could not resend verification code.");
      }

      setCooldown(Number(data.cooldownSeconds ?? 60));
      if (typeof data.devOtp === "string") {
        setDevOtp(data.devOtp);
      }
      setOtp("");
      setOtpError(undefined);
      setInfoMessage("A new 6-digit code has been sent to your email.");
    } catch (err: unknown) {
      setError(getErrorMessage(err, "Failed to resend verification code."));
    } finally {
      setResending(false);
    }
  };

  return (
    <div className="space-y-4 text-sm">
      <div className="p-3.5 rounded-xl bg-blue-50/70 border border-blue-200/80 flex items-start gap-3">
        <div className="w-8 h-8 rounded-lg bg-blue-600 text-white flex items-center justify-center shrink-0 mt-0.5">
          <MailCheck className="w-4 h-4" />
        </div>
        <div className="min-w-0">
          <div className="text-xs font-bold text-slate-900">
            Verify your email address
          </div>
          <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
            Enter the 6-digit code sent to{" "}
            <span className="font-semibold text-slate-900 break-all">{email}</span>.
            Verifying links any guest receipts placed with this email across all your devices.
          </p>
        </div>
      </div>

      {devOtp && (
        <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-center justify-between gap-2">
          <div>
            <span className="font-bold">Dev Mode Preview:</span> No{" "}
            <code>RESEND_API_KEY</code> set. Code:{" "}
            <span className="font-mono font-bold tracking-wider">{devOtp}</span>
          </div>
          <button
            type="button"
            onClick={() => {
              setOtp(devOtp);
              setOtpError(undefined);
            }}
            className="px-2.5 py-1 rounded-lg bg-amber-200/80 hover:bg-amber-200 font-semibold text-amber-950 shrink-0 cursor-pointer transition-colors"
          >
            Fill Code
          </button>
        </div>
      )}

      {error && <FormAlert message={error} onDismiss={() => setError(null)} />}

      {infoMessage && (
        <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium">
          {infoMessage}
        </div>
      )}

      <form noValidate onSubmit={handleVerify} className="space-y-4">
        <FormField label="6-Digit Verification Code" error={otpError}>
          <input
            type="text"
            inputMode="numeric"
            autoComplete="one-time-code"
            autoFocus
            maxLength={6}
            value={otp}
            onChange={(e) => {
              const digitsOnly = e.target.value.replace(/\D/g, "").slice(0, 6);
              setOtp(digitsOnly);
              if (otpError) setOtpError(undefined);
            }}
            placeholder="123456"
            className={getInputClassName(
              Boolean(otpError),
              "text-center font-mono text-lg font-bold tracking-[0.35em] py-2.5"
            )}
          />
        </FormField>

        <button
          type="submit"
          disabled={submitting || resending}
          className="w-full py-2.5 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 active:bg-blue-800 text-white font-bold transition-all shadow-xs flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
        >
          {submitting ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <>
              <ShieldCheck className="w-4 h-4" />
              <span>
                {purpose === "register"
                  ? "Verify & Create Account"
                  : "Verify & Sign In"}
              </span>
            </>
          )}
        </button>
      </form>

      <div className="flex items-center justify-between gap-2 pt-1 text-xs">
        {onBack ? (
          <button
            type="button"
            disabled={submitting || resending}
            onClick={onBack}
            className="inline-flex items-center gap-1 text-slate-600 hover:text-slate-900 font-semibold cursor-pointer disabled:opacity-50"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>{backLabel}</span>
          </button>
        ) : (
          <span />
        )}

        <button
          type="button"
          disabled={cooldown > 0 || resending || submitting}
          onClick={handleResend}
          className="inline-flex items-center gap-1.5 font-semibold text-blue-600 hover:text-blue-700 disabled:text-slate-400 cursor-pointer disabled:cursor-not-allowed"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${resending ? "animate-spin" : ""}`} />
          <span>
            {cooldown > 0 ? `Resend in ${cooldown}s` : "Resend Code"}
          </span>
        </button>
      </div>
    </div>
  );
}

