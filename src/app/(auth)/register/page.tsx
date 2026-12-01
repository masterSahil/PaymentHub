"use client";

import React, { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useAuth } from "@/context/AuthContext";
import { useToast } from "@/context/ToastContext";
import { FormAlert, FormField, getInputClassName } from "@/components/ui/FormField";
import PasswordInput from "@/components/ui/PasswordInput";
import { BrandLogoMark } from "@/components/BrandLogo";
import EmailOtpStep from "@/components/auth/EmailOtpStep";
import {
  buildErrorPageUrl,
  getErrorMessage,
  isValidEmail,
  sanitizeRedirectPath,
} from "@/lib/utils";
import { User, Mail, Lock, Loader2, ShoppingBag } from "lucide-react";

function RegisterContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { setUser } = useAuth();
  const toast = useToast();
  const [name, setName] = useState("");
  const [email, setEmail] = useState(searchParams.get("email") || "");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [otpChallenge, setOtpChallenge] = useState<{
    email: string;
    cooldownSeconds: number;
    devOtp?: string | null;
  } | null>(null);
  const [fieldErrors, setFieldErrors] = useState<{
    name?: string;
    email?: string;
    password?: string;
  }>({});
  const [error, setError] = useState<string | null>(null);

  const rawRedirect = searchParams.get("redirect");
  const redirectTarget = rawRedirect ? sanitizeRedirectPath(rawRedirect) : null;
  const isCheckoutRedirect = redirectTarget === "/checkout";

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const nextErrors: { name?: string; email?: string; password?: string } = {};
    if (name.trim().length < 2) {
      nextErrors.name = "Please enter your full name (at least 2 characters).";
    }
    if (!email.trim() || !isValidEmail(email)) {
      nextErrors.email = "Please enter a valid email address.";
    }
    if (password.length < 6) {
      nextErrors.password = "Password must be at least 6 characters long.";
    }

    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      return;
    }

    setFieldErrors({});
    setLoading(true);

    try {
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, email, password }),
      });

      const data = await res.json();
      if (res.status >= 500) {
        const errMessage = getErrorMessage(
          data.error,
          "Unable to create your account right now due to a server error."
        );
        toast.error("Service error", errMessage);
        router.push(
          buildErrorPageUrl({
            status: res.status,
            title: "Registration Temporarily Unavailable",
            message: errMessage,
            back: redirectTarget
              ? `/register?redirect=${encodeURIComponent(redirectTarget)}`
              : "/register",
          })
        );
        return;
      }
      if (!res.ok) {
        throw new Error(data.error || "Registration failed.");
      }

      if (data.requiresVerification) {
        setOtpChallenge({
          email: data.email || email.trim().toLowerCase(),
          cooldownSeconds: Number(data.cooldownSeconds ?? 60),
          devOtp: typeof data.devOtp === "string" ? data.devOtp : null,
        });
        toast.info(
          "Verification code sent",
          `Enter the 6-digit code sent to ${data.email || email}.`
        );
        return;
      }

      if (data.user) {
        setUser(data.user);
      }

      toast.success(
        "Account created",
        `Welcome to PaymentHub, ${data.user?.name || name}!`
      );
      router.push(redirectTarget || "/");
      router.refresh();
    } catch (err: unknown) {
      const msg = getErrorMessage(err, "Registration failed.");
      setError(msg);
      toast.error("Registration failed", msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-[calc(100vh-12rem)] flex items-center justify-center p-4">
      <div className="w-full max-w-md rounded-2xl bg-white border border-slate-200 p-8 shadow-xs">
        <div className="text-center mb-6">
          <div className="h-10 w-10 rounded-xl bg-blue-600 mx-auto flex items-center justify-center text-white mb-3 shadow-xs">
            <BrandLogoMark className="w-5 h-5" />
          </div>
          <h1 className="text-2xl font-bold text-slate-900">Create PaymentHub Account</h1>
          <p className="text-sm text-slate-500 mt-1">Ready for lightning-fast purchases</p>
        </div>

        {isCheckoutRedirect && !error && (
          <div className="mb-4 p-3 rounded-xl bg-blue-50 border border-blue-200/80 text-blue-800 text-xs font-medium flex items-center gap-2">
            <ShoppingBag className="w-4 h-4 text-blue-600 shrink-0" />
            <span>
              Create an account to complete your checkout and keep your receipts.
            </span>
          </div>
        )}

        {error && !otpChallenge && (
          <div className="mb-4">
            <FormAlert message={error} />
          </div>
        )}

        {otpChallenge ? (
          <EmailOtpStep
            email={otpChallenge.email}
            purpose="register"
            initialCooldownSeconds={otpChallenge.cooldownSeconds}
            initialDevOtp={otpChallenge.devOtp}
            backLabel="Edit signup details"
            onBack={() => {
              setOtpChallenge(null);
              setError(null);
            }}
            onSuccess={({ user: verifiedUser, claimedGuestOrders }) => {
              if (verifiedUser) {
                setUser(verifiedUser);
              }
              const claimedCount = claimedGuestOrders ?? 0;
              toast.success(
                "Account verified",
                claimedCount > 0
                  ? `Welcome, ${verifiedUser?.name || name}! Linked ${claimedCount} guest receipt${
                      claimedCount === 1 ? "" : "s"
                    } to your account.`
                  : `Welcome to PaymentHub, ${verifiedUser?.name || name}!`
              );
              router.push(redirectTarget || (claimedCount > 0 ? "/my-orders" : "/"));
              router.refresh();
            }}
          />
        ) : (
        <form noValidate onSubmit={handleSubmit} className="space-y-4 text-sm">
          <FormField label="Full Name" error={fieldErrors.name}>
            <div className="relative">
              <User className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  if (fieldErrors.name) {
                    setFieldErrors((prev) => ({ ...prev, name: undefined }));
                  }
                }}
                placeholder="Jane Doe"
                className={getInputClassName(Boolean(fieldErrors.name), "pl-9")}
              />
            </div>
          </FormField>

          <FormField label="Email Address" error={fieldErrors.email}>
            <div className="relative">
              <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="email"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (fieldErrors.email) {
                    setFieldErrors((prev) => ({ ...prev, email: undefined }));
                  }
                }}
                placeholder="name@example.com"
                className={getInputClassName(Boolean(fieldErrors.email), "pl-9")}
              />
            </div>
          </FormField>

          <FormField label="Password" error={fieldErrors.password}>
            <PasswordInput
              value={password}
              autoComplete="new-password"
              hasError={Boolean(fieldErrors.password)}
              leftIcon={<Lock className="w-4 h-4 text-slate-400" />}
              onChange={(e) => {
                setPassword(e.target.value);
                if (fieldErrors.password) {
                  setFieldErrors((prev) => ({ ...prev, password: undefined }));
                }
              }}
              placeholder="Minimum 6 characters"
            />
          </FormField>

          <button
            type="submit"
            disabled={loading}
            className="w-full py-2.5 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 active:bg-blue-800 text-white font-bold transition-all shadow-xs flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
          >
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : "Continue with Email Verification"}
          </button>
        </form>
        )}

        <div className="text-center mt-6 text-sm text-slate-500">
          Already have an account?{" "}
          <Link
            href={
              redirectTarget
                ? `/login?redirect=${encodeURIComponent(redirectTarget)}`
                : "/login"
            }
            className="font-semibold text-blue-600 hover:underline"
          >
            Sign in
          </Link>
        </div>
      </div>
    </div>
  );
}

export default function RegisterPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-[calc(100vh-12rem)] flex items-center justify-center p-4" />
      }
    >
      <RegisterContent />
    </Suspense>
  );
}
