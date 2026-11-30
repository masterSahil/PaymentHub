"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Bell,
  CheckCheck,
  CheckCircle2,
  AlertCircle,
  AlertTriangle,
  Info,
  ArrowRight,
} from "lucide-react";
import {
  useAdminNotifications,
  type AdminNotificationItem,
} from "@/context/AdminNotificationContext";
import { useAuth } from "@/context/AuthContext";
import { hasPermission, PERMISSIONS } from "@/lib/permissions";

function formatRelativeTime(dateString: string): string {
  const diffMs = Date.now() - new Date(dateString).getTime();
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return "Just now";
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(dateString).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
  });
}

function getNotificationStyle(type: string) {
  switch (type) {
    case "success":
      return {
        iconBg: "bg-emerald-50 text-emerald-600",
        Icon: CheckCircle2,
      };
    case "error":
      return {
        iconBg: "bg-rose-50 text-rose-600",
        Icon: AlertCircle,
      };
    case "warning":
      return {
        iconBg: "bg-amber-50 text-amber-600",
        Icon: AlertTriangle,
      };
    default:
      return {
        iconBg: "bg-blue-50 text-blue-600",
        Icon: Info,
      };
  }
}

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

  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const handlePointerDown = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", handlePointerDown);
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, []);

  if (!canViewNotifications) return null;

  const handleToggle = () => {
    setOpen((prev) => {
      const next = !prev;
      if (next) {
        void refreshNotifications({ silentToast: true });
      }
      return next;
    });
  };

  const handleItemClick = async (item: AdminNotificationItem) => {
    setOpen(false);
    if (canManageNotifications && !item.isRead) {
      await markAsRead(item.id);
    }
    if (item.href) {
      router.push(item.href);
    }
  };

  const latestNotifications = notifications.slice(0, 5);

  return (
    <div className="relative" ref={containerRef}>
      <button
        type="button"
        onClick={handleToggle}
        aria-label="Admin notifications"
        aria-expanded={open}
        className="relative w-9 h-9 rounded-full border border-slate-200/90 bg-white hover:bg-slate-50 text-slate-600 hover:text-slate-900 flex items-center justify-center transition-colors cursor-pointer"
      >
        <Bell className="w-4 h-4" />
        {unreadCount > 0 && (
          <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-600 text-white text-[10px] font-bold flex items-center justify-center shadow-xs">
            {unreadCount > 99 ? "99+" : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 mt-2 w-[360px] max-w-[calc(100vw-2rem)] rounded-2xl bg-white border border-slate-200 shadow-xl z-50 overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="text-sm font-bold text-slate-900">
                Notifications
              </span>
              {unreadCount > 0 && (
                <span className="px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 text-xs font-bold">
                  {unreadCount} new
                </span>
              )}
            </div>
            {canManageNotifications && unreadCount > 0 && (
              <button
                type="button"
                onClick={() => void markAllAsRead()}
                className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:text-blue-700 cursor-pointer"
              >
                <CheckCheck className="w-3.5 h-3.5" />
                <span>Mark all read</span>
              </button>
            )}
          </div>

          <div className="divide-y divide-slate-100">
            {latestNotifications.length === 0 ? (
              <div className="px-4 py-10 text-center text-sm text-slate-400">
                No notifications yet.
              </div>
            ) : (
              latestNotifications.map((item) => {
                const { iconBg, Icon } = getNotificationStyle(item.type);
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => void handleItemClick(item)}
                    className={`w-full text-left px-4 py-3 flex items-start gap-3 transition-colors cursor-pointer ${
                      item.isRead
                        ? "bg-white hover:bg-slate-50/80"
                        : "bg-blue-50/35 hover:bg-blue-50/60"
                    }`}
                  >
                    <div
                      className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 mt-0.5 ${iconBg}`}
                    >
                      <Icon className="w-4 h-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-slate-900 truncate">
                          {item.title}
                        </span>
                        <span className="text-[11px] text-slate-400 shrink-0">
                          {formatRelativeTime(item.createdAt)}
                        </span>
                      </div>
                      <p className="text-xs text-slate-600 mt-0.5 line-clamp-2 leading-relaxed">
                        {item.message}
                      </p>
                    </div>
                    {!item.isRead && (
                      <span
                        className="w-2 h-2 rounded-full bg-blue-600 shrink-0 mt-2"
                        aria-label="Unread"
                      />
                    )}
                  </button>
                );
              })
            )}
          </div>

          <div className="px-4 py-2.5 bg-slate-50/80 border-t border-slate-100">
            <Link
              href="/admin/notifications"
              onClick={() => setOpen(false)}
              className="flex items-center justify-center gap-1.5 text-xs font-semibold text-blue-600 hover:text-blue-700"
            >
              <span>View all notifications</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}

