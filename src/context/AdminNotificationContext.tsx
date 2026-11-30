"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { usePathname } from "next/navigation";
import { useToast, type ToastType } from "@/context/ToastContext";
import { hasPermission, PERMISSIONS, type PermissionKey } from "@/lib/permissions";

export interface AdminNotificationItem {
  id: string;
  type: ToastType | string;
  category: string;
  title: string;
  message: string;
  href?: string | null;
  actorName?: string | null;
  entityType?: string | null;
  entityId?: string | null;
  createdAt: string;
  isRead: boolean;
  readAt?: string | null;
}

interface AdminNotificationContextValue {
  notifications: AdminNotificationItem[];
  unreadCount: number;
  loading: boolean;
  canViewNotifications: boolean;
  refreshNotifications: (options?: { silentToast?: boolean }) => Promise<void>;
  markAsRead: (id: string) => Promise<void>;
  markAllAsRead: () => Promise<void>;
}

const AdminNotificationContext = createContext<
  AdminNotificationContextValue | undefined
>(undefined);

function normalizeToastType(raw: string): ToastType {
  if (raw === "success" || raw === "error" || raw === "warning") return raw;
  return "info";
}

export function AdminNotificationProvider({
  permissions,
  children,
}: {
  permissions: readonly PermissionKey[];
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const toast = useToast();
  const canViewNotifications = hasPermission(
    permissions,
    PERMISSIONS.NOTIFICATIONS_READ
  );

  const [notifications, setNotifications] = useState<AdminNotificationItem[]>(
    []
  );
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(canViewNotifications);

  const initializedRef = useRef(false);
  const seenIdsRef = useRef<Set<string>>(new Set());
  const inFlightRef = useRef<Promise<void> | null>(null);
  const notificationsRef = useRef<AdminNotificationItem[]>([]);

  useEffect(() => {
    notificationsRef.current = notifications;
  }, [notifications]);

  const refreshNotifications = useCallback(
    async (options?: { silentToast?: boolean }) => {
      if (!canViewNotifications) {
        return;
      }
      if (inFlightRef.current) {
        return inFlightRef.current;
      }

      const promise = (async () => {
        try {
          const res = await fetch("/api/admin/notifications?limit=12", {
            cache: "no-store",
          });
          if (!res.ok) return;
          const data = await res.json();
          const items: AdminNotificationItem[] = Array.isArray(
            data.notifications
          )
            ? data.notifications
            : [];

          if (!initializedRef.current) {
            for (const item of items) {
              seenIdsRef.current.add(item.id);
            }
            initializedRef.current = true;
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
                  href: item.href,
                });
              }
            }
          }

          setNotifications(items);
          setUnreadCount(Number(data.unreadCount ?? 0));
        } catch (err) {
          console.error("[AdminNotification Fetch Error]", err);
        } finally {
          setLoading(false);
          inFlightRef.current = null;
        }
      })();

      inFlightRef.current = promise;
      return promise;
    },
    [canViewNotifications, toast]
  );

  const markAsRead = useCallback(
    async (id: string) => {
      if (!canViewNotifications) return;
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
        const res = await fetch("/api/admin/notifications", {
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
        console.error("[AdminNotification MarkRead Error]", err);
      }
    },
    [canViewNotifications]
  );

  const markAllAsRead = useCallback(async () => {
    if (!canViewNotifications) return;
    setNotifications((prev) => prev.map((item) => ({ ...item, isRead: true })));
    setUnreadCount(0);

    try {
      const res = await fetch("/api/admin/notifications", {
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
      console.error("[AdminNotification MarkAll Error]", err);
    }
  }, [canViewNotifications]);

  // Fetch notifications strictly on admin route renders/navigation (no background timers or focus polling)
  const refreshNotificationsRef = useRef(refreshNotifications);
  useEffect(() => {
    refreshNotificationsRef.current = refreshNotifications;
  }, [refreshNotifications]);

  useEffect(() => {
    if (!canViewNotifications) return;
    void refreshNotificationsRef.current();
  }, [pathname, canViewNotifications]);

  return (
    <AdminNotificationContext.Provider
      value={{
        notifications,
        unreadCount,
        loading,
        canViewNotifications,
        refreshNotifications,
        markAsRead,
        markAllAsRead,
      }}
    >
      {children}
    </AdminNotificationContext.Provider>
  );
}

export function useAdminNotifications() {
  const ctx = useContext(AdminNotificationContext);
  if (!ctx) {
    throw new Error(
      "useAdminNotifications must be used within AdminNotificationProvider"
    );
  }
  return ctx;
}

