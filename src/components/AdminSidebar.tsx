"use client";

import React, { useSyncExternalStore } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  Package,
  Users,
  Receipt,
  Settings,
  RotateCcw,
  RefreshCw,
  ScrollText,
  Bell,
  ShieldCheck,
  ChevronsLeft,
  ChevronsRight,
} from "lucide-react";
import { BrandLogoMark } from "@/components/BrandLogo";
import { useAdminNotifications } from "@/context/AdminNotificationContext";
import {
  ALL_ADMIN_PERMISSIONS,
  hasPermission,
  PERMISSIONS,
  type PermissionKey,
} from "@/lib/permissions";

const STORAGE_KEY = "paymenthub_admin_sidebar_collapsed";
const SIDEBAR_EVENT = "paymenthub-admin-sidebar-change";

function subscribeSidebar(callback: () => void) {
  window.addEventListener("storage", callback);
  window.addEventListener(SIDEBAR_EVENT, callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener(SIDEBAR_EVENT, callback);
  };
}

function getSidebarSnapshot() {
  try {
    return window.localStorage.getItem(STORAGE_KEY) === "true";
  } catch {
    return false;
  }
}

interface NavItem {
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  requiredPermission?: PermissionKey;
  showUnreadBadge?: boolean;
}

interface NavSection {
  title?: string;
  items: NavItem[];
}

const NAV_SECTIONS: NavSection[] = [
  {
    items: [
      {
        label: "Dashboard",
        href: "/admin",
        icon: LayoutDashboard,
        requiredPermission: PERMISSIONS.DASHBOARD_VIEW,
      },
    ],
  },
  {
    title: "Customer Directory",
    items: [
      {
        label: "Customers",
        href: "/admin/users",
        icon: Users,
        requiredPermission: PERMISSIONS.USERS_READ,
      },
    ],
  },
  {
    title: "Product Catalog",
    items: [
      {
        label: "Products",
        href: "/admin/products",
        icon: Package,
        requiredPermission: PERMISSIONS.PRODUCTS_READ,
      },
    ],
  },
  {
    title: "Orders & Payments",
    items: [
      {
        label: "Orders",
        href: "/admin/orders",
        icon: Receipt,
        requiredPermission: PERMISSIONS.ORDERS_READ,
      },
      {
        label: "Refunds",
        href: "/admin/refunds",
        icon: RotateCcw,
        requiredPermission: PERMISSIONS.REFUNDS_READ,
      },
      {
        label: "Reconciliation",
        href: "/admin/reconciliation",
        icon: RefreshCw,
        requiredPermission: PERMISSIONS.RECONCILIATION_READ,
      },
    ],
  },
  {
    title: "Observability & System",
    items: [
      {
        label: "Notifications",
        href: "/admin/notifications",
        icon: Bell,
        requiredPermission: PERMISSIONS.NOTIFICATIONS_READ,
        showUnreadBadge: true,
      },
      {
        label: "Audit Logs",
        href: "/admin/audit-logs",
        icon: ScrollText,
        requiredPermission: PERMISSIONS.AUDIT_LOGS_READ,
      },
      {
        label: "Team & Roles",
        href: "/admin/team",
        icon: ShieldCheck,
        requiredPermission: PERMISSIONS.TEAM_READ,
      },
      {
        label: "Settings",
        href: "/admin/settings",
        icon: Settings,
        requiredPermission: PERMISSIONS.SETTINGS_READ,
      },
    ],
  },
];

export default function AdminSidebar({
  permissions = ALL_ADMIN_PERMISSIONS,
}: {
  permissions?: readonly PermissionKey[];
}) {
  const pathname = usePathname();
  const { unreadCount } = useAdminNotifications();
  const collapsed = useSyncExternalStore(
    subscribeSidebar,
    getSidebarSnapshot,
    () => false
  );

  const visibleSections = NAV_SECTIONS.map((section) => ({
    ...section,
    items: section.items.filter((item) =>
      hasPermission(permissions, item.requiredPermission)
    ),
  })).filter((section) => section.items.length > 0);

  const toggleCollapsed = () => {
    try {
      window.localStorage.setItem(STORAGE_KEY, String(!collapsed));
      window.dispatchEvent(new Event(SIDEBAR_EVENT));
    } catch {
      // Ignore storage errors in restricted environments
    }
  };

  return (
    <aside
      className={`${
        collapsed ? "w-[72px]" : "w-64"
      } bg-[#0c182c] text-slate-300 flex flex-col shrink-0 h-full border-r border-slate-800/80 transition-[width] duration-200 ease-in-out select-none`}
    >
      {/* Top Brand Header — aligned to h-14 AdminTopbar */}
      <div
        className={`h-14 shrink-0 border-b border-slate-800/80 flex items-center ${
          collapsed ? "justify-center px-3" : "justify-between px-4"
        }`}
      >
        {!collapsed && (
          <Link href="/" className="flex items-center gap-2.5 min-w-0">
            <div className="w-7 h-7 rounded-lg bg-blue-600 flex items-center justify-center text-white shrink-0 shadow-sm shadow-blue-500/25">
              <BrandLogoMark className="w-4 h-4" />
            </div>
            <span className="text-[17px] font-bold tracking-tight text-white truncate">
              PaymentHub
            </span>
          </Link>
        )}

        <button
          type="button"
          onClick={toggleCollapsed}
          title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          className={`${
            collapsed ? "w-9 h-9" : "w-7 h-7"
          } rounded-lg bg-slate-800/70 hover:bg-slate-700/80 text-slate-400 hover:text-white border border-slate-700/60 flex items-center justify-center transition-colors cursor-pointer shrink-0`}
        >
          {collapsed ? (
            <ChevronsRight className="w-4 h-4" />
          ) : (
            <ChevronsLeft className="w-3.5 h-3.5" />
          )}
        </button>
      </div>

      {/* Grouped Navigation Sections */}
      <nav
        aria-label="Admin Navigation"
        className={`flex-1 overflow-y-auto ${
          collapsed ? "px-3 py-4 space-y-3" : "px-3.5 py-4 space-y-4"
        }`}
      >
        {visibleSections.map((section, sectionIdx) => (
          <div key={section.title ?? `section-${sectionIdx}`} className="space-y-1">
            {section.title &&
              (collapsed ? (
                <div className="w-6 h-px bg-slate-800 mx-auto mb-2.5" />
              ) : (
                <div className="px-3 pb-1 text-xs font-semibold uppercase tracking-wider text-slate-500">
                  {section.title}
                </div>
              ))}

            <div className="space-y-1">
              {section.items.map((item) => {
                const Icon = item.icon;
                const isActive = pathname === item.href;
                const showBadge = Boolean(item.showUnreadBadge && unreadCount > 0);

                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    title={collapsed ? item.label : undefined}
                    aria-label={item.label}
                    className={`relative flex items-center rounded-xl text-sm font-semibold transition-all ${
                      collapsed
                        ? "w-10 h-10 mx-auto justify-center"
                        : "gap-3 px-3 py-2.5"
                    } ${
                      isActive
                        ? "bg-blue-600 text-white shadow-sm shadow-blue-500/30"
                        : "text-slate-400 hover:text-white hover:bg-slate-800/60"
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    {!collapsed && (
                      <span className="truncate flex-1">{item.label}</span>
                    )}
                    {showBadge && !collapsed && (
                      <span
                        className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold leading-none ${
                          isActive
                            ? "bg-white text-blue-600"
                            : "bg-rose-500 text-white"
                        }`}
                      >
                        {unreadCount > 99 ? "99+" : unreadCount}
                      </span>
                    )}
                    {showBadge && collapsed && (
                      <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-rose-500" />
                    )}
                  </Link>
                );
              })}
            </div>
          </div>
        ))}
      </nav>
    </aside>
  );
}
