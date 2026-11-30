"use client";

import React, { useEffect, useRef, useState } from "react";
import { Check, Copy } from "lucide-react";

interface CopyButtonProps {
  value: string;
  label?: string;
  className?: string;
  iconClassName?: string;
}

/**
 * Reusable inline copy-to-clipboard icon button.
 * Stops event propagation so it can safely sit inside clickable table rows or links.
 */
export default function CopyButton({
  value,
  label = "Copy",
  className = "",
  iconClassName = "w-3.5 h-3.5",
}: CopyButtonProps) {
  const [copied, setCopied] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  if (!value) return null;

  const handleCopy = async (e: React.MouseEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.stopPropagation();

    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(value);
      } else {
        const textarea = document.createElement("textarea");
        textarea.value = value;
        textarea.setAttribute("readonly", "");
        textarea.style.position = "fixed";
        textarea.style.opacity = "0";
        document.body.appendChild(textarea);
        textarea.select();
        document.execCommand("copy");
        document.body.removeChild(textarea);
      }
      setCopied(true);
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => setCopied(false), 1800);
    } catch (err) {
      console.error("[CopyButton Error]", err);
    }
  };

  return (
    <button
      type="button"
      data-no-row-click="true"
      onClick={handleCopy}
      aria-label={copied ? `${label} copied` : `Copy ${label}`}
      title={copied ? "Copied!" : `Copy ${label}`}
      className={`inline-flex items-center justify-center p-1 rounded-md text-slate-400 hover:text-blue-600 hover:bg-blue-50/80 transition-colors cursor-pointer shrink-0 print:hidden ${
        copied ? "text-emerald-600 bg-emerald-50 hover:text-emerald-600 hover:bg-emerald-50" : ""
      } ${className}`}
    >
      {copied ? (
        <Check className={iconClassName} />
      ) : (
        <Copy className={iconClassName} />
      )}
    </button>
  );
}

