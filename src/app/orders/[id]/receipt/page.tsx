"use client";

import React, { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import ReceiptView, { ReceiptData } from "@/components/ReceiptView";
import { ReceiptSkeleton } from "@/components/Skeletons";
import { useAuth } from "@/context/AuthContext";
import { isAdminPortalUser } from "@/lib/permissions";
import { getErrorMessage } from "@/lib/utils";
import { AlertCircle, UserPlus } from "lucide-react";
import Link from "next/link";

export const dynamic = "force-dynamic";

export default function OrderReceiptPage() {
  const params = useParams();
  const orderId = params?.id as string;
  const { user, loading: authLoading } = useAuth();
  const [order, setOrder] = useState<ReceiptData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!orderId) return;
    let active = true;

    fetch(`/api/orders/${orderId}/receipt`, {
      cache: "no-store",
    })
      .then((res) => res.json())
      .then((data) => {
        if (!active) return;
        if (data.order) {
          setOrder(data.order);
          setError(null);
        } else {
          setError(data.error || "Order not found");
        }
      })
      .catch((err: unknown) => {
        if (active) setError(getErrorMessage(err, "Could not retrieve receipt"));
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [orderId]);

  if (loading) {
    return <ReceiptSkeleton />;
  }

  if (error || !order) {
    return (
      <div className="max-w-md mx-auto px-4 py-20 text-center">
        <AlertCircle className="w-12 h-12 text-rose-500 mx-auto mb-3" />
        <h2 className="text-lg font-bold text-slate-900">Receipt Unavailable</h2>
        <p className="text-xs text-slate-600 mt-1 mb-6">{error || "Could not retrieve receipt"}</p>
        <Link
          href="/"
          className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-xs font-semibold text-white rounded-lg"
        >
          Return to Storefront
        </Link>
      </div>
    );
  }

  const isAdminView = Boolean(user && isAdminPortalUser(user));
  const guestBanner =
    !authLoading && !user ? (
      <div className="p-4 sm:px-5 rounded-2xl bg-blue-50/80 border border-blue-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-sm">
        <div className="min-w-0">
          <div className="font-bold text-slate-900">Guest Checkout Receipt</div>
          <p className="text-xs text-slate-600 mt-0.5">
            Sign in or create an account with{" "}
            <span className="font-semibold">{order.user?.email}</span> to link
            this order and request refunds anytime.
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <Link
            href={`/login?redirect=${encodeURIComponent(
              `/orders/${orderId}/receipt`
            )}`}
            className="px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold transition-colors"
          >
            Sign In
          </Link>
          <Link
            href={`/register?redirect=${encodeURIComponent(
              `/orders/${orderId}/receipt`
            )}${
              order.user?.email
                ? `&email=${encodeURIComponent(order.user.email)}`
                : ""
            }`}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold transition-colors"
          >
            <UserPlus className="w-3.5 h-3.5" />
            <span>Create Account</span>
          </Link>
        </div>
      </div>
    ) : undefined;

  return (
    <ReceiptView
      order={order}
      backHref={isAdminView ? "/admin/orders" : user ? "/my-orders" : "/"}
      isAdminView={isAdminView}
      topBanner={guestBanner}
    />
  );
}
