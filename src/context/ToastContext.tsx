"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import ToastViewport from "@/components/ui/ToastViewport";

export type ToastType = "success" | "error" | "warning" | "info";

export interface ToastItem {
  id: string;
  type: ToastType;
  title: string;
  message?: string;
  href?: string | null;
  onAction?: () => void;
  durationMs: number;
}

export interface ShowToastOptions {
  type?: ToastType;
  title: string;
  message?: string;
  href?: string | null;
  onAction?: () => void;
  durationMs?: number;
}

interface ToastContextValue {
  show: (options: ShowToastOptions) => void;
  success: (title: string, message?: string, href?: string | null) => void;
  error: (title: string, message?: string, href?: string | null) => void;
  warning: (title: string, message?: string, href?: string | null) => void;
  info: (title: string, message?: string, href?: string | null) => void;
  dismiss: (id: string) => void;
}

const ToastContext = createContext<ToastContextValue | undefined>(undefined);

const MAX_VISIBLE_TOASTS = 4;

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const timersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(
    new Map()
  );
  const recentDedupeRef = useRef<Map<string, number>>(new Map());

  const dismiss = useCallback((id: string) => {
    const timer = timersRef.current.get(id);
    if (timer) {
      clearTimeout(timer);
      timersRef.current.delete(id);
    }
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const show = useCallback(
    (options: ShowToastOptions) => {
      const type = options.type ?? "info";
      const durationMs =
        options.durationMs ?? (type === "error" ? 6000 : 4500);
      const dedupeKey = `${type}:${options.title}:${options.message ?? ""}`;
      const now = Date.now();
      const lastShown = recentDedupeRef.current.get(dedupeKey) ?? 0;
      if (now - lastShown < 1200) {
        return;
      }
      recentDedupeRef.current.set(dedupeKey, now);

      const id = `${now}-${Math.random().toString(36).slice(2, 8)}`;
      const entry: ToastItem = {
        id,
        type,
        title: options.title,
        message: options.message,
        href: options.href ?? null,
        onAction: options.onAction,
        durationMs,
      };

      setToasts((prev) => {
        const next = [entry, ...prev];
        if (next.length > MAX_VISIBLE_TOASTS) {
          const evicted = next.slice(MAX_VISIBLE_TOASTS);
          for (const item of evicted) {
            const timer = timersRef.current.get(item.id);
            if (timer) {
              clearTimeout(timer);
              timersRef.current.delete(item.id);
            }
          }
          return next.slice(0, MAX_VISIBLE_TOASTS);
        }
        return next;
      });

      const timer = setTimeout(() => {
        timersRef.current.delete(id);
        setToasts((prev) => prev.filter((item) => item.id !== id));
      }, durationMs);
      timersRef.current.set(id, timer);
    },
    []
  );

  useEffect(() => {
    const timers = timersRef.current;
    return () => {
      for (const timer of timers.values()) {
        clearTimeout(timer);
      }
      timers.clear();
    };
  }, []);

  const value = useMemo<ToastContextValue>(
    () => ({
      show,
      success: (title, message, href) =>
        show({ type: "success", title, message, href }),
      error: (title, message, href) =>
        show({ type: "error", title, message, href }),
      warning: (title, message, href) =>
        show({ type: "warning", title, message, href }),
      info: (title, message, href) =>
        show({ type: "info", title, message, href }),
      dismiss,
    }),
    [show, dismiss]
  );

  return (
    <ToastContext.Provider value={value}>
      {children}
      <ToastViewport toasts={toasts} onDismiss={dismiss} />
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error("useToast must be used within a ToastProvider");
  }
  return ctx;
}

