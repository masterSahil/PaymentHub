"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useToast, type ToastType } from "@/context/ToastContext";
import type { NotificationLinkTarget } from "@/lib/notification-links";

export interface NotificationFeedItem extends NotificationLinkTarget {
  id: string;
  type: ToastType | string;
  category: string;
  title: string;
  message: string;
  actorName?: string | null;
  createdAt: string;
  isRead: boolean;
  readAt?: string | null;
}

function normalizeToastType(raw: string): ToastType {
  if (raw === "success" || raw === "error" || raw === "warning") return raw;
  return "info";
}

interface UseNotificationFeedOptions<T extends NotificationFeedItem> {
  enabled: boolean;
  scopeKey: string;
  listUrl: string;
  patchUrl: string;
  canMarkRead: boolean;
  resolveHref: (item: T) => string | null;
  navigationTrigger: string | null;
  logLabel: string;
}

/**
 * Shared client feed hook powering both AdminNotificationContext and CustomerNotificationContext.
 * Fetches on route transitions, deduplicates incoming unread toast popups, and performs
 * optimistic mark-read / mark-all-read updates.
 */
export function useNotificationFeed<T extends NotificationFeedItem>({
  enabled,
  scopeKey,
  listUrl,
  patchUrl,
  canMarkRead,
  resolveHref,
  navigationTrigger,
  logLabel,
}: UseNotificationFeedOptions<T>) {
  const toast = useToast();

  const [notifications, setNotifications] = useState<T[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(enabled);

  const initializedScopeRef = useRef<string | null>(null);
  const seenIdsRef = useRef<Set<string>>(new Set());
  const inFlightRef = useRef<Promise<void> | null>(null);
  const notificationsRef = useRef<T[]>([]);
  const markAsReadRef = useRef<(id: string) => Promise<void>>(async () => {});
  const resolveHrefRef = useRef(resolveHref);

  useEffect(() => {
    notificationsRef.current = notifications;
  }, [notifications]);

  useEffect(() => {
    resolveHrefRef.current = resolveHref;
  }, [resolveHref]);

  useEffect(() => {
    if (!enabled) {
      initializedScopeRef.current = null;
      seenIdsRef.current.clear();
    }
  }, [enabled]);

  const refreshNotifications = useCallback(
    async (options?: { silentToast?: boolean }) => {
      if (!enabled) return;
      if (inFlightRef.current) return inFlightRef.current;

      const currentScope = scopeKey;
      const promise = (async () => {
        try {
          const res = await fetch(listUrl, { cache: "no-store" });
          if (!res.ok) return;
          const data = await res.json();
          const items: T[] = Array.isArray(data.notifications)
            ? data.notifications
            : [];

          if (initializedScopeRef.current !== currentScope) {
            seenIdsRef.current.clear();
            for (const item of items) {
              seenIdsRef.current.add(item.id);
            }
            initializedScopeRef.current = currentScope;
          } else {
            const newlyArrived = items.filter(
              (item) => !seenIdsRef.current.has(item.id)
            );
            for (const item of newlyArrived) {
              seenIdsRef.current.add(item.id);
            }

            if (!options?.silentToast) {
              const unseenUnread = newlyArrived.filter((item) => !item.isRead);
              for (const item of unseenUnread.slice(0, 2)) {
                toast.show({
                  type: normalizeToastType(item.type),
                  title: item.title,
                  message: item.message,
                  href: resolveHrefRef.current(item),
                  onAction: canMarkRead
                    ? () => void markAsReadRef.current(item.id)
                    : undefined,
                });
              }
            }
          }

          setNotifications(items);
          setUnreadCount(Number(data.unreadCount ?? 0));
        } catch (err) {
          console.error(`[${logLabel} Fetch Error]`, err);
        } finally {
          setLoading(false);
          inFlightRef.current = null;
        }
      })();

      inFlightRef.current = promise;
      return promise;
    },
    [enabled, scopeKey, listUrl, canMarkRead, toast, logLabel]
  );

  const markAsRead = useCallback(
    async (id: string) => {
      if (!enabled || !canMarkRead) return;
      const wasUnread = notificationsRef.current.some(
        (item) => item.id === id && !item.isRead
      );
      setNotifications((prev) =>
        prev.map((item) =>
          item.id === id && !item.isRead ? { ...item, isRead: true } : item
        )
      );
      if (wasUnread) {
        setUnreadCount((prev) => Math.max(0, prev - 1));
      }

      try {
        const res = await fetch(patchUrl, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id }),
        });
        if (res.ok) {
          const data = await res.json();
          if (typeof data.unreadCount === "number") {
            setUnreadCount(data.unreadCount);
          }
        }
      } catch (err) {
        console.error(`[${logLabel} MarkRead Error]`, err);
      }
    },
    [enabled, canMarkRead, patchUrl, logLabel]
  );

  useEffect(() => {
    markAsReadRef.current = markAsRead;
  }, [markAsRead]);

  const markAllAsRead = useCallback(async () => {
    if (!enabled || !canMarkRead) return;
    setNotifications((prev) => prev.map((item) => ({ ...item, isRead: true })));
    setUnreadCount(0);

    try {
      const res = await fetch(patchUrl, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ markAll: true }),
      });
      if (res.ok) {
        const data = await res.json();
        if (typeof data.unreadCount === "number") {
          setUnreadCount(data.unreadCount);
        }
      }
    } catch (err) {
      console.error(`[${logLabel} MarkAll Error]`, err);
    }
  }, [enabled, canMarkRead, patchUrl, logLabel]);

  const refreshRef = useRef(refreshNotifications);
  useEffect(() => {
    refreshRef.current = refreshNotifications;
  }, [refreshNotifications]);

  useEffect(() => {
    if (!enabled) return;
    void refreshRef.current();
  }, [navigationTrigger, enabled, scopeKey]);

  return {
    notifications: enabled ? notifications : [],
    unreadCount: enabled ? unreadCount : 0,
    loading: enabled ? loading : false,
    refreshNotifications,
    markAsRead,
    markAllAsRead,
  };
}

