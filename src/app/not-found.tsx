import React from "react";
import ErrorView from "@/components/ui/ErrorView";

export default function NotFoundPage() {
  return (
    <ErrorView
      variant="not-found"
      statusCode="404"
      title="Page Not Found"
      message="The page you're looking for doesn't exist or may have been moved."
      homeHref="/"
      homeLabel="Return to Storefront"
    />
  );
}
