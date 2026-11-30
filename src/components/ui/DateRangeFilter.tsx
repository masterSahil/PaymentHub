"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  Calendar as CalendarIcon,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  X,
} from "lucide-react";
import type {
  DateRangePreset,
  DateRangeValue,
} from "@/hooks/useAdminTableState";

interface DateRangeFilterProps {
  value: DateRangeValue;
  onChange: (next: DateRangeValue) => void;
  ariaLabel?: string;
  className?: string;
}

const WEEKDAYS = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];
const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

function toYmd(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function parseYmd(ymd: string): Date | null {
  const parts = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd);
  if (!parts) return null;
  const d = new Date(Number(parts[1]), Number(parts[2]) - 1, Number(parts[3]));
  return Number.isNaN(d.getTime()) ? null : d;
}

function formatYmdLabel(ymd: string): string {
  const d = parseYmd(ymd);
  if (!d) return ymd;
  return d.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function getDisplayLabel(value: DateRangeValue): string {
  if (value.preset === "last_week") return "Last Week";
  if (value.preset === "last_month") return "Last Month";
  if (value.preset === "custom" && value.startDate) {
    if (!value.endDate || value.startDate === value.endDate) {
      return formatYmdLabel(value.startDate);
    }
    return `${formatYmdLabel(value.startDate)} – ${formatYmdLabel(
      value.endDate
    )}`;
  }
  return "All Dates";
}

function buildCalendarDays(year: number, month: number): Array<{
  ymd: string;
  day: number;
  inCurrentMonth: boolean;
}> {
  const firstDayOfMonth = new Date(year, month, 1);
  const startOffset = firstDayOfMonth.getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const daysInPrevMonth = new Date(year, month, 0).getDate();

  const cells: Array<{ ymd: string; day: number; inCurrentMonth: boolean }> = [];

  // Leading days from previous month
  for (let i = startOffset - 1; i >= 0; i--) {
    const dayNum = daysInPrevMonth - i;
    const d = new Date(year, month - 1, dayNum);
    cells.push({ ymd: toYmd(d), day: dayNum, inCurrentMonth: false });
  }

  // Current month days
  for (let dayNum = 1; dayNum <= daysInMonth; dayNum++) {
    const d = new Date(year, month, dayNum);
    cells.push({ ymd: toYmd(d), day: dayNum, inCurrentMonth: true });
  }

  // Trailing days to complete 6 rows (42 cells) or clean 5-row grid
  const remainder = cells.length % 7;
  if (remainder !== 0) {
    const needed = 7 - remainder;
    for (let dayNum = 1; dayNum <= needed; dayNum++) {
      const d = new Date(year, month + 1, dayNum);
      cells.push({ ymd: toYmd(d), day: dayNum, inCurrentMonth: false });
    }
  }

  return cells;
}

/**
 * Reusable date-range filter with presets (All Time, Last Week, Last Month, Custom)
 * and an interactive calendar supporting single-date or start-to-end date range selection.
 */
export default function DateRangeFilter({
  value,
  onChange,
  ariaLabel = "Filter by date",
  className = "",
}: DateRangeFilterProps) {
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);

  const [open, setOpen] = useState(false);
  const [showCalendar, setShowCalendar] = useState(value.preset === "custom");
  const [draftStart, setDraftStart] = useState(value.startDate);
  const [draftEnd, setDraftEnd] = useState(value.endDate);

  const initialAnchor = useMemo(() => {
    const parsed = value.startDate ? parseYmd(value.startDate) : null;
    return parsed ?? new Date();
  }, [value.startDate]);

  const [viewYear, setViewYear] = useState(initialAnchor.getFullYear());
  const [viewMonth, setViewMonth] = useState(initialAnchor.getMonth());
  const [coords, setCoords] = useState<{
    top: number;
    left: number;
    openUpward: boolean;
  }>({ top: 0, left: 0, openUpward: false });

  const todayYmd = useMemo(() => toYmd(new Date()), []);
  const calendarDays = useMemo(
    () => buildCalendarDays(viewYear, viewMonth),
    [viewYear, viewMonth]
  );

  useEffect(() => {
    if (!open) return;

    const handlePointerDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        popoverRef.current?.contains(target) ||
        triggerRef.current?.contains(target)
      ) {
        return;
      }
      setOpen(false);
    };

    const handleScroll = (e: Event) => {
      if (popoverRef.current?.contains(e.target as Node)) return;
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

  const openPopover = () => {
    if (open) {
      setOpen(false);
      return;
    }

    const rect = triggerRef.current?.getBoundingClientRect();
    if (!rect) return;

    const anchor = (value.startDate ? parseYmd(value.startDate) : null) ?? new Date();
    setViewYear(anchor.getFullYear());
    setViewMonth(anchor.getMonth());
    setDraftStart(value.startDate);
    setDraftEnd(value.endDate);
    setShowCalendar(value.preset === "custom");

    const estimatedWidth = value.preset === "custom" ? 316 : 224;
    const estimatedHeight = value.preset === "custom" ? 410 : 210;
    const spaceBelow = window.innerHeight - rect.bottom;
    const openUpward =
      spaceBelow < estimatedHeight && rect.top > estimatedHeight;
    const clampedLeft = Math.min(
      Math.max(12, rect.left),
      Math.max(12, window.innerWidth - estimatedWidth - 12)
    );

    setCoords({
      top: openUpward ? rect.top - 6 : rect.bottom + 6,
      left: clampedLeft,
      openUpward,
    });
    setOpen(true);
  };

  const handleSelectPreset = (preset: DateRangePreset) => {
    if (preset === "custom") {
      setShowCalendar(true);
      const rect = triggerRef.current?.getBoundingClientRect();
      if (rect) {
        const clampedLeft = Math.min(
          Math.max(12, rect.left),
          Math.max(12, window.innerWidth - 316 - 12)
        );
        const spaceBelow = window.innerHeight - rect.bottom;
        const openUpward = spaceBelow < 410 && rect.top > 410;
        setCoords({
          top: openUpward ? rect.top - 6 : rect.bottom + 6,
          left: clampedLeft,
          openUpward,
        });
      }
      return;
    }

    setOpen(false);
    setShowCalendar(false);
    onChange({ preset, startDate: "", endDate: "" });
  };

  const handleDayClick = (ymd: string) => {
    if (!draftStart || (draftStart && draftEnd && draftStart !== draftEnd)) {
      setDraftStart(ymd);
      setDraftEnd("");
      return;
    }

    if (draftStart === ymd && !draftEnd) {
      setDraftEnd(ymd);
      return;
    }

    if (ymd < draftStart) {
      setDraftEnd(draftStart);
      setDraftStart(ymd);
    } else {
      setDraftEnd(ymd);
    }
  };

  const handleApplyCustom = () => {
    if (!draftStart) return;
    onChange({
      preset: "custom",
      startDate: draftStart,
      endDate: draftEnd || draftStart,
    });
    setOpen(false);
  };

  const handleClear = (e?: React.MouseEvent | React.KeyboardEvent) => {
    e?.stopPropagation();
    setDraftStart("");
    setDraftEnd("");
    setShowCalendar(false);
    setOpen(false);
    onChange({ preset: "all", startDate: "", endDate: "" });
  };

  const handlePrevMonth = () => {
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const isActive = value.preset !== "all";
  const label = getDisplayLabel(value);
  const rangeStart = draftStart;
  const rangeEnd = draftEnd || draftStart;

  return (
    <div className={`relative inline-block ${className}`}>
      <button
        ref={triggerRef}
        type="button"
        aria-label={ariaLabel}
        aria-expanded={open}
        aria-haspopup="dialog"
        onClick={openPopover}
        className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border text-sm font-medium transition-colors cursor-pointer ${
          open || isActive
            ? "border-blue-300 bg-blue-50/60 text-blue-700"
            : "border-slate-200 bg-slate-50/70 hover:bg-white text-slate-700"
        }`}
      >
        <CalendarIcon
          className={`w-4 h-4 shrink-0 ${
            isActive ? "text-blue-600" : "text-slate-400"
          }`}
        />
        <span className="truncate max-w-[200px]">{label}</span>
        {isActive ? (
          <span
            role="button"
            tabIndex={0}
            aria-label="Clear date filter"
            title="Clear date filter"
            onClick={handleClear}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                handleClear(e);
              }
            }}
            className="p-0.5 rounded-md hover:bg-blue-100 text-blue-600 transition-colors"
          >
            <X className="w-3.5 h-3.5" />
          </span>
        ) : (
          <ChevronDown
            className={`w-4 h-4 text-slate-400 transition-transform ${
              open ? "rotate-180" : ""
            }`}
          />
        )}
      </button>

      {open &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            ref={popoverRef}
            role="dialog"
            aria-label="Date range filter"
            style={{
              position: "fixed",
              top: coords.top,
              left: coords.left,
              transform: coords.openUpward ? "translateY(-100%)" : undefined,
            }}
            className={`z-50 rounded-2xl bg-white border border-slate-200 shadow-xl shadow-slate-900/10 overflow-hidden ${
              showCalendar ? "w-[316px]" : "w-56"
            }`}
          >
            {/* Preset Options */}
            <div className="p-2 space-y-1 border-b border-slate-100">
              {(
                [
                  { key: "all", label: "All Time" },
                  { key: "last_week", label: "Last Week (7 days)" },
                  { key: "last_month", label: "Last Month (30 days)" },
                  { key: "custom", label: "Custom Date / Range" },
                ] as const
              ).map((opt) => {
                const selected =
                  opt.key === "custom"
                    ? showCalendar || value.preset === "custom"
                    : !showCalendar && value.preset === opt.key;
                return (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => handleSelectPreset(opt.key)}
                    className={`w-full px-3 py-2 rounded-xl text-left text-xs font-semibold flex items-center justify-between transition-colors cursor-pointer ${
                      selected
                        ? "bg-blue-50 text-blue-700"
                        : "text-slate-700 hover:bg-slate-50"
                    }`}
                  >
                    <span>{opt.label}</span>
                    {opt.key === "custom" && (
                      <CalendarIcon className="w-3.5 h-3.5 text-slate-400" />
                    )}
                  </button>
                );
              })}
            </div>

            {/* Interactive Calendar for Single Date or Range */}
            {showCalendar && (
              <div className="p-3.5 space-y-3">
                {/* Month / Year Navigation */}
                <div className="flex items-center justify-between">
                  <button
                    type="button"
                    onClick={handlePrevMonth}
                    aria-label="Previous month"
                    className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-600 cursor-pointer"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                  </button>

                  <div className="text-xs font-bold text-slate-900">
                    {MONTHS[viewMonth]} {viewYear}
                  </div>

                  <button
                    type="button"
                    onClick={handleNextMonth}
                    aria-label="Next month"
                    className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-600 cursor-pointer"
                  >
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>

                {/* Weekday Header */}
                <div className="grid grid-cols-7 gap-1 text-center">
                  {WEEKDAYS.map((day) => (
                    <span
                      key={day}
                      className="text-[11px] font-semibold text-slate-400 py-1"
                    >
                      {day}
                    </span>
                  ))}
                </div>

                {/* Days Grid */}
                <div className="grid grid-cols-7 gap-1">
                  {calendarDays.map((cell) => {
                    const isStart = Boolean(rangeStart && cell.ymd === rangeStart);
                    const isEnd = Boolean(rangeEnd && cell.ymd === rangeEnd);
                    const isSelectedEndpoint = isStart || isEnd;
                    const isInRange = Boolean(
                      rangeStart &&
                        rangeEnd &&
                        cell.ymd > rangeStart &&
                        cell.ymd < rangeEnd
                    );
                    const isToday = cell.ymd === todayYmd;

                    return (
                      <button
                        key={cell.ymd}
                        type="button"
                        onClick={() => handleDayClick(cell.ymd)}
                        className={`h-8 w-full rounded-lg text-xs font-semibold transition-colors cursor-pointer tabular-nums relative ${
                          isSelectedEndpoint
                            ? "bg-blue-600 text-white shadow-2xs"
                            : isInRange
                            ? "bg-blue-50 text-blue-700"
                            : cell.inCurrentMonth
                            ? "text-slate-700 hover:bg-slate-100"
                            : "text-slate-300 hover:bg-slate-50"
                        }`}
                      >
                        {cell.day}
                        {isToday && !isSelectedEndpoint && (
                          <span className="absolute bottom-1 left-1/2 -translate-x-1/2 w-1 h-1 rounded-full bg-blue-500" />
                        )}
                      </button>
                    );
                  })}
                </div>

                {/* Selected Feedback */}
                <div className="px-2.5 py-2 rounded-xl bg-slate-50 border border-slate-200/70 text-[11px] text-slate-600 flex items-center justify-between gap-2">
                  <span className="truncate font-medium">
                    {!draftStart
                      ? "Select a date or start → end range"
                      : !draftEnd || draftStart === draftEnd
                      ? `Date: ${formatYmdLabel(draftStart)}`
                      : `${formatYmdLabel(draftStart)} → ${formatYmdLabel(
                          draftEnd
                        )}`}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      const d = new Date();
                      setViewYear(d.getFullYear());
                      setViewMonth(d.getMonth());
                      setDraftStart(todayYmd);
                      setDraftEnd(todayYmd);
                    }}
                    className="text-blue-600 hover:text-blue-700 font-semibold shrink-0 cursor-pointer"
                  >
                    Today
                  </button>
                </div>

                {/* Footer Buttons (Right-aligned) */}
                <div className="pt-2 border-t border-slate-100 flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => handleClear()}
                    className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-600 cursor-pointer"
                  >
                    Clear
                  </button>
                  <button
                    type="button"
                    disabled={!draftStart}
                    onClick={handleApplyCustom}
                    className="px-3.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold disabled:opacity-45 cursor-pointer disabled:cursor-not-allowed"
                  >
                    Apply
                  </button>
                </div>
              </div>
            )}
          </div>,
          document.body
        )}
    </div>
  );
}

