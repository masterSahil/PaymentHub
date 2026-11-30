"use client";

import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { MoreVertical } from "lucide-react";

export interface ActionMenuItem {
  label: string;
  icon?: React.ReactNode;
  href?: string;
  newTab?: boolean;
  onClick?: () => void;
  variant?: "default" | "primary" | "danger";
  hidden?: boolean;
}

interface ActionMenuProps {
  items: ActionMenuItem[];
  ariaLabel?: string;
}

const VARIANT_CLASSES: Record<NonNullable<ActionMenuItem["variant"]>, string> = {
  default: "text-slate-700 hover:bg-slate-50 hover:text-slate-900",
  primary: "text-blue-700 hover:bg-blue-50/80 font-semibold",
  danger: "text-rose-700 hover:bg-rose-50/80 font-semibold",
};

export default function ActionMenu({
  items,
  ariaLabel = "Row actions",
}: ActionMenuProps) {
  const visibleItems = items.filter((item) => !item.hidden);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState<{
    top: number;
    right: number;
    openUpward: boolean;
  }>({ top: 0, right: 0, openUpward: false });

  useEffect(() => {
    if (!open) return;

    const handleClose = () => setOpen(false);
    const handlePointerDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        menuRef.current?.contains(target) ||
        triggerRef.current?.contains(target)
      ) {
        return;
      }
      setOpen(false);
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };

    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    window.addEventListener("scroll", handleClose, true);
    window.addEventListener("resize", handleClose);

    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("scroll", handleClose, true);
      window.removeEventListener("resize", handleClose);
    };
  }, [open]);

  if (visibleItems.length === 0) return null;

  const handleToggle = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    if (open) {
      setOpen(false);
      return;
    }

    const rect = triggerRef.current?.getBoundingClientRect();
    if (!rect) return;

    const estimatedMenuHeight = visibleItems.length * 38 + 16;
    const spaceBelow = window.innerHeight - rect.bottom;
    const openUpward =
      spaceBelow < estimatedMenuHeight && rect.top > estimatedMenuHeight;

    setCoords({
      top: openUpward ? rect.top - 6 : rect.bottom + 6,
      right: Math.max(12, window.innerWidth - rect.right),
      openUpward,
    });
    setOpen(true);
  };

  return (
    <div
      className="inline-flex justify-end"
      data-no-row-click="true"
      onClick={(e) => e.stopPropagation()}
    >
      <button
        ref={triggerRef}
        type="button"
        onClick={handleToggle}
        aria-label={ariaLabel}
        aria-expanded={open}
        aria-haspopup="menu"
        className={`p-1.5 rounded-lg border transition-colors cursor-pointer ${
          open
            ? "border-slate-300 bg-slate-100 text-slate-900"
            : "border-slate-200 bg-white hover:bg-slate-50 text-slate-600"
        }`}
      >
        <MoreVertical className="w-4 h-4" />
      </button>

      {open &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            ref={menuRef}
            role="menu"
            style={{
              position: "fixed",
              top: coords.top,
              right: coords.right,
              transform: coords.openUpward ? "translateY(-100%)" : undefined,
            }}
            className="z-50 w-48 rounded-xl bg-white border border-slate-200 shadow-lg shadow-slate-900/10 py-1.5 text-sm"
          >
            {visibleItems.map((item) => {
              const colorClass = VARIANT_CLASSES[item.variant || "default"];

              if (item.href) {
                if (item.newTab) {
                  return (
                    <a
                      key={item.label}
                      href={item.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      role="menuitem"
                      onClick={() => setOpen(false)}
                      className={`w-full px-3.5 py-2 flex items-center gap-2 transition-colors ${colorClass}`}
                    >
                      {item.icon && <span className="shrink-0">{item.icon}</span>}
                      <span className="truncate">{item.label}</span>
                    </a>
                  );
                }

                return (
                  <Link
                    key={item.label}
                    href={item.href}
                    role="menuitem"
                    onClick={() => setOpen(false)}
                    className={`w-full px-3.5 py-2 flex items-center gap-2 transition-colors ${colorClass}`}
                  >
                    {item.icon && <span className="shrink-0">{item.icon}</span>}
                    <span className="truncate">{item.label}</span>
                  </Link>
                );
              }

              return (
                <button
                  key={item.label}
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setOpen(false);
                    item.onClick?.();
                  }}
                  className={`w-full px-3.5 py-2 flex items-center gap-2 text-left transition-colors cursor-pointer ${colorClass}`}
                >
                  {item.icon && <span className="shrink-0">{item.icon}</span>}
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </div>,
          document.body
        )}
    </div>
  );
}
