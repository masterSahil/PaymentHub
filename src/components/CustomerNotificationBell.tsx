"use client";

import React from "react";
import { useRouter } from "next/navigation";
import NotificationBellMenu from "@/components/NotificationBellMenu";
import {
  useCustomerNotifications,
  type CustomerNotificationItem,
} from "@/context/CustomerNotificationContext";
import { resolveCustomerNotificationHref } from "@/lib/notification-links";

export default function CustomerNotificationBell() {
  const router = useRouter();
  const {
    notifications,
    unreadCount,
    canViewNotifications,
    markAsRead,
    markAllAsRead,
    refreshNotifications,
  } = useCustomerNotifications();

  if (!canViewNotifications) return null;

  const handleItemClick = (item: CustomerNotificationItem) => {
    if (!item.isRead) {
      void markAsRead(item.id);
    }
    const targetHref = resolveCustomerNotificationHref(item);
    if (targetHref) {
      router.push(targetHref);
    }
  };

  return (
    <NotificationBellMenu
      items={notifications}
      unreadCount={unreadCount}
      canManage={true}
      onOpenRefresh={() => void refreshNotifications({ silentToast: true })}
      onItemClick={handleItemClick}
      onMarkAllAsRead={markAllAsRead}
      footerHref="/my-orders"
      footerLabel="View my receipts"
      ariaLabel="Customer notifications"
      emptyText="No notifications yet. Order and refund updates will appear here."
      maxItems={6}
    />
  );
}

