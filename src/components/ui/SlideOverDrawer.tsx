"use client";

import React, { useEffect } from "react";
import { X } from "lucide-react";
import { useBodyScrollLock } from "@/hooks/useBodyScrollLock";

interface SlideOverDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  icon?: React.ReactNode;
  maxWidth?: "sm" | "md" | "lg";
  disabledClose?: boolean;
  footer?: React.ReactNode;
  children: React.ReactNode;
}

const WIDTH_CLASSES = {
  sm: "max-w-sm",
  md: "max-w-md",
  lg: "max-w-lg",
};

export default function SlideOverDrawer({
  isOpen,
  onClose,
  title,
  subtitle,
  icon,
  maxWidth = "md",
  disabledClose = false,
  footer,
  children,
}: SlideOverDrawerProps) {
  useBodyScrollLock(isOpen);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !disabledClose) {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, disabledClose, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-900/45 backdrop-blur-xs overscroll-contain"
      onClick={() => {
        if (!disabledClose) onClose();
      }}
    >
      <div
        className={`w-full ${WIDTH_CLASSES[maxWidth]} bg-white h-full shadow-2xl border-l border-slate-200 flex flex-col`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-3.5 border-b border-slate-100 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            {icon && (
              <div className="w-8 h-8 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
                {icon}
              </div>
            )}
            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-bold text-slate-900 leading-tight truncate">
                {title}
              </h2>
              {subtitle && (
                <p className="text-xs text-slate-500 leading-tight truncate">
                  {subtitle}
                </p>
              )}
            </div>
          </div>

          <button
            type="button"
            disabled={disabledClose}
            onClick={onClose}
            aria-label="Close drawer"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 cursor-pointer disabled:opacity-40"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto overscroll-contain">{children}</div>

        {footer && (
          <div className="px-6 py-4 border-t border-slate-200 bg-white shrink-0">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}
