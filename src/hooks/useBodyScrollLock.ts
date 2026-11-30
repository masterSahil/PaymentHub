"use client";

import { useEffect } from "react";

interface SavedElementScrollState {
  element: HTMLElement;
  overflow: string;
  paddingRight: string;
  overscrollBehavior: string;
}

let activeLockCount = 0;
let savedStates: SavedElementScrollState[] = [];

function getHorizontalBorderWidth(element: HTMLElement): number {
  const computed = window.getComputedStyle(element);
  const left = parseFloat(computed.borderLeftWidth) || 0;
  const right = parseFloat(computed.borderRightWidth) || 0;
  return left + right;
}

function lockElement(
  element: HTMLElement,
  scrollbarWidth: number
): SavedElementScrollState {
  const state: SavedElementScrollState = {
    element,
    overflow: element.style.overflow,
    paddingRight: element.style.paddingRight,
    overscrollBehavior: element.style.overscrollBehavior,
  };

  if (scrollbarWidth > 0) {
    const currentPaddingRight =
      parseFloat(window.getComputedStyle(element).paddingRight) || 0;
    element.style.paddingRight = `${currentPaddingRight + scrollbarWidth}px`;
  }

  element.style.overflow = "hidden";
  element.style.overscrollBehavior = "contain";
  return state;
}

/**
 * Acquires a reference-counted background scroll lock across the document root,
 * body, and any marked layout scroll containers (`[data-scroll-lock-target]`).
 * Compensates for disappearing scrollbars to prevent horizontal layout shift.
 */
export function acquireScrollLock(): () => void {
  if (typeof document === "undefined") {
    return () => {};
  }

  if (activeLockCount === 0) {
    const docEl = document.documentElement;
    const body = document.body;
    const docScrollbarWidth = Math.max(0, window.innerWidth - docEl.clientWidth);

    const targets = new Set<HTMLElement>([docEl, body]);
    document
      .querySelectorAll<HTMLElement>("[data-scroll-lock-target]")
      .forEach((el) => targets.add(el));

    savedStates = [];
    targets.forEach((el) => {
      if (el === docEl) {
        // Measure scrollbar on document before locking, compensate on body
        savedStates.push(lockElement(docEl, 0));
      } else if (el === body) {
        savedStates.push(lockElement(body, docScrollbarWidth));
      } else {
        const containerBarWidth = Math.max(
          0,
          el.offsetWidth - el.clientWidth - getHorizontalBorderWidth(el)
        );
        savedStates.push(lockElement(el, containerBarWidth));
      }
    });

    docEl.setAttribute("data-scroll-locked", "true");
  }

  activeLockCount += 1;

  let released = false;
  return () => {
    if (released) return;
    released = true;

    activeLockCount = Math.max(0, activeLockCount - 1);
    if (activeLockCount === 0) {
      for (const state of savedStates) {
        state.element.style.overflow = state.overflow;
        state.element.style.paddingRight = state.paddingRight;
        state.element.style.overscrollBehavior = state.overscrollBehavior;
      }
      savedStates = [];
      document.documentElement.removeAttribute("data-scroll-locked");
    }
  };
}

/**
 * Locks background page and workspace scrolling whenever `isLocked` is true.
 * Safe for nested/stacked overlays via reference counting and automatic cleanup.
 */
export function useBodyScrollLock(isLocked: boolean): void {
  useEffect(() => {
    if (!isLocked) return;
    return acquireScrollLock();
  }, [isLocked]);
}

