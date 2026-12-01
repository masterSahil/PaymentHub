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
import type { AuthUser } from "@/context/AuthContext";
import { ACCOUNT_DEACTIVATED_MESSAGE } from "@/lib/constants";
import { isAdminPortalUser } from "@/lib/permissions";
import {
  buildErrorPageUrl,
  getErrorMessage,
  isValidEmail,
  sanitizeRedirectPath,
} from "@/lib/utils";
import { Lock, Mail, ArrowRight, Loader2, ShoppingBag } from "lucide-react";

function LoginContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { setUser } = useAuth();
  const toast = useToast();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [otpChallenge, setOtpChallenge] = useState<{
    email: string;
    cooldownSeconds: number;
    devOtp?: string | null;
  } | null>(null);
  const [fieldErrors, setFieldErrors] = useState<{
    email?: string;
    password?: string;
  }>({});
  const [error, setError] = useState<string | null>(null);
  const [dismissedDeactivatedNotice, setDismissedDeactivatedNotice] =
    useState(false);

  const rawRedirect = searchParams.get("redirect");
  const redirectTarget = rawRedirect ? sanitizeRedirectPath(rawRedirect) : null;
  const isCheckoutRedirect = redirectTarget === "/checkout";

  const isDeactivatedRedirect = searchParams.get("reason") === "deactivated";
  const displayedError =
    error ??
    (isDeactivatedRedirect && !dismissedDeactivatedNotice
      ? ACCOUNT_DEACTIVATED_MESSAGE
      : null);

  const completeSignIn = (
    signedInUser: AuthUser | undefined,
    claimedGuestOrders = 0
  ) => {
    if (signedInUser) {
      setUser(signedInUser);
    }

    toast.success(
      "Welcome back",
      claimedGuestOrders > 0
        ? `Signed in as ${signedInUser?.name || email}. Linked ${claimedGuestOrders} guest receipt${
            claimedGuestOrders === 1 ? "" : "s"
          } to your account.`
        : `Signed in as ${signedInUser?.name || email}.`
    );

    if (
      redirectTarget &&
      (!signedInUser ||
        !isAdminPortalUser(signedInUser) ||
        !redirectTarget.startsWith("/admin"))
    ) {
      router.push(redirectTarget);
    } else if (signedInUser && isAdminPortalUser(signedInUser)) {
      router.push("/admin");
    } else if (claimedGuestOrders > 0) {
      router.push("/my-orders");
    } else {
      router.push("/");
    }
    router.refresh();
  };

  const handleFill = (userEmail: string, userPass: string) => {
    setEmail(userEmail);
    setPassword(userPass);
    setFieldErrors({});
    setError(null);
    setOtpChallenge(null);
    setDismissedDeactivatedNotice(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setDismissedDeactivatedNotice(true);

    const nextErrors: { email?: string; password?: string } = {};
    if (!email.trim() || !isValidEmail(email)) {
      nextErrors.email = "Please enter a valid email address.";
    }
    if (!password) {
      nextErrors.password = "Please enter your password.";
    }
    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      return;
    }

    setFieldErrors({});
    setLoading(true);

    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });

      const data = await res.json();
      if (res.status >= 500) {
        const errMessage = getErrorMessage(
          data.error,
          "Unable to sign in right now due to a server error."
        );
        toast.error("Service error", errMessage);
        router.push(
          buildErrorPageUrl({
            status: res.status,
            title: "Sign In Temporarily Unavailable",
            message: errMessage,
            back: redirectTarget
              ? `/login?redirect=${encodeURIComponent(redirectTarget)}`
              : "/login",
          })
        );
        return;
      }
      if (res.status === 403 && data.code === "EMAIL_VERIFICATION_REQUIRED") {
        setOtpChallenge({
          email: data.email || email.trim().toLowerCase(),
          cooldownSeconds: Number(data.cooldownSeconds ?? 60),
          devOtp: typeof data.devOtp === "string" ? data.devOtp : null,
        });
        toast.info(
          "Email verification required",
          `Enter the 6-digit code sent to ${data.email || email}.`
        );
        return;
      }

      if (!res.ok) {
        throw new Error(data.error || "Login failed.");
      }

      completeSignIn(data.user, Number(data.claimedGuestOrders ?? 0));
    } catch (err: unknown) {
      const msg = getErrorMessage(err, "Login failed.");
      setError(msg);
      toast.error("Sign in failed", msg);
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
          <h1 className="text-2xl font-bold text-slate-900">Sign In to PaymentHub</h1>
          <p className="text-sm text-slate-500 mt-1">Access your purchases, invoices, and receipts</p>
        </div>

        {/* Demo Fast Logins */}
        <div className="mb-6 p-3.5 bg-slate-50 rounded-xl border border-slate-200 text-sm space-y-2">
          <div className="text-xs uppercase font-bold text-slate-400 tracking-wider">
            Quick Auto-Fill Demo Credentials
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => handleFill("admin@apexvault.com", "admin123")}
              className="flex-1 py-2 px-2.5 bg-white hover:bg-slate-100 border border-slate-200 rounded-xl font-semibold text-blue-600 transition-colors text-xs cursor-pointer"
            >
              Admin Demo
            </button>
            <button
              type="button"
              onClick={() => handleFill("user@apexvault.com", "user123")}
              className="flex-1 py-2 px-2.5 bg-white hover:bg-slate-100 border border-slate-200 rounded-xl font-semibold text-slate-700 transition-colors text-xs cursor-pointer"
            >
              Customer Demo
            </button>
          </div>
        </div>

        {isCheckoutRedirect && !displayedError && (
          <div className="mb-4 p-3 rounded-xl bg-blue-50 border border-blue-200/80 text-blue-800 text-xs font-medium flex items-center gap-2">
            <ShoppingBag className="w-4 h-4 text-blue-600 shrink-0" />
            <span>
              Sign in to continue your checkout — your cart is saved and you&apos;ll return straight to payment.
            </span>
          </div>
        )}

        {displayedError && !otpChallenge && (
          <div className="mb-4">
            <FormAlert
              message={displayedError}
              onDismiss={() => {
                setError(null);
                setDismissedDeactivatedNotice(true);
              }}
            />
          </div>
        )}

        {otpChallenge ? (
          <EmailOtpStep
            email={otpChallenge.email}
            purpose="verify_email"
            initialCooldownSeconds={otpChallenge.cooldownSeconds}
            initialDevOtp={otpChallenge.devOtp}
            backLabel="Back to sign in"
            onBack={() => {
              setOtpChallenge(null);
              setError(null);
            }}
            onSuccess={({ user: verifiedUser, claimedGuestOrders }) => {
              completeSignIn(verifiedUser, claimedGuestOrders ?? 0);
            }}
          />
        ) : (
        <form noValidate onSubmit={handleSubmit} className="space-y-4 text-sm">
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
              autoComplete="current-password"
              hasError={Boolean(fieldErrors.password)}
              leftIcon={<Lock className="w-4 h-4 text-slate-400" />}
              onChange={(e) => {
                setPassword(e.target.value);
                if (fieldErrors.password) {
                  setFieldErrors((prev) => ({ ...prev, password: undefined }));
                }
              }}
              placeholder="••••••••"
            />
          </FormField>

          <button
            type="submit"
            disabled={loading}
            className="w-full py-2.5 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 active:bg-blue-800 text-white font-bold transition-all shadow-xs flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
          >
            {loading ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <>
                <span>Sign In</span>
                <ArrowRight className="w-4 h-4" />
              </>
            )}
          </button>
        </form>
        )}

        <div className="text-center mt-6 text-xs text-slate-500">
          Don&apos;t have an account?{" "}
          <Link
            href={
              redirectTarget
                ? `/register?redirect=${encodeURIComponent(redirectTarget)}`
                : "/register"
            }
            className="font-semibold text-blue-600 hover:underline"
          >
            Register here
          </Link>
        </div>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-[calc(100vh-12rem)] flex items-center justify-center p-4" />
      }
    >
      <LoginContent />
    </Suspense>
  );
}
