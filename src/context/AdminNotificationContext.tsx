"use client";

import React, { createContext, useContext } from "react";
import { usePathname } from "next/navigation";
import type { ToastType } from "@/context/ToastContext";
import { useNotificationFeed } from "@/hooks/useNotificationFeed";
import { resolveAdminNotificationHref } from "@/lib/notification-links";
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
  metadata?: Record<string, unknown> | null;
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

export function AdminNotificationProvider({
  permissions,
  children,
}: {
  permissions: readonly PermissionKey[];
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const canViewNotifications = hasPermission(
    permissions,
    PERMISSIONS.NOTIFICATIONS_READ
  );
  const canManageNotifications = hasPermission(
    permissions,
    PERMISSIONS.NOTIFICATIONS_MANAGE
  );

  const feed = useNotificationFeed<AdminNotificationItem>({
    enabled: canViewNotifications,
    scopeKey: "admin",
    listUrl: "/api/admin/notifications?limit=5",
    patchUrl: "/api/admin/notifications",
    canMarkRead: canManageNotifications,
    resolveHref: resolveAdminNotificationHref,
    navigationTrigger: pathname,
    logLabel: "AdminNotification",
  });

  return (
    <AdminNotificationContext.Provider
      value={{
        ...feed,
        canViewNotifications,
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
