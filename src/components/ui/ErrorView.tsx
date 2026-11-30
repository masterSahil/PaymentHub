"use client";

import React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  FileQuestion,
  Home,
  RefreshCw,
  ServerCrash,
  ShieldAlert,
} from "lucide-react";

export interface ErrorViewProps {
  statusCode?: string | number;
  title?: string;
  message?: string;
  digest?: string;
  backHref?: string;
  backLabel?: string;
  homeHref?: string;
  homeLabel?: string;
  onRetry?: () => void;
  variant?: "error" | "not-found" | "forbidden";
}

export default function ErrorView({
  statusCode = "500",
  title = "Something went wrong",
  message = "We hit an unexpected issue while processing your request. Please try again in a moment.",
  digest,
  backHref,
  backLabel = "Go Back",
  homeHref = "/",
  homeLabel = "Back to Home",
  onRetry,
  variant = "error",
}: ErrorViewProps) {
  const router = useRouter();

  const iconConfig =
    variant === "not-found"
      ? {
          bg: "bg-blue-50 text-blue-600 border-blue-200/80",
          badge: "bg-blue-50 text-blue-700 border-blue-200/80",
          Icon: FileQuestion,
        }
      : variant === "forbidden"
      ? {
          bg: "bg-amber-50 text-amber-600 border-amber-200/80",
          badge: "bg-amber-50 text-amber-700 border-amber-200/80",
          Icon: ShieldAlert,
        }
      : String(statusCode).startsWith("5")
      ? {
          bg: "bg-rose-50 text-rose-600 border-rose-200/80",
          badge: "bg-rose-50 text-rose-700 border-rose-200/80",
          Icon: ServerCrash,
        }
      : {
          bg: "bg-rose-50 text-rose-600 border-rose-200/80",
          badge: "bg-rose-50 text-rose-700 border-rose-200/80",
          Icon: AlertTriangle,
        };

  const Icon = iconConfig.Icon;

  return (
    <div className="min-h-[calc(100vh-14rem)] flex items-center justify-center px-4 py-12">
      <div className="w-full max-w-lg bg-white rounded-2xl border border-slate-200/90 p-8 shadow-xs text-center space-y-6">
        <div className="flex flex-col items-center gap-3">
          <div
            className={`w-14 h-14 rounded-2xl border flex items-center justify-center ${iconConfig.bg}`}
          >
            <Icon className="w-7 h-7" />
          </div>

          <span
            className={`px-3 py-1 rounded-full text-xs font-bold border uppercase tracking-wider ${iconConfig.badge}`}
          >
            Error {statusCode}
          </span>
        </div>

        <div className="space-y-2">
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
            {title}
          </h1>
          <p className="text-sm text-slate-600 leading-relaxed break-words [overflow-wrap:anywhere]">
            {message}
          </p>
        </div>

        {digest && (
          <div className="px-3.5 py-2 rounded-xl bg-slate-50 border border-slate-200/80 text-xs text-slate-500 font-mono break-all">
            Reference ID: {digest}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
          {onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold shadow-xs transition-colors cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" />
              <span>Try Again</span>
            </button>
          )}

          {backHref ? (
            <Link
              href={backHref}
              className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold transition-colors ${
                onRetry
                  ? "border border-slate-200 bg-white hover:bg-slate-50 text-slate-700"
                  : "bg-blue-600 hover:bg-blue-700 text-white shadow-xs"
              }`}
            >
              <ArrowLeft className="w-4 h-4" />
              <span>{backLabel}</span>
            </Link>
          ) : (
            <button
              type="button"
              onClick={() => router.back()}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-sm font-semibold transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>{backLabel}</span>
            </button>
          )}

          <Link
            href={homeHref}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-sm font-semibold transition-colors"
          >
            <Home className="w-4 h-4" />
            <span>{homeLabel}</span>
          </Link>
        </div>
      </div>
    </div>
  );
}
