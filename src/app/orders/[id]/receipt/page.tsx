"use client";

import React, { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import ReceiptView, { ReceiptData } from "@/components/ReceiptView";
import { ReceiptSkeleton } from "@/components/Skeletons";
import { useAuth } from "@/context/AuthContext";
import { getErrorMessage } from "@/lib/utils";
import { AlertCircle } from "lucide-react";
import Link from "next/link";

export const dynamic = "force-dynamic";

export default function OrderReceiptPage() {
  const params = useParams();
  const orderId = params?.id as string;
  const { user } = useAuth();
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

  const isAdminView = user?.role === "admin";
  return (
    <ReceiptView
      order={order}
      backHref={isAdminView ? "/admin/orders" : user ? "/my-orders" : "/"}
      isAdminView={isAdminView}
    />
  );
}
