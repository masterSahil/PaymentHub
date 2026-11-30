"use client";

import React, { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import ErrorView from "@/components/ui/ErrorView";
import { CardSkeleton } from "@/components/Skeletons";
import { sanitizeErrorText, sanitizeRedirectPath } from "@/lib/utils";

function ErrorPageContent() {
  const searchParams = useSearchParams();
  const rawStatus = searchParams.get("status") || "500";
  const statusCode = /^\d{3}$/.test(rawStatus) ? rawStatus : "500";
  const title =
    searchParams.get("title")?.trim() ||
    (statusCode === "403"
      ? "Access Denied"
      : statusCode === "404"
      ? "Not Found"
      : "Service Error");
  const message = sanitizeErrorText(
    searchParams.get("message"),
    "We encountered an unexpected server issue. Please try again in a moment."
  );
  const backHref = searchParams.get("back")
    ? sanitizeRedirectPath(searchParams.get("back"), "/")
    : undefined;

  return (
    <ErrorView
      variant={
        statusCode === "404"
          ? "not-found"
          : statusCode === "403"
          ? "forbidden"
          : "error"
      }
      statusCode={statusCode}
      title={title}
      message={message}
      backHref={backHref}
      backLabel="Try Again"
      homeHref="/"
      homeLabel="Back to Home"
    />
  );
}

export default function DedicatedErrorPage() {
  return (
    <Suspense
      fallback={
        <div className="max-w-lg mx-auto px-4 py-12">
          <CardSkeleton />
        </div>
      }
    >
      <ErrorPageContent />
    </Suspense>
  );
}
