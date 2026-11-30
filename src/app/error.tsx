"use client";

import React, { useEffect } from "react";
import ErrorView from "@/components/ui/ErrorView";
import { getErrorMessage } from "@/lib/utils";

export default function AppErrorBoundary({
  error,
  retry,
  reset,
}: {
  error: unknown;
  retry?: () => void;
  reset?: () => void;
}) {
  useEffect(() => {
    console.error("[App Error Boundary]", error);
  }, [error]);

  const digest =
    error &&
    typeof error === "object" &&
    "digest" in error &&
    typeof (error as { digest?: unknown }).digest === "string"
      ? (error as { digest: string }).digest
      : undefined;

  const message = getErrorMessage(
    error,
    "An unexpected application error occurred. Please try again."
  );

  return (
    <ErrorView
      statusCode="500"
      title="Something went wrong"
      message={message}
      digest={digest}
      onRetry={() => (retry ?? reset)?.()}
      homeHref="/"
      homeLabel="Back to Storefront"
    />
  );
}
