"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  Lock,
  Loader2,
  Mail,
  Phone,
  User,
  X,
  ArrowRight,
  LogIn,
  UserPlus,
  ShieldCheck,
  ReceiptText,
  RotateCcw,
  CheckCircle2,
} from "lucide-react";
import { FormAlert, getInputClassName } from "@/components/ui/FormField";
import { useBodyScrollLock } from "@/hooks/useBodyScrollLock";
import { getErrorMessage, isValidEmail } from "@/lib/utils";

export interface GuestCheckoutInfo {
  name: string;
  email: string;
  phone?: string;
}

type CheckoutChoice = "guest" | "login";

interface GuestOrAuthModalProps {
  isOpen: boolean;
  totalAmount: number;
  onClose: () => void;
  onProceedAsGuest: (guest: GuestCheckoutInfo) => Promise<void>;
}

function GuestOrAuthModalBody({
  totalAmount,
  onClose,
  onProceedAsGuest,
}: Omit<GuestOrAuthModalProps, "isOpen">) {
  const [selectedOption, setSelectedOption] = useState<CheckoutChoice>("guest");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [guestName, setGuestName] = useState("");
  const [guestEmail, setGuestEmail] = useState("");
  const [guestPhone, setGuestPhone] = useState("");
  const [fieldErrors, setFieldErrors] = useState<{
    name?: string;
    email?: string;
  }>({});

  useBodyScrollLock(true);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !submitting) {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [submitting, onClose]);

  const formattedTotal = `₹${totalAmount.toLocaleString("en-IN", {
    minimumFractionDigits: 2,
  })}`;

  const selectOption = (next: CheckoutChoice) => {
    if (submitting) return;
    setSelectedOption(next);
    setError(null);
    setFieldErrors({});
  };

  const handleGuestSubmit = async (e?: React.FormEvent) => {
    e?.preventDefault();
    setError(null);

    const nextErrors: { name?: string; email?: string } = {};
    if (guestName.trim().length < 2) {
      nextErrors.name = "Please enter your full name (at least 2 characters).";
    }
    if (!guestEmail.trim() || !isValidEmail(guestEmail)) {
      nextErrors.email = "Please enter a valid email address for your receipt.";
    }
    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      return;
    }

    setFieldErrors({});
    setSubmitting(true);
    try {
      await onProceedAsGuest({
        name: guestName.trim(),
        email: guestEmail.trim(),
        phone: guestPhone.trim() || undefined,
      });
    } catch (err: unknown) {
      setError(getErrorMessage(err, "Could not start guest checkout."));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6 overflow-hidden overscroll-contain"
      onClick={() => {
        if (!submitting) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="checkout-auth-modal-title"
    >
      {/* Large, locked-size modal container across both checkout options */}
      <div
        className="w-full max-w-4xl sm:h-[min(90vh,630px)] max-h-[94vh] rounded-2xl bg-white border border-slate-200/90 shadow-2xl overflow-hidden flex flex-col animate-in fade-in zoom-in-95 duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 pt-5 pb-4 sm:px-8 sm:pt-5 sm:pb-4 border-b border-slate-200/80 flex items-start justify-between gap-4 shrink-0">
          <div className="min-w-0">
            <h2
              id="checkout-auth-modal-title"
              className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight"
            >
              Choose How to Checkout
            </h2>
            <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
              Pay quickly as a guest or sign in to save your order and GST invoice.
            </p>
          </div>

          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            aria-label="Close checkout dialog"
            className="p-2 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors shrink-0 cursor-pointer disabled:opacity-50"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Workspace Content */}
        <div className="flex-1 min-h-0 overflow-y-auto sm:overflow-y-hidden px-6 py-5 sm:px-8 sm:py-6 flex flex-col justify-between gap-5">
          {/* Option Switcher Always Visible */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 shrink-0">
            <button
              type="button"
              disabled={submitting}
              onClick={() => selectOption("guest")}
              className={`text-left px-4 py-3.5 rounded-xl transition-all flex items-center gap-3.5 cursor-pointer disabled:opacity-60 ${
                selectedOption === "guest"
                  ? "border-2 border-blue-600 bg-blue-50/45 shadow-xs"
                  : "border border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/50"
              }`}
            >
              <span
                className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 border-2 ${
                  selectedOption === "guest"
                    ? "border-blue-600 bg-white"
                    : "border-slate-300 bg-white"
                }`}
              >
                {selectedOption === "guest" && (
                  <span className="w-2.5 h-2.5 rounded-full bg-blue-600" />
                )}
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <User
                    className={`w-4 h-4 shrink-0 ${
                      selectedOption === "guest" ? "text-blue-600" : "text-slate-500"
                    }`}
                  />
                  <span className="text-sm sm:text-base font-bold text-slate-900">
                    Pay as Guest
                  </span>
                </div>
                <p className="text-xs text-slate-500 mt-0.5">
                  Quick checkout using just your name and email.
                </p>
              </div>
            </button>

            <button
              type="button"
              disabled={submitting}
              onClick={() => selectOption("login")}
              className={`text-left px-4 py-3.5 rounded-xl transition-all flex items-center gap-3.5 cursor-pointer disabled:opacity-60 ${
                selectedOption === "login"
                  ? "border-2 border-blue-600 bg-blue-50/45 shadow-xs"
                  : "border border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/50"
              }`}
            >
              <span
                className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 border-2 ${
                  selectedOption === "login"
                    ? "border-blue-600 bg-white"
                    : "border-slate-300 bg-white"
                }`}
              >
                {selectedOption === "login" && (
                  <span className="w-2.5 h-2.5 rounded-full bg-blue-600" />
                )}
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <LogIn
                    className={`w-4 h-4 shrink-0 ${
                      selectedOption === "login" ? "text-blue-600" : "text-slate-500"
                    }`}
                  />
                  <span className="text-sm sm:text-base font-bold text-slate-900">
                    Sign In &amp; Pay
                  </span>
                </div>
                <p className="text-xs text-slate-500 mt-0.5">
                  Save invoices and track refunds online.
                </p>
              </div>
            </button>
          </div>

          {/* Active Option Content Area */}
          <div className="flex-1 min-h-0 flex items-center">
            {selectedOption === "guest" ? (
              <form
                id="guest-checkout-form"
                noValidate
                onSubmit={handleGuestSubmit}
                className="w-full grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch"
              >
                {/* Left Contact Fields */}
                <div className="lg:col-span-7 flex flex-col justify-center space-y-3.5">
                  {error && (
                    <FormAlert message={error} onDismiss={() => setError(null)} />
                  )}

                  <div className="space-y-1">
                    <label className="block text-sm font-semibold text-slate-900">
                      Full Name <span className="text-rose-500">*</span>
                    </label>
                    <div className="relative">
                      <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={guestName}
                        onChange={(e) => {
                          setGuestName(e.target.value);
                          if (fieldErrors.name) {
                            setFieldErrors((p) => ({ ...p, name: undefined }));
                          }
                        }}
                        placeholder="Enter your full name"
                        className={getInputClassName(Boolean(fieldErrors.name), "pl-10 py-2.5")}
                      />
                    </div>
                    {fieldErrors.name && (
                      <p className="text-xs font-medium text-rose-600">{fieldErrors.name}</p>
                    )}
                  </div>

                  <div className="space-y-1">
                    <label className="block text-sm font-semibold text-slate-900">
                      Email Address <span className="text-rose-500">*</span>
                    </label>
                    <div className="relative">
                      <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="email"
                        value={guestEmail}
                        onChange={(e) => {
                          setGuestEmail(e.target.value);
                          if (fieldErrors.email) {
                            setFieldErrors((p) => ({ ...p, email: undefined }));
                          }
                        }}
                        placeholder="you@example.com"
                        className={getInputClassName(Boolean(fieldErrors.email), "pl-10 py-2.5")}
                      />
                    </div>
                    {fieldErrors.email ? (
                      <p className="text-xs font-medium text-rose-600">{fieldErrors.email}</p>
                    ) : (
                      <p className="text-xs text-slate-500">
                        Used for your GST tax invoice and linking this order later.
                      </p>
                    )}
                  </div>

                  <div className="space-y-1">
                    <label className="block text-sm font-semibold text-slate-900">
                      Phone Number <span className="text-xs font-normal text-slate-400">(Optional)</span>
                    </label>
                    <div className="relative">
                      <Phone className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="tel"
                        value={guestPhone}
                        onChange={(e) => setGuestPhone(e.target.value)}
                        placeholder="+91 98765 43210"
                        className={getInputClassName(false, "pl-10 py-2.5")}
                      />
                    </div>
                  </div>
                </div>

                {/* Right Assurance Card */}
                <div className="lg:col-span-5 rounded-xl border border-slate-200 bg-slate-50/75 p-5 flex flex-col justify-between gap-4">
                  <div className="pb-3.5 border-b border-slate-200/80 flex items-baseline justify-between gap-2">
                    <div>
                      <div className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                        Payable Now
                      </div>
                      <div className="text-2xl font-extrabold text-slate-900 tabular-nums mt-0.5">
                        {formattedTotal}
                      </div>
                    </div>
                    <span className="px-2.5 py-1 rounded-md bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-semibold">
                      GST Included
                    </span>
                  </div>

                  <div className="space-y-2.5 text-xs text-slate-600">
                    <div className="flex items-center gap-2.5">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                      <span>Instant confirmation &amp; GST tax invoice</span>
                    </div>
                    <div className="flex items-center gap-2.5">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                      <span>UPI, Cards, NetBanking &amp; Wallets</span>
                    </div>
                    <div className="flex items-center gap-2.5">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                      <span>Saved to My Receipts on this device</span>
                    </div>
                  </div>

                  <div className="p-3 rounded-lg bg-white border border-slate-200/80 flex items-center gap-2 text-xs text-slate-500">
                    <ShieldCheck className="w-4 h-4 text-blue-600 shrink-0" />
                    <span>256-bit encrypted Razorpay checkout</span>
                  </div>
                </div>
              </form>
            ) : (
              <div className="w-full grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
                {/* Left Supporting Highlights */}
                <div className="lg:col-span-5 rounded-xl border border-slate-200/90 bg-white p-5 flex flex-col justify-between gap-4">
                  <div className="space-y-3.5">
                    <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                      Why Sign In
                    </div>

                    <div className="space-y-3.5">
                      <div className="flex items-start gap-3">
                        <span className="w-8 h-8 rounded-lg bg-blue-50 border border-blue-100 text-blue-600 flex items-center justify-center shrink-0">
                          <ReceiptText className="w-4 h-4" />
                        </span>
                        <div className="min-w-0">
                          <div className="text-sm font-semibold text-slate-900">
                            Saved GST Invoices
                          </div>
                          <p className="text-xs text-slate-500 mt-0.5">
                            Download past receipts anytime.
                          </p>
                        </div>
                      </div>

                      <div className="flex items-start gap-3">
                        <span className="w-8 h-8 rounded-lg bg-blue-50 border border-blue-100 text-blue-600 flex items-center justify-center shrink-0">
                          <RotateCcw className="w-4 h-4" />
                        </span>
                        <div className="min-w-0">
                          <div className="text-sm font-semibold text-slate-900">
                            Easy Refund Tracking
                          </div>
                          <p className="text-xs text-slate-500 mt-0.5">
                            Request and track refunds online.
                          </p>
                        </div>
                      </div>

                      <div className="flex items-start gap-3">
                        <span className="w-8 h-8 rounded-lg bg-blue-50 border border-blue-100 text-blue-600 flex items-center justify-center shrink-0">
                          <CheckCircle2 className="w-4 h-4" />
                        </span>
                        <div className="min-w-0">
                          <div className="text-sm font-semibold text-slate-900">
                            Cart Stays Preserved
                          </div>
                          <p className="text-xs text-slate-500 mt-0.5">
                            Returns directly here to pay.
                          </p>
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="pt-3 border-t border-slate-100 text-xs text-slate-500 flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>Secure session handoff</span>
                  </div>
                </div>

                {/* Right Primary Account Actions */}
                <div className="lg:col-span-7 rounded-xl border border-slate-200 bg-slate-50/75 p-5 sm:p-6 flex flex-col justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex items-center justify-between gap-3">
                      <h3 className="text-lg font-bold text-slate-900">
                        Continue with your account
                      </h3>
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-blue-50 border border-blue-200 text-blue-700 text-xs font-semibold shrink-0 tabular-nums">
                        <Lock className="w-3.5 h-3.5" />
                        <span>{formattedTotal}</span>
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 leading-relaxed">
                      Sign in or register in seconds — your cart stays saved until you return.
                    </p>
                  </div>

                  <div className="space-y-3">
                    <Link
                      href="/login?redirect=/checkout"
                      onClick={onClose}
                      className="group w-full p-3.5 sm:p-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white flex items-center justify-between gap-3.5 transition-all shadow-sm shadow-blue-500/20"
                    >
                      <div className="flex items-center gap-3.5 min-w-0">
                        <span className="w-9 h-9 rounded-lg bg-white/15 flex items-center justify-center shrink-0">
                          <LogIn className="w-4 h-4" />
                        </span>
                        <div className="min-w-0">
                          <div className="text-sm sm:text-base font-bold">
                            Sign In to Continue
                          </div>
                          <div className="text-xs text-blue-100 mt-0.5">
                            Already registered? Sign in and proceed to pay.
                          </div>
                        </div>
                      </div>
                      <ArrowRight className="w-5 h-5 shrink-0 transition-transform group-hover:translate-x-0.5" />
                    </Link>

                    <Link
                      href="/register?redirect=/checkout"
                      onClick={onClose}
                      className="group w-full p-3.5 sm:p-4 rounded-xl border border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50 text-slate-900 flex items-center justify-between gap-3.5 transition-all"
                    >
                      <div className="flex items-center gap-3.5 min-w-0">
                        <span className="w-9 h-9 rounded-lg bg-slate-100 text-slate-700 flex items-center justify-center shrink-0">
                          <UserPlus className="w-4 h-4" />
                        </span>
                        <div className="min-w-0">
                          <div className="text-sm sm:text-base font-bold">
                            Create Account
                          </div>
                          <div className="text-xs text-slate-500 mt-0.5">
                            Quick signup to save your official GST invoice.
                          </div>
                        </div>
                      </div>
                      <ArrowRight className="w-5 h-5 text-slate-400 group-hover:text-slate-700 shrink-0 transition-transform group-hover:translate-x-0.5" />
                    </Link>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-4 sm:px-8 border-t border-slate-200/80 bg-white flex flex-col-reverse sm:flex-row items-center justify-between gap-3 shrink-0">
          <div className="text-xs text-slate-500 text-center sm:text-left">
            {selectedOption === "guest"
              ? "Razorpay checkout opens immediately after you click Pay."
              : "Sign in or register, then return automatically to complete payment."}
          </div>

          <div className="flex items-center gap-2.5 w-full sm:w-auto justify-end shrink-0">
            <button
              type="button"
              disabled={submitting}
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-semibold text-sm transition-colors cursor-pointer disabled:opacity-50"
            >
              Cancel
            </button>
            {selectedOption === "guest" && (
              <button
                type="button"
                disabled={submitting}
                onClick={() => handleGuestSubmit()}
                className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 active:bg-blue-800 text-white font-semibold text-sm shadow-sm shadow-blue-500/20 flex items-center justify-center gap-2 transition-all cursor-pointer disabled:opacity-60"
              >
                {submitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Opening Razorpay...</span>
                  </>
                ) : (
                  <>
                    <Lock className="w-4 h-4" />
                    <span>Pay {formattedTotal}</span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export default function GuestOrAuthModal({
  isOpen,
  totalAmount,
  onClose,
  onProceedAsGuest,
}: GuestOrAuthModalProps) {
  if (!isOpen) return null;

  return (
    <GuestOrAuthModalBody
      totalAmount={totalAmount}
      onClose={onClose}
      onProceedAsGuest={onProceedAsGuest}
    />
  );
}
