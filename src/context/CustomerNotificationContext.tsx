"use client";

import React, { createContext, useContext } from "react";
import { usePathname } from "next/navigation";
import { useAuth } from "@/context/AuthContext";
import type { ToastType } from "@/context/ToastContext";
import { useNotificationFeed } from "@/hooks/useNotificationFeed";
import { resolveCustomerNotificationHref } from "@/lib/notification-links";
import { isAdminPortalUser } from "@/lib/permissions";

export interface CustomerNotificationItem {
  id: string;
  type: ToastType | string;
  category: string;
  title: string;
  message: string;
  href?: string | null;
  entityType?: string | null;
  entityId?: string | null;
  metadata?: Record<string, unknown> | null;
  createdAt: string;
  isRead: boolean;
  readAt?: string | null;
}

interface CustomerNotificationContextValue {
  notifications: CustomerNotificationItem[];
  unreadCount: number;
  loading: boolean;
  canViewNotifications: boolean;
  refreshNotifications: (options?: { silentToast?: boolean }) => Promise<void>;
  markAsRead: (id: string) => Promise<void>;
  markAllAsRead: () => Promise<void>;
}

const CustomerNotificationContext = createContext<
  CustomerNotificationContextValue | undefined
>(undefined);

export function CustomerNotificationProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const { user } = useAuth();

  const isCustomer = Boolean(
    user && !isAdminPortalUser(user) && !pathname?.startsWith("/admin")
  );

  const feed = useNotificationFeed<CustomerNotificationItem>({
    enabled: isCustomer,
    scopeKey: user?.id ?? "guest",
    listUrl: "/api/notifications?limit=8",
    patchUrl: "/api/notifications",
    canMarkRead: true,
    resolveHref: resolveCustomerNotificationHref,
    navigationTrigger: pathname,
    logLabel: "CustomerNotification",
  });

  return (
    <CustomerNotificationContext.Provider
      value={{
        ...feed,
        canViewNotifications: isCustomer,
      }}
    >
      {children}
    </CustomerNotificationContext.Provider>
  );
}

export function useCustomerNotifications() {
  const ctx = useContext(CustomerNotificationContext);
  if (!ctx) {
    throw new Error(
      "useCustomerNotifications must be used within CustomerNotificationProvider"
    );
  }
  return ctx;
}
