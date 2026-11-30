"use client";

import React, { useState, useSyncExternalStore } from "react";
import Link from "next/link";
import Script from "next/script";
import { useRouter } from "next/navigation";
import { useAuth } from "@/context/AuthContext";
import { useCart } from "@/context/CartContext";
import { useCustomerNotifications } from "@/context/CustomerNotificationContext";
import { useToast } from "@/context/ToastContext";
import GuestOrAuthModal, {
  type GuestCheckoutInfo,
} from "@/components/checkout/GuestOrAuthModal";
import { ACCOUNT_DEACTIVATED_CODE } from "@/lib/constants";
import { getReceiptPdfUrl } from "@/lib/receipt-url";
import { buildErrorPageUrl, getErrorMessage } from "@/lib/utils";
import {
  ShieldCheck,
  Lock,
  Minus,
  Plus,
  Trash2,
  ArrowRight,
  ShoppingBag,
  CheckCircle2,
  Loader2,
} from "lucide-react";

interface RazorpaySuccessResponse {
  razorpay_payment_id: string;
  razorpay_order_id: string;
  razorpay_signature: string;
}

interface RazorpayFailedResponse {
  error?: {
    code?: string;
    description?: string;
    reason?: string;
    source?: string;
    step?: string;
    metadata?: {
      order_id?: string;
      payment_id?: string;
    };
  };
}

interface RazorpayInstance {
  open: () => void;
  on: (event: string, cb: (res: RazorpayFailedResponse) => void) => void;
}

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => RazorpayInstance;
  }
}

const emptySubscribe = () => () => {};

export default function CheckoutPage() {
  const router = useRouter();
  const { user, loading: authLoading, refreshAuth } = useAuth();
  const toast = useToast();
  const { refreshNotifications } = useCustomerNotifications();
  const { cart, removeFromCart, updateQuantity, subtotal, vatAmount, totalAmount, clearCart } =
    useCart();
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [scriptLoaded, setScriptLoaded] = useState(false);
  const razorpayGlobalReady = useSyncExternalStore(
    emptySubscribe,
    () => typeof window !== "undefined" && Boolean(window.Razorpay),
    () => false
  );
  const [error, setError] = useState<string | null>(null);
  const [failedOrderId, setFailedOrderId] = useState<string | null>(null);

  const initiateRazorpayPayment = async (params?: {
    guest?: GuestCheckoutInfo;
    fromModal?: boolean;
  }) => {
    if (cart.length === 0) return;

    setSubmitting(true);
    setError(null);
    setFailedOrderId(null);

    try {
      // 1. Ensure Razorpay checkout.js is loaded in the browser
      if (typeof window === "undefined" || !window.Razorpay) {
        throw new Error("Razorpay checkout script is still loading. Please try again.");
      }

      // 2. Ask backend to create PostgreSQL pending Order + Razorpay Order
      const res = await fetch("/api/checkout/create-session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          items: cart.map((item) => ({
            id: item.id,
            quantity: item.quantity,
          })),
          ...(params?.guest ? { guest: params.guest } : {}),
        }),
      });

      const data = await res.json();

      if (res.status === 401 || (res.status === 403 && data.code === ACCOUNT_DEACTIVATED_CODE && user)) {
        setSubmitting(false);
        if (user) {
          await refreshAuth();
          return;
        }
        setAuthModalOpen(true);
        return;
      }

      if (res.status >= 500) {
        setSubmitting(false);
        setAuthModalOpen(false);
        const errMessage = getErrorMessage(
          data.error,
          "Unable to start checkout right now due to a server error."
        );
        toast.error("Checkout unavailable", errMessage);
        router.push(
          buildErrorPageUrl({
            status: res.status,
            title: "Checkout Temporarily Unavailable",
            message: errMessage,
            back: "/checkout",
          })
        );
        return;
      }

      if (!res.ok || !data.success) {
        throw new Error(data.error || "Failed to initiate Razorpay checkout.");
      }

      if (!data.keyId) {
        throw new Error("Razorpay Key ID is missing. Add NEXT_PUBLIC_RAZORPAY_KEY_ID in .env.");
      }

      // Close checkout choice modal right before opening Razorpay popup
      setAuthModalOpen(false);

      // 3. Configure Razorpay Standard Checkout popup options
      const options = {
        key: data.keyId,
        amount: data.amountInPaise,
        currency: data.currency,
        name: "PaymentHub",
        description: `Order ${data.invoiceNumber}`,
        order_id: data.razorpayOrderId,
        prefill: {
          name: data.customer?.name || "",
          email: data.customer?.email || "",
          ...(data.customer?.contact ? { contact: data.customer.contact } : {}),
        },
        notes: {
          internalOrderId: data.orderId,
          invoiceNumber: data.invoiceNumber,
        },
        theme: {
          color: "#2563eb",
        },
        modal: {
          ondismiss: () => {
            setSubmitting(false);
            setError("Payment window closed. Your cart items are still saved.");
          },
        },
        handler: async (response: RazorpaySuccessResponse) => {
          try {
            // 4. Send signature to backend for cryptographic verification (Lesson 4)
            const verifyRes = await fetch("/api/checkout/verify", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                orderId: data.orderId,
                razorpay_order_id: response.razorpay_order_id,
                razorpay_payment_id: response.razorpay_payment_id,
                razorpay_signature: response.razorpay_signature,
              }),
            });

            const verifyData = await verifyRes.json().catch((parseErr) => {
              console.error("[Checkout Verify Parse Error]", parseErr);
              return {};
            });

            if (!verifyRes.ok || !verifyData.success) {
              throw new Error(
                verifyData.error || "Payment verification failed. Please contact support."
              );
            }

            const successUrl = `/orders/success?orderId=${encodeURIComponent(
              data.orderId
            )}&ref=${encodeURIComponent(data.invoiceNumber)}&amount=${data.amount}`;
            clearCart();
            void refreshNotifications({ silentToast: true });
            toast.success(
              "Payment confirmed",
              `Order ${data.invoiceNumber} has been placed.`,
              successUrl
            );
            router.push(successUrl);
          } catch (verifyErr: unknown) {
            const msg = getErrorMessage(verifyErr, "Could not verify payment.");
            setError(msg);
            toast.error("Verification failed", msg);
            setSubmitting(false);
          }
        },
      };

      // 5. Open Razorpay Checkout modal & listen for failure events
      const rzp = new window.Razorpay(options);
      rzp.on("payment.failed", async (failedRes: RazorpayFailedResponse) => {
        const err = failedRes?.error || {};
        const desc = err.description || "Payment failed. Please try again.";

        try {
          const failRes = await fetch("/api/checkout/fail", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              orderId: data.orderId,
              razorpay_order_id: err.metadata?.order_id || data.razorpayOrderId,
              razorpay_payment_id: err.metadata?.payment_id,
              error_code: err.code,
              error_description: err.description,
              error_reason: err.reason,
              error_source: err.source,
              error_step: err.step,
            }),
          });
          if (failRes.ok) {
            setFailedOrderId(data.orderId);
          }
        } catch (syncErr) {
          console.error("[Checkout Fail Sync Error]", syncErr);
        }

        void refreshNotifications({ silentToast: true });
        setError(desc);
        toast.error(
          "Payment failed",
          desc,
          user ? `/my-orders?open=${encodeURIComponent(data.orderId)}` : undefined
        );
        setSubmitting(false);
      });
      rzp.open();
    } catch (err: unknown) {
      const msg = getErrorMessage(
        err,
        "An unexpected error occurred during checkout."
      );
      setSubmitting(false);
      if (params?.fromModal) {
        throw err;
      }
      setError(msg);
      toast.error("Checkout error", msg);
    }
  };

  const handleCheckout = () => {
    if (cart.length === 0 || authLoading) return;
    if (!user) {
      setError(null);
      setAuthModalOpen(true);
      return;
    }
    void initiateRazorpayPayment();
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      <Script
        src="https://checkout.razorpay.com/v1/checkout.js"
        strategy="afterInteractive"
        onLoad={() => setScriptLoaded(true)}
      />
      <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900">
        Checkout
      </h1>

      {cart.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center max-w-md mx-auto space-y-4 shadow-xs">
          <div className="w-16 h-16 rounded-full bg-blue-50 text-blue-600 flex items-center justify-center mx-auto">
            <ShoppingBag className="w-8 h-8" />
          </div>
          <h2 className="text-lg font-bold text-slate-900">Your Cart is Empty</h2>
          <p className="text-sm text-slate-500">
            You haven&apos;t added any items to your cart yet. Browse our products to find premium tech.
          </p>
          <Link
            href="/#products"
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold shadow-xs"
          >
            <span>Explore Products</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left Column: Order Summary Card matching Image 1 & 2 */}
          <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-6 space-y-6 shadow-xs">
            <div className="flex items-center justify-between gap-4">
              <h2 className="text-base font-bold text-slate-900">Order Summary</h2>
              <button
                type="button"
                disabled={submitting}
                onClick={() => {
                  clearCart();
                  setError(null);
                  setFailedOrderId(null);
                }}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-rose-600 hover:bg-rose-50 hover:text-rose-700 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Clear Cart</span>
              </button>
            </div>

            {/* List of Cart Items */}
            <div className="divide-y divide-slate-100">
              {cart.map((item) => (
                <div key={item.id} className="py-4 first:pt-0 last:pb-0 flex items-center gap-4">
                  {/* Thumbnail */}
                  <div className="w-16 h-16 rounded-xl bg-slate-50 border border-slate-100 p-1 flex items-center justify-center shrink-0">
                    {item.imageUrl ? (
                      <img
                        src={item.imageUrl}
                        alt={item.title}
                        className="w-full h-full object-contain"
                      />
                    ) : (
                      <div className="w-8 h-8 rounded-lg bg-blue-100 text-blue-600 font-bold text-sm flex items-center justify-center">
                        {item.title.charAt(0)}
                      </div>
                    )}
                  </div>

                  {/* Details */}
                  <div className="flex-1 min-w-0">
                    <h3 className="font-semibold text-slate-900 text-sm sm:text-base truncate">
                      {item.title}
                    </h3>
                    <p className="text-xs text-slate-500 truncate mb-1">
                      {item.description || "Developer hardware & software."}
                    </p>

                    {/* Quantity Selector: [ - ] qty [ + ] */}
                    <div className="flex items-center gap-2 mt-2">
                      <div className="inline-flex items-center rounded-xl border border-slate-200 bg-slate-50">
                        <button
                          type="button"
                          onClick={() => updateQuantity(item.id, -1)}
                          className="p-1.5 hover:bg-slate-200 text-slate-600 rounded-l-xl transition-colors cursor-pointer"
                          aria-label="Decrease quantity"
                        >
                          <Minus className="w-3.5 h-3.5" />
                        </button>
                        <span className="px-3 text-sm font-semibold text-slate-800">
                          {item.quantity}
                        </span>
                        <button
                          type="button"
                          onClick={() => updateQuantity(item.id, 1)}
                          className="p-1.5 hover:bg-slate-200 text-slate-600 rounded-r-xl transition-colors cursor-pointer"
                          aria-label="Increase quantity"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={() => removeFromCart(item.id)}
                        className="p-1.5 text-slate-400 hover:text-rose-500 transition-colors rounded-lg"
                        title="Remove from cart"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {/* Price per line */}
                  <div className="text-right shrink-0">
                    <div className="font-bold text-slate-900 text-sm sm:text-base">
                      ₹{(item.price * item.quantity).toLocaleString("en-IN", { minimumFractionDigits: 2 })}
                    </div>
                    {item.quantity > 1 && (
                      <div className="text-xs text-slate-400">
                        ₹{item.price.toFixed(2)} each
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>

            {/* Calculations Breakdown */}
            <div className="border-t border-slate-100 pt-4 space-y-2 text-sm">
              <div className="flex justify-between text-slate-600">
                <span>Subtotal</span>
                <span className="font-medium text-slate-900">
                  ₹{subtotal.toLocaleString("en-IN", { minimumFractionDigits: 2 })}
                </span>
              </div>
              <div className="flex justify-between text-slate-600">
                <span>GST (18%)</span>
                <span className="font-medium text-slate-900">
                  ₹{vatAmount.toLocaleString("en-IN", { minimumFractionDigits: 2 })}
                </span>
              </div>
              <div className="border-t border-slate-100 pt-3 flex justify-between items-center text-base">
                <span className="font-bold text-slate-900">Total</span>
                <span className="text-lg font-extrabold text-blue-600">
                  ₹{totalAmount.toLocaleString("en-IN", { minimumFractionDigits: 2 })}
                </span>
              </div>
            </div>

            {/* Trust badge */}
            <div className="p-3.5 bg-blue-50/60 rounded-xl border border-blue-100 flex items-center gap-2.5 text-sm text-slate-700">
              <ShieldCheck className="w-4 h-4 text-blue-600 shrink-0" />
              <span>Your payment is secure and encrypted with Razorpay</span>
            </div>
          </div>

          {/* Right Column: Payment Method Card */}
          <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-6 space-y-6 shadow-xs">
            <h2 className="text-base sm:text-lg font-bold text-slate-900">Payment Method</h2>

            {/* Radio: Selected Razorpay */}
            <div className="p-3.5 rounded-xl border-2 border-blue-600 bg-blue-50/30 flex items-center justify-between">
              <label className="flex items-center gap-3 cursor-pointer">
                <input
                  type="radio"
                  name="paymentMethod"
                  defaultChecked
                  className="w-4 h-4 text-blue-600 focus:ring-blue-500 accent-blue-600"
                />
                <span className="font-semibold text-slate-900 text-sm">
                  Pay with Razorpay
                </span>
              </label>

              <div className="flex items-center gap-1.5 font-bold text-slate-800 text-sm">
                <span className="w-5 h-5 rounded-lg bg-blue-600 text-white font-bold text-xs flex items-center justify-center">
                  R
                </span>
                <span>Razorpay</span>
              </div>
            </div>

            {/* Checkout Information bullets */}
            <div className="space-y-3 pt-1">
              <h3 className="font-semibold text-sm text-slate-800">Checkout Information</h3>
              <ul className="space-y-2 text-sm text-slate-600">
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                  <span>Secure 256-bit encrypted checkout</span>
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                  <span>Supports UPI, Visa, Mastercard, NetBanking &amp; Wallets</span>
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                  <span>
                    {scriptLoaded || razorpayGlobalReady
                      ? "Razorpay Checkout ready"
                      : "Powered by Razorpay"}
                  </span>
                </li>
              </ul>
            </div>

            {error && (
              <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm space-y-1.5">
                <p>{error}</p>
                {failedOrderId && (
                  <a
                    href={getReceiptPdfUrl(failedOrderId)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-block font-semibold underline hover:text-rose-900"
                  >
                    View Failed Receipt →
                  </a>
                )}
              </div>
            )}

            {/* Main Action Button */}
            <button
              type="button"
              onClick={handleCheckout}
              disabled={submitting || authLoading}
              className="w-full py-3.5 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 active:bg-blue-800 text-white font-bold text-sm shadow-md shadow-blue-500/25 flex items-center justify-center gap-2 transition-all cursor-pointer disabled:opacity-60"
            >
              {submitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Processing Checkout...</span>
                </>
              ) : (
                <>
                  <Lock className="w-4 h-4" />
                  <span>Proceed to Pay</span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>

            <div className="text-center space-y-3 pt-1">
              <p className="text-xs text-slate-400">
                By proceeding, you agree to our{" "}
                <Link href="/#terms" className="underline hover:text-slate-600">
                  Terms &amp; Conditions
                </Link>{" "}
                and{" "}
                <Link href="/#privacy" className="underline hover:text-slate-600">
                  Privacy Policy
                </Link>
              </p>

              <div>
                <Link
                  href="/#products"
                  className="text-sm text-slate-500 hover:text-blue-600 font-medium transition-colors"
                >
                  ← Continue Shopping
                </Link>
              </div>
            </div>

            {/* Bottom Payment Card Logos */}
            <div className="pt-4 border-t border-slate-100 flex items-center justify-center gap-3 text-xs font-bold text-slate-400">
              <span className="px-2 py-0.5 rounded-lg border border-slate-200 text-blue-900 font-extrabold text-xs">
                VISA
              </span>
              <span className="px-2 py-0.5 rounded-lg border border-slate-200 text-orange-600 font-extrabold text-xs">
                mastercard
              </span>
              <span className="px-2 py-0.5 rounded-lg border border-slate-200 text-black font-semibold text-xs">
                 Pay
              </span>
              <span className="px-2 py-0.5 rounded-lg border border-slate-200 text-slate-700 font-semibold text-xs">
                G Pay
              </span>
            </div>
          </div>
        </div>
      )}

      <GuestOrAuthModal
        isOpen={authModalOpen}
        totalAmount={totalAmount}
        onClose={() => setAuthModalOpen(false)}
        onProceedAsGuest={async (guest) => {
          await initiateRazorpayPayment({ guest, fromModal: true });
        }}
      />
    </div>
  );
}

