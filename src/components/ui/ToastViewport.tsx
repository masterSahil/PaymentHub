"use client";

import React from "react";
import { useRouter } from "next/navigation";
import {
  CheckCircle2,
  AlertCircle,
  AlertTriangle,
  Info,
  X,
  ArrowRight,
} from "lucide-react";
import type { ToastItem, ToastType } from "@/context/ToastContext";

const TOAST_STYLES: Record<
  ToastType,
  {
    wrapper: string;
    iconWrap: string;
    title: string;
    Icon: React.ComponentType<{ className?: string }>;
  }
> = {
  success: {
    wrapper: "bg-white border-emerald-200/90 shadow-lg shadow-emerald-950/5",
    iconWrap: "bg-emerald-50 text-emerald-600",
    title: "text-slate-900",
    Icon: CheckCircle2,
  },
  error: {
    wrapper: "bg-white border-rose-200/90 shadow-lg shadow-rose-950/5",
    iconWrap: "bg-rose-50 text-rose-600",
    title: "text-slate-900",
    Icon: AlertCircle,
  },
  warning: {
    wrapper: "bg-white border-amber-200/90 shadow-lg shadow-amber-950/5",
    iconWrap: "bg-amber-50 text-amber-600",
    title: "text-slate-900",
    Icon: AlertTriangle,
  },
  info: {
    wrapper: "bg-white border-blue-200/90 shadow-lg shadow-blue-950/5",
    iconWrap: "bg-blue-50 text-blue-600",
    title: "text-slate-900",
    Icon: Info,
  },
};

export default function ToastViewport({
  toasts,
  onDismiss,
}: {
  toasts: ToastItem[];
  onDismiss: (id: string) => void;
}) {
  const router = useRouter();
  if (toasts.length === 0) return null;

  const handleActivate = (item: ToastItem) => {
    if (!item.href && !item.onAction) return;
    item.onAction?.();
    onDismiss(item.id);
    if (item.href) {
      router.push(item.href);
    }
  };

  return (
    <div
      aria-live="polite"
      aria-label="Notifications"
      className="fixed top-5 right-5 z-[100] flex flex-col gap-2.5 w-[calc(100vw-2.5rem)] max-w-sm pointer-events-none"
    >
      {toasts.map((item) => {
        const meta = TOAST_STYLES[item.type];
        const Icon = meta.Icon;
        const isInteractive = Boolean(item.href || item.onAction);

        return (
          <div
            key={item.id}
            role={item.type === "error" ? "alert" : "status"}
            onClick={isInteractive ? () => handleActivate(item) : undefined}
            className={`pointer-events-auto rounded-2xl border p-3.5 flex items-start gap-3 transition-all animate-in fade-in slide-in-from-top-2 duration-200 ${
              isInteractive ? "cursor-pointer hover:shadow-xl" : ""
            } ${meta.wrapper}`}
          >
            <div
              className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${meta.iconWrap}`}
            >
              <Icon className="w-4 h-4" />
            </div>

            <div className="min-w-0 flex-1 pt-0.5">
              <div className={`text-sm font-semibold leading-snug ${meta.title}`}>
                {item.title}
              </div>
              {item.message && (
                <p className="text-xs text-slate-600 mt-0.5 leading-relaxed break-words [overflow-wrap:anywhere]">
                  {item.message}
                </p>
              )}
              {item.href && (
                <span className="inline-flex items-center gap-1 mt-1.5 text-xs font-semibold text-blue-600 hover:text-blue-700">
                  <span>View details</span>
                  <ArrowRight className="w-3 h-3" />
                </span>
              )}
            </div>

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onDismiss(item.id);
              }}
              aria-label="Dismiss notification"
              className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
}

