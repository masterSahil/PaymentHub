"use client";

import React from "react";
import { useRouter } from "next/navigation";
import NotificationBellMenu from "@/components/NotificationBellMenu";
import {
  useAdminNotifications,
  type AdminNotificationItem,
} from "@/context/AdminNotificationContext";
import { useAuth } from "@/context/AuthContext";
import { resolveAdminNotificationHref } from "@/lib/notification-links";
import { hasPermission, PERMISSIONS } from "@/lib/permissions";

export default function NotificationBell() {
  const router = useRouter();
  const { user } = useAuth();
  const canManageNotifications = hasPermission(
    user?.permissions,
    PERMISSIONS.NOTIFICATIONS_MANAGE
  );
  const {
    notifications,
    unreadCount,
    canViewNotifications,
    markAsRead,
    markAllAsRead,
    refreshNotifications,
  } = useAdminNotifications();

  if (!canViewNotifications) return null;

  const handleItemClick = (item: AdminNotificationItem) => {
    if (canManageNotifications && !item.isRead) {
      void markAsRead(item.id);
    }
    const targetHref = resolveAdminNotificationHref(item);
    if (targetHref) {
      router.push(targetHref);
    }
  };

  return (
    <NotificationBellMenu
      items={notifications}
      unreadCount={unreadCount}
      canManage={canManageNotifications}
      onOpenRefresh={() => void refreshNotifications({ silentToast: true })}
      onItemClick={handleItemClick}
      onMarkAllAsRead={markAllAsRead}
      footerHref="/admin/notifications"
      footerLabel="View all notifications"
      ariaLabel="Admin notifications"
      emptyText="No notifications yet."
      maxItems={5}
    />
  );
}
