"use client";

import React, { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Check, ChevronDown, X } from "lucide-react";

export interface FilterSelectOption {
  value: string;
  label: string;
}

interface FilterSelectProps {
  value: string;
  onChange: (value: string) => void;
  options: FilterSelectOption[];
  ariaLabel: string;
  placeholder?: string;
  icon?: React.ReactNode;
  disabled?: boolean;
  fullWidth?: boolean;
  compact?: boolean;
  clearValue?: string;
  className?: string;
  menuMinWidth?: number;
}

/** Custom reusable dropdown select component matching the admin design system. */
export default function FilterSelect({
  value,
  onChange,
  options,
  ariaLabel,
  placeholder = "Select option",
  icon,
  disabled = false,
  fullWidth = false,
  compact = false,
  clearValue,
  className = "",
  menuMinWidth,
}: FilterSelectProps) {
  const listboxId = useId();
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState<{
    top: number;
    left: number;
    minWidth: number;
    openUpward: boolean;
  }>({ top: 0, left: 0, minWidth: 160, openUpward: false });

  const selectedOption = options.find((opt) => opt.value === value);

  useEffect(() => {
    if (!open) return;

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

    const handleScroll = (e: Event) => {
      if (menuRef.current?.contains(e.target as Node)) return;
      setOpen(false);
    };

    const handleResize = () => setOpen(false);

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };

    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    window.addEventListener("scroll", handleScroll, true);
    window.addEventListener("resize", handleResize);

    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("scroll", handleScroll, true);
      window.removeEventListener("resize", handleResize);
    };
  }, [open]);

  const handleToggle = () => {
    if (disabled) return;
    if (open) {
      setOpen(false);
      return;
    }

    const rect = triggerRef.current?.getBoundingClientRect();
    if (!rect) return;

    const estimatedMenuHeight = Math.min(options.length, 8) * 34 + 14;
    const spaceBelow = window.innerHeight - rect.bottom;
    const openUpward =
      spaceBelow < estimatedMenuHeight && rect.top > estimatedMenuHeight;

    const targetMinWidth =
      menuMinWidth ??
      (compact ? Math.max(rect.width, 72) : Math.max(rect.width, 168));
    const clampedLeft = Math.min(
      Math.max(12, rect.left),
      Math.max(12, window.innerWidth - targetMinWidth - 12)
    );

    setCoords({
      top: openUpward ? rect.top - 6 : rect.bottom + 6,
      left: clampedLeft,
      minWidth: targetMinWidth,
      openUpward,
    });
    setOpen(true);
  };

  const resolvedClearValue =
    clearValue !== undefined
      ? clearValue
      : !compact && !fullWidth
      ? options.find((opt) => opt.value === "all" || opt.value === "All")?.value
      : undefined;

  const isFilterActive =
    resolvedClearValue !== undefined && value !== resolvedClearValue;

  const handleClear = (e?: React.MouseEvent | React.KeyboardEvent) => {
    e?.stopPropagation();
    if (resolvedClearValue === undefined || disabled) return;
    setOpen(false);
    onChange(resolvedClearValue);
  };

  const triggerSizeClasses = compact
    ? "w-full justify-between h-8 px-2.5 gap-1.5 rounded-lg bg-white hover:bg-slate-50 font-semibold tabular-nums text-xs"
    : fullWidth
    ? "w-full justify-between px-3.5 py-2.5 gap-2 rounded-xl bg-white hover:bg-slate-50/70 font-medium text-sm"
    : "w-full justify-between px-3.5 py-2 gap-2.5 rounded-xl font-medium text-sm";

  const triggerColorClasses = isFilterActive
    ? "border-blue-300 bg-blue-50/60 text-blue-700"
    : open
    ? "border-blue-400 bg-white text-slate-700 ring-2 ring-blue-500/15"
    : "border-slate-200 bg-slate-50/70 hover:bg-white text-slate-700";

  return (
    <div className={`relative ${fullWidth ? "w-full" : "inline-block"} ${className}`}>
      <button
        ref={triggerRef}
        type="button"
        role="combobox"
        aria-label={ariaLabel}
        aria-controls={listboxId}
        aria-haspopup="listbox"
        aria-expanded={open}
        disabled={disabled}
        onClick={handleToggle}
        className={`inline-flex items-center border focus:outline-none focus:ring-2 focus:ring-blue-500/20 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed transition-colors ${triggerColorClasses} ${triggerSizeClasses}`}
      >
        <span className="inline-flex items-center gap-1.5 min-w-0">
          {icon && (
            <span
              className={`shrink-0 ${
                isFilterActive ? "text-blue-600" : "text-slate-400"
              }`}
            >
              {icon}
            </span>
          )}
          <span className="inline-grid items-center min-w-0 text-left">
            <span
              className={`col-start-1 row-start-1 truncate ${
                selectedOption ? "" : "text-slate-400"
              }`}
            >
              {selectedOption?.label ?? placeholder}
            </span>
            {!fullWidth && (
              <span
                aria-hidden="true"
                className="col-start-1 row-start-1 invisible h-0 overflow-hidden whitespace-nowrap pointer-events-none select-none flex flex-col"
              >
                {!compact && (!selectedOption || options.length === 0) && (
                  <span>{placeholder}</span>
                )}
                {options.map((opt) => (
                  <span key={opt.value}>{opt.label}</span>
                ))}
              </span>
            )}
          </span>
        </span>
        {isFilterActive ? (
          <span
            role="button"
            tabIndex={0}
            aria-label={`Reset ${ariaLabel}`}
            title="Clear filter"
            onClick={handleClear}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                handleClear(e);
              }
            }}
            className="p-0.5 rounded-md hover:bg-blue-100 text-blue-600 transition-colors shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </span>
        ) : (
          <ChevronDown
            aria-hidden="true"
            className={`w-3.5 h-3.5 text-slate-400 shrink-0 transition-transform duration-150 ${
              open ? "rotate-180 text-slate-600" : ""
            }`}
          />
        )}
      </button>

      {open &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            ref={menuRef}
            id={listboxId}
            role="listbox"
            aria-label={ariaLabel}
            style={{
              position: "fixed",
              top: coords.top,
              left: coords.left,
              minWidth: coords.minWidth,
              transform: coords.openUpward ? "translateY(-100%)" : undefined,
            }}
            className="z-[70] max-h-64 overflow-y-auto rounded-xl bg-white border border-slate-200 shadow-lg py-1.5"
          >
            {options.map((opt) => {
              const isSelected = opt.value === value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  onClick={() => {
                    setOpen(false);
                    if (opt.value !== value) {
                      onChange(opt.value);
                    }
                  }}
                  className={`w-full flex items-center justify-between gap-3 px-3.5 py-2 text-sm text-left cursor-pointer transition-colors ${
                    isSelected
                      ? "bg-blue-50/80 text-blue-700 font-semibold"
                      : "text-slate-700 hover:bg-slate-50 hover:text-slate-900 font-medium"
                  }`}
                >
                  <span className="truncate">{opt.label}</span>
                  {isSelected && (
                    <Check
                      aria-hidden="true"
                      className="w-3.5 h-3.5 text-blue-600 shrink-0"
                    />
                  )}
                </button>
              );
            })}
          </div>,
          document.body
        )}
    </div>
  );
}
