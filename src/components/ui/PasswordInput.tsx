"use client";

import React, { useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { getInputClassName } from "@/components/ui/FormField";

interface PasswordInputProps
  extends Omit<React.InputHTMLAttributes<HTMLInputElement>, "type"> {
  hasError?: boolean;
  leftIcon?: React.ReactNode;
}

/**
 * Reusable password input with an accessible show/hide eye toggle button.
 */
export default function PasswordInput({
  hasError = false,
  leftIcon,
  className = "",
  disabled,
  ...props
}: PasswordInputProps) {
  const [visible, setVisible] = useState(false);

  const paddingClass = `${leftIcon ? "pl-9" : ""} pr-10 ${className}`.trim();

  return (
    <div className="relative">
      {leftIcon && (
        <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 flex items-center justify-center">
          {leftIcon}
        </span>
      )}
      <input
        {...props}
        type={visible ? "text" : "password"}
        disabled={disabled}
        className={getInputClassName(hasError, paddingClass)}
      />
      <button
        type="button"
        disabled={disabled}
        onClick={() => setVisible((prev) => !prev)}
        aria-label={visible ? "Hide password" : "Show password"}
        aria-pressed={visible}
        title={visible ? "Hide password" : "Show password"}
        className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/30 transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
      >
        {visible ? (
          <EyeOff className="w-4 h-4" />
        ) : (
          <Eye className="w-4 h-4" />
        )}
      </button>
    </div>
  );
}

