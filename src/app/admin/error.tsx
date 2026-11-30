"use client";

import React, { useEffect } from "react";
import ErrorView from "@/components/ui/ErrorView";
import { getErrorMessage } from "@/lib/utils";

export default function AdminErrorBoundary({
  error,
  retry,
  reset,
}: {
  error: unknown;
  retry?: () => void;
  reset?: () => void;
}) {
  useEffect(() => {
    console.error("[Admin Error Boundary]", error);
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
    "An unexpected error occurred in the admin workspace."
  );

  return (
    <ErrorView
      statusCode="500"
      title="Admin Module Error"
      message={message}
      digest={digest}
      onRetry={() => (retry ?? reset)?.()}
      homeHref="/admin"
      homeLabel="Back to Dashboard"
    />
  );
}
