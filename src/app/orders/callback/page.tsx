"use client";

import React, { useEffect, useState, Suspense } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { AlertTriangle } from "lucide-react";
import { CardSkeleton } from "@/components/Skeletons";

function CallbackContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const orderId = searchParams.get("orderId");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!orderId) {
      setErrorMsg("Missing order identifier in callback.");
      return;
    }

    router.replace(`/orders/${orderId}/receipt`);
  }, [orderId, router]);

  if (errorMsg) {
    return (
      <div className="w-full max-w-md rounded-2xl bg-slate-900 border border-slate-800 p-8 shadow-2xl text-center space-y-4">
        <div className="w-12 h-12 rounded-full bg-rose-500/20 text-rose-400 mx-auto flex items-center justify-center">
          <AlertTriangle className="w-7 h-7" />
        </div>
        <h2 className="text-base font-bold text-white">Invalid Order Callback</h2>
        <p className="text-xs text-rose-400">{errorMsg}</p>
        <button
          onClick={() => router.push("/")}
          className="mt-4 px-4 py-2 bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-200 rounded-lg transition-colors"
        >
          Return to Store
        </button>
      </div>
    );
  }

  return <CardSkeleton />;
}

export default function OrderCallbackPage() {
  return (
    <div className="min-h-[calc(100vh-10rem)] flex items-center justify-center p-4">
      <Suspense fallback={<CardSkeleton />}>
        <CallbackContent />
      </Suspense>
    </div>
  );
}
