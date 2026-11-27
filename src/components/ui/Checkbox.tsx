"use client";

import React, { useEffect, useRef } from "react";
import { Check, Minus } from "lucide-react";

/** Soft-bordered reusable checkbox supporting checked and indeterminate states. */
export default function Checkbox({
  checked,
  indeterminate = false,
  disabled = false,
  ariaLabel,
  onChange,
}: {
  checked: boolean;
  indeterminate?: boolean;
  disabled?: boolean;
  ariaLabel?: string;
  onChange: (checked: boolean) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (inputRef.current) {
      inputRef.current.indeterminate = indeterminate;
    }
  }, [indeterminate]);

  const isFilled = checked || indeterminate;

  return (
    <span className="relative inline-flex items-center justify-center w-4 h-4 shrink-0 align-middle">
      <input
        ref={inputRef}
        type="checkbox"
        aria-label={ariaLabel}
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
        className={`peer appearance-none w-4 h-4 rounded-[5px] border transition-colors cursor-pointer disabled:cursor-not-allowed disabled:opacity-45 focus:outline-none focus:ring-2 focus:ring-blue-500/20 ${
          isFilled
            ? "bg-blue-600 border-blue-600 hover:bg-blue-700 hover:border-blue-700"
            : "bg-white border-slate-300 hover:border-slate-400"
        }`}
      />
      {isFilled && (
        <span className="pointer-events-none absolute inset-0 flex items-center justify-center text-white">
          {indeterminate && !checked ? (
            <Minus className="w-2.5 h-2.5 stroke-[3]" aria-hidden="true" />
          ) : (
            <Check className="w-2.5 h-2.5 stroke-[3]" aria-hidden="true" />
          )}
        </span>
      )}
    </span>
  );
}

