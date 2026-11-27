import React from "react";

/** Shared ApexVault geometric "A" logo mark SVG. */
export function BrandLogoMark({
  className = "w-5 h-5",
}: {
  className?: string;
}) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path d="M12 2L2 22h4.5l2.5-5.5h6l2.5 5.5H22L12 2zm0 6.5l2 4.5h-4l2-4.5z" />
    </svg>
  );
}

