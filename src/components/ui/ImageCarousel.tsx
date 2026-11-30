"use client";

import React, { useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

interface ImageCarouselProps {
  images: string[];
  alt: string;
  fallbackInitial?: string;
  className?: string;
}

/**
 * Reusable responsive image carousel/slider for product cards and previews.
 * Renders a clean single image when 1 URL exists, or an interactive slider
 * with arrow controls, pagination dots, slide counter, and touch swipe for 2+.
 */
export default function ImageCarousel({
  images,
  alt,
  fallbackInitial = "P",
  className = "",
}: ImageCarouselProps) {
  const [activeIndex, setActiveIndex] = useState(0);
  const touchStartX = useRef<number | null>(null);

  const count = images.length;
  const safeIndex = count > 0 ? Math.min(activeIndex, count - 1) : 0;

  if (count === 0) {
    return (
      <div className="w-16 h-16 rounded-2xl bg-blue-100 text-blue-600 flex items-center justify-center font-black text-2xl">
        {fallbackInitial}
      </div>
    );
  }

  if (count === 1) {
    return (
      <img
        src={images[0]}
        alt={alt}
        className={`w-full h-full object-contain group-hover:scale-105 transition-transform duration-300 ${className}`}
      />
    );
  }

  const goPrev = (e?: React.MouseEvent) => {
    e?.stopPropagation();
    setActiveIndex((prev) => (prev === 0 ? count - 1 : prev - 1));
  };

  const goNext = (e?: React.MouseEvent) => {
    e?.stopPropagation();
    setActiveIndex((prev) => (prev + 1) % count);
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartX.current = e.touches[0]?.clientX ?? null;
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (touchStartX.current === null) return;
    const endX = e.changedTouches[0]?.clientX ?? touchStartX.current;
    const delta = endX - touchStartX.current;
    touchStartX.current = null;
    if (Math.abs(delta) < 36) return;
    if (delta < 0) {
      setActiveIndex((prev) => (prev + 1) % count);
    } else {
      setActiveIndex((prev) => (prev === 0 ? count - 1 : prev - 1));
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowLeft") {
      e.preventDefault();
      goPrev();
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      goNext();
    }
  };

  return (
    <div
      tabIndex={0}
      role="region"
      aria-roledescription="carousel"
      aria-label={`${alt} images`}
      onKeyDown={handleKeyDown}
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
      className={`relative w-full h-full overflow-hidden focus:outline-none ${className}`}
    >
      {/* Horizontal Sliding Track */}
      <div
        className="flex h-full w-full transition-transform duration-300 ease-out"
        style={{ transform: `translateX(-${safeIndex * 100}%)` }}
      >
        {images.map((src, idx) => (
          <div
            key={`${src}-${idx}`}
            className="min-w-full h-full flex items-center justify-center p-3"
          >
            <img
              src={src}
              alt={`${alt} (${idx + 1} of ${count})`}
              className="w-full h-full object-contain select-none"
              draggable={false}
            />
          </div>
        ))}
      </div>

      {/* Image Counter Pill (Top-Right) */}
      <span className="absolute top-3 right-3 px-2 py-0.5 rounded-lg bg-slate-900/65 text-white text-[11px] font-semibold tabular-nums backdrop-blur-xs pointer-events-none">
        {safeIndex + 1}/{count}
      </span>

      {/* Previous / Next Controls */}
      <button
        type="button"
        onClick={goPrev}
        aria-label="Previous image"
        className="absolute left-2 top-1/2 -translate-y-1/2 w-7 h-7 rounded-full bg-white/90 hover:bg-white border border-slate-200/90 text-slate-700 hover:text-blue-600 shadow-sm flex items-center justify-center opacity-100 sm:opacity-0 sm:group-hover:opacity-100 focus-visible:opacity-100 transition-all cursor-pointer"
      >
        <ChevronLeft className="w-4 h-4" />
      </button>

      <button
        type="button"
        onClick={goNext}
        aria-label="Next image"
        className="absolute right-2 top-1/2 -translate-y-1/2 w-7 h-7 rounded-full bg-white/90 hover:bg-white border border-slate-200/90 text-slate-700 hover:text-blue-600 shadow-sm flex items-center justify-center opacity-100 sm:opacity-0 sm:group-hover:opacity-100 focus-visible:opacity-100 transition-all cursor-pointer"
      >
        <ChevronRight className="w-4 h-4" />
      </button>

      {/* Bottom Pagination Dots */}
      <div className="absolute bottom-2.5 left-1/2 -translate-x-1/2 flex items-center gap-1.5 px-2 py-1 rounded-full bg-white/85 backdrop-blur-xs border border-slate-200/70 shadow-2xs">
        {images.map((_, idx) => {
          const isActive = idx === safeIndex;
          return (
            <button
              key={idx}
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setActiveIndex(idx);
              }}
              aria-label={`View image ${idx + 1}`}
              aria-current={isActive ? "true" : undefined}
              className={`h-1.5 rounded-full transition-all cursor-pointer ${
                isActive
                  ? "w-4 bg-blue-600"
                  : "w-1.5 bg-slate-300 hover:bg-slate-400"
              }`}
            />
          );
        })}
      </div>
    </div>
  );
}

