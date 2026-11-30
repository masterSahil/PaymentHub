"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Search,
  ChevronDown,
  LayoutDashboard,
  Package,
  Users,
  Receipt,
  RotateCcw,
  RefreshCw,
  Settings,
  ExternalLink,
  LogOut,
  User as UserIcon,
  ArrowRight,
  ShieldCheck,
  ScrollText,
  Bell,
  X,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { useToast } from "@/context/ToastContext";
import { useBodyScrollLock } from "@/hooks/useBodyScrollLock";
import NotificationBell from "@/components/admin/NotificationBell";
import CopyButton from "@/components/ui/CopyButton";
import {
  ALL_ADMIN_PERMISSIONS,
  hasPermission,
  PERMISSIONS,
  type PermissionKey,
} from "@/lib/permissions";

interface AdminTopbarProps {
  adminName: string;
  adminEmail: string;
  roleLabel?: string;
  permissions?: readonly PermissionKey[];
}

interface QuickNavItem {
  label: string;
  group: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  keywords: string;
  requiredPermission?: PermissionKey;
}

const ROUTE_LABELS: Record<string, string> = {
  "/admin": "Dashboard",
  "/admin/products": "Products",
  "/admin/users": "Customers",
  "/admin/orders": "Orders",
  "/admin/refunds": "Refunds",
  "/admin/reconciliation": "Reconciliation",
  "/admin/notifications": "Notifications",
  "/admin/audit-logs": "Audit Logs",
  "/admin/team": "Team & Roles",
  "/admin/settings": "Settings",
};

const QUICK_NAV_ITEMS: QuickNavItem[] = [
  {
    label: "Dashboard",
    group: "Home",
    href: "/admin",
    icon: LayoutDashboard,
    keywords: "overview home stats revenue activity",
    requiredPermission: PERMISSIONS.DASHBOARD_VIEW,
  },
  {
    label: "Customers",
    group: "Customer Directory",
    href: "/admin/users",
    icon: Users,
    keywords: "customers users accounts members buyers",
    requiredPermission: PERMISSIONS.USERS_READ,
  },
  {
    label: "Products",
    group: "Product Catalog",
    href: "/admin/products",
    icon: Package,
    keywords: "catalog inventory items add edit",
    requiredPermission: PERMISSIONS.PRODUCTS_READ,
  },
  {
    label: "Orders",
    group: "Payments & Operations",
    href: "/admin/orders",
    icon: Receipt,
    keywords: "receipts payments invoices transactions",
    requiredPermission: PERMISSIONS.ORDERS_READ,
  },
  {
    label: "Refunds",
    group: "Payments & Operations",
    href: "/admin/refunds",
    icon: RotateCcw,
    keywords: "appeals payouts rrn returns",
    requiredPermission: PERMISSIONS.REFUNDS_READ,
  },
  {
    label: "Reconciliation",
    group: "Payments & Operations",
    href: "/admin/reconciliation",
    icon: RefreshCw,
    keywords: "razorpay webhooks sync pending",
    requiredPermission: PERMISSIONS.RECONCILIATION_READ,
  },
  {
    label: "Notifications",
    group: "Observability & System",
    href: "/admin/notifications",
    icon: Bell,
    keywords: "alerts bell activity unread notifications",
    requiredPermission: PERMISSIONS.NOTIFICATIONS_READ,
  },
  {
    label: "Audit Logs",
    group: "Observability & System",
    href: "/admin/audit-logs",
    icon: ScrollText,
    keywords: "audit logs history security trail login",
    requiredPermission: PERMISSIONS.AUDIT_LOGS_READ,
  },
  {
    label: "Team & Roles",
    group: "Observability & System",
    href: "/admin/team",
    icon: ShieldCheck,
    keywords: "team admins roles permissions rbac staff",
    requiredPermission: PERMISSIONS.TEAM_READ,
  },
  {
    label: "Settings",
    group: "System",
    href: "/admin/settings",
    icon: Settings,
    keywords: "configuration currency gst database",
    requiredPermission: PERMISSIONS.SETTINGS_READ,
  },
  {
    label: "View Store",
    group: "Storefront",
    href: "/",
    icon: ExternalLink,
    keywords: "store shop website frontend",
  },
];

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "A";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

function getPageLabel(pathname: string | null): string {
  if (!pathname) return "Dashboard";
  if (ROUTE_LABELS[pathname]) return ROUTE_LABELS[pathname];
  const segment = pathname.split("/").filter(Boolean).pop() || "Dashboard";
  return segment.charAt(0).toUpperCase() + segment.slice(1);
}

export default function AdminTopbar({
  adminName,
  adminEmail,
  roleLabel = "Admin",
  permissions = ALL_ADMIN_PERMISSIONS,
}: AdminTopbarProps) {
  const pathname = usePathname();
  const router = useRouter();
  const { setUser, logout } = useAuth();
  const toast = useToast();

  const [commandOpen, setCommandOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [profileOpen, setProfileOpen] = useState(false);

  useBodyScrollLock(commandOpen);

  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const profileRef = useRef<HTMLDivElement | null>(null);

  const pageLabel = getPageLabel(pathname);
  const initials = getInitials(adminName);

  const permittedItems = useMemo(
    () =>
      QUICK_NAV_ITEMS.filter((item) =>
        hasPermission(permissions, item.requiredPermission)
      ),
    [permissions]
  );

  const filteredItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return permittedItems;
    return permittedItems.filter(
      (item) =>
        item.label.toLowerCase().includes(q) ||
        item.group.toLowerCase().includes(q) ||
        item.keywords.toLowerCase().includes(q)
    );
  }, [query, permittedItems]);

  // Ctrl+K / Cmd+K global shortcut for admin quick page search
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setProfileOpen(false);
        setCommandOpen((prev) => {
          const next = !prev;
          if (next) {
            setQuery("");
            setSelectedIndex(0);
          }
          return next;
        });
      } else if (e.key === "Escape") {
        setCommandOpen(false);
        setProfileOpen(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  useEffect(() => {
    if (commandOpen) {
      const id = requestAnimationFrame(() => searchInputRef.current?.focus());
      return () => cancelAnimationFrame(id);
    }
  }, [commandOpen]);

  // Close profile dropdown on outside click
  useEffect(() => {
    const handlePointerDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (profileRef.current && !profileRef.current.contains(target)) {
        setProfileOpen(false);
      }
    };
    document.addEventListener("mousedown", handlePointerDown);
    return () => document.removeEventListener("mousedown", handlePointerDown);
  }, []);

  const openCommandPalette = () => {
    setProfileOpen(false);
    setQuery("");
    setSelectedIndex(0);
    setCommandOpen(true);
  };

  const navigateTo = (href: string) => {
    setCommandOpen(false);
    setProfileOpen(false);
    router.push(href);
  };

  const handleCommandKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (filteredItems.length === 0) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setSelectedIndex((prev) => (prev + 1) % filteredItems.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setSelectedIndex((prev) =>
        prev === 0 ? filteredItems.length - 1 : prev - 1
      );
    } else if (e.key === "Enter") {
      e.preventDefault();
      const target = filteredItems[selectedIndex] ?? filteredItems[0];
      if (target) navigateTo(target.href);
    }
  };

  const handleLogout = async () => {
    setProfileOpen(false);
    try {
      await logout();
    } catch (err) {
      console.error("[Admin Logout Error]", err);
      setUser(null);
    } finally {
      toast.info("Signed out", "Your admin session has ended.");
      router.push("/login");
      router.refresh();
    }
  };

  return (
    <>
      <header className="h-14 shrink-0 bg-white border-b border-slate-200/80 px-6 sm:px-8 flex items-center justify-between gap-4 z-30">
        {/* Left: Breadcrumb */}
        <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-sm min-w-0">
          <Link
            href="/admin"
            className="font-medium text-slate-400 hover:text-slate-700 transition-colors"
          >
            Admin
          </Link>
          <span className="text-slate-300 select-none">/</span>
          <span className="font-semibold text-slate-800 truncate">{pageLabel}</span>
        </nav>

        {/* Right: Quick Search + Admin Profile */}
        <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
          {/* Desktop Ctrl+K trigger */}
          <button
            type="button"
            onClick={openCommandPalette}
            className="hidden sm:flex items-center justify-between gap-4 w-60 lg:w-68 px-3.5 py-1.5 rounded-xl border border-slate-200 bg-slate-50/70 hover:bg-white hover:border-slate-300 text-sm text-slate-400 transition-colors cursor-pointer"
          >
            <span className="flex items-center gap-2 truncate">
              <Search className="w-4 h-4 text-slate-400 shrink-0" />
              <span>Search admin...</span>
            </span>
            <span className="flex items-center gap-1 shrink-0">
              <kbd className="px-1.5 py-0.5 text-xs font-semibold text-slate-500 bg-white border border-slate-200 rounded-lg shadow-2xs">
                Ctrl
              </kbd>
              <kbd className="px-1.5 py-0.5 text-xs font-semibold text-slate-500 bg-white border border-slate-200 rounded-lg shadow-2xs">
                K
              </kbd>
            </span>
          </button>

          {/* Mobile search icon */}
          <button
            type="button"
            onClick={openCommandPalette}
            aria-label="Search admin"
            className="sm:hidden w-9 h-9 rounded-lg border border-slate-200 bg-slate-50/70 hover:bg-white text-slate-500 flex items-center justify-center cursor-pointer"
          >
            <Search className="w-4 h-4" />
          </button>

          {/* Admin Notifications Bell */}
          <NotificationBell />

          {/* Admin Profile Pill & Menu */}
          <div className="relative" ref={profileRef}>
            <button
              type="button"
              onClick={() => setProfileOpen((prev) => !prev)}
              className="flex items-center gap-2 pl-1.5 pr-3 py-1 rounded-full border border-slate-200/90 bg-white hover:bg-slate-50 transition-colors cursor-pointer"
            >
              <div className="w-7 h-7 rounded-full bg-blue-100 text-blue-700 font-bold text-xs flex items-center justify-center shrink-0">
                {initials}
              </div>
              <span className="hidden md:inline text-sm font-semibold text-slate-700 max-w-[150px] truncate">
                {adminName}
              </span>
              <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
            </button>

            {profileOpen && (
              <div className="absolute right-0 mt-2 w-68 rounded-2xl bg-white border border-slate-200 shadow-xl py-1.5 z-50 text-sm">
                <div className="px-4 py-3 border-b border-slate-100">
                  <div className="flex items-start gap-2.5 min-w-0">
                    <div className="w-9 h-9 rounded-full bg-blue-100 text-blue-700 font-bold text-sm flex items-center justify-center shrink-0">
                      {initials}
                    </div>
                    <div className="min-w-0">
                      <div className="font-bold text-slate-900 truncate">
                        {adminName}
                      </div>
                      <div className="inline-flex items-center gap-1 max-w-full">
                        <span className="text-xs text-slate-500 truncate">
                          {adminEmail}
                        </span>
                        {adminEmail && (
                          <CopyButton value={adminEmail} label="Email address" />
                        )}
                      </div>
                      <div className="mt-1.5">
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-blue-50 text-blue-700 border border-blue-200/80 text-xs font-bold uppercase tracking-wider">
                          <ShieldCheck className="w-3.5 h-3.5" />
                          <span>{roleLabel}</span>
                        </span>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="py-1">
                  <Link
                    href="/admin/settings#profile"
                    onClick={() => setProfileOpen(false)}
                    className="flex items-center gap-2.5 px-3.5 py-2 text-slate-700 hover:bg-slate-50 font-medium"
                  >
                    <UserIcon className="w-3.5 h-3.5 text-slate-400" />
                    <span>My Profile</span>
                  </Link>
                  <Link
                    href="/admin/settings"
                    onClick={() => setProfileOpen(false)}
                    className="flex items-center gap-2.5 px-3.5 py-2 text-slate-700 hover:bg-slate-50 font-medium"
                  >
                    <Settings className="w-3.5 h-3.5 text-slate-400" />
                    <span>System Settings</span>
                  </Link>
                  <Link
                    href="/"
                    onClick={() => setProfileOpen(false)}
                    className="flex items-center gap-2.5 px-3.5 py-2 text-slate-700 hover:bg-slate-50 font-medium"
                  >
                    <ExternalLink className="w-3.5 h-3.5 text-slate-400" />
                    <span>View Storefront</span>
                  </Link>
                </div>

                <div className="pt-1 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="w-full flex items-center gap-2.5 px-3.5 py-2 text-rose-600 hover:bg-rose-50 font-semibold cursor-pointer"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>Logout</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* BAM-Style Page Quick-Jump Modal (Ctrl+K) */}
      {commandOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-xs flex items-center justify-center p-4 overscroll-contain"
          onClick={() => setCommandOpen(false)}
        >
          <div
            className="w-full max-w-[440px] rounded-2xl bg-white border border-slate-200 shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Search Input Header */}
            <div className="p-3.5 pb-2.5 flex items-center gap-2">
              <div className="flex-1 flex items-center gap-2.5 px-3 py-2 rounded-xl border border-blue-500 ring-2 ring-blue-500/15 bg-white">
                <Search className="w-4 h-4 text-slate-400 shrink-0" />
                <input
                  ref={searchInputRef}
                  type="text"
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    setSelectedIndex(0);
                  }}
                  onKeyDown={handleCommandKeyDown}
                  placeholder="Jump to page or module..."
                  className="w-full text-sm text-slate-900 placeholder-slate-400 focus:outline-none bg-transparent"
                />
              </div>

              <button
                type="button"
                onClick={() => setCommandOpen(false)}
                aria-label="Close search"
                className="w-9 h-9 rounded-lg border border-slate-200 text-slate-500 hover:text-slate-800 hover:bg-slate-50 flex items-center justify-center shrink-0 cursor-pointer transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Section Label + Results */}
            <div className="px-3.5 pt-1 pb-3">
              <div className="px-2 pb-1.5 text-xs font-bold uppercase tracking-wider text-slate-400">
                Modules
              </div>

              <div className="max-h-72 overflow-y-auto space-y-0.5 pr-0.5">
                {filteredItems.length === 0 ? (
                  <div className="px-3 py-8 text-center text-sm text-slate-400">
                    No matching admin pages found.
                  </div>
                ) : (
                  filteredItems.map((item, idx) => {
                    const Icon = item.icon;
                    const active = idx === selectedIndex;
                    return (
                      <button
                        key={item.href}
                        type="button"
                        onMouseEnter={() => setSelectedIndex(idx)}
                        onClick={() => navigateTo(item.href)}
                        className={`w-full flex items-center justify-between gap-3 px-2.5 py-2 rounded-xl text-left transition-colors cursor-pointer ${
                          active ? "bg-blue-50/90" : "hover:bg-slate-50"
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div
                            className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 transition-colors ${
                              active
                                ? "bg-blue-100 text-blue-600"
                                : "bg-slate-100 text-slate-500"
                            }`}
                          >
                            <Icon className="w-4 h-4" />
                          </div>
                          <div className="min-w-0">
                            <div className="text-sm font-semibold text-slate-900 truncate">
                              {item.label}
                            </div>
                            <div className="text-xs text-slate-400 truncate">
                              {item.group}
                            </div>
                          </div>
                        </div>

                        <ArrowRight
                          className={`w-4 h-4 shrink-0 transition-colors ${
                            active ? "text-blue-600" : "text-slate-300"
                          }`}
                        />
                      </button>
                    );
                  })
                )}
              </div>
            </div>

            {/* Bottom Keyboard Shortcuts Footer */}
            <div className="px-4 py-2.5 bg-slate-50/80 border-t border-slate-100 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
              <span className="flex items-center gap-1">
                <kbd className="px-1.5 py-0.5 font-semibold text-slate-600 bg-white border border-slate-200 rounded-lg shadow-2xs">
                  Ctrl
                </kbd>
                <kbd className="px-1.5 py-0.5 font-semibold text-slate-600 bg-white border border-slate-200 rounded-lg shadow-2xs">
                  K
                </kbd>
                <span>Open</span>
              </span>
              <span className="flex items-center gap-1">
                <kbd className="px-1.5 py-0.5 font-semibold text-slate-600 bg-white border border-slate-200 rounded-lg shadow-2xs">
                  ↑
                </kbd>
                <kbd className="px-1.5 py-0.5 font-semibold text-slate-600 bg-white border border-slate-200 rounded-lg shadow-2xs">
                  ↓
                </kbd>
                <span>Navigate</span>
              </span>
              <span className="flex items-center gap-1">
                <kbd className="px-1.5 py-0.5 font-semibold text-slate-600 bg-white border border-slate-200 rounded-lg shadow-2xs">
                  Enter
                </kbd>
                <span>Go</span>
              </span>
              <span className="flex items-center gap-1">
                <kbd className="px-1.5 py-0.5 font-semibold text-slate-600 bg-white border border-slate-200 rounded-lg shadow-2xs">
                  Esc
                </kbd>
                <span>Close</span>
              </span>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
