"use client";

import React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useAuth } from "@/context/AuthContext";
import {
  LayoutDashboard,
  Package,
  Users,
  Receipt,
  Settings,
  LogOut,
  ShoppingBag,
  ExternalLink,
  RotateCcw,
  RefreshCw,
} from "lucide-react";

export default function AdminSidebar() {
  const pathname = usePathname();
  const router = useRouter();
  const { setUser } = useAuth();

  const handleLogout = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    setUser(null);
    router.push("/login");
    router.refresh();
  };

  const navLinks = [
    {
      label: "Dashboard",
      href: "/admin",
      icon: LayoutDashboard,
      active: pathname === "/admin",
    },
    {
      label: "Products",
      href: "/admin/products",
      icon: Package,
      active: pathname === "/admin/products",
    },
    {
      label: "Users",
      href: "/admin/users",
      icon: Users,
      active: pathname === "/admin/users",
    },
    {
      label: "Orders",
      href: "/admin/orders",
      icon: Receipt,
      active: pathname === "/admin/orders",
    },
    {
      label: "Refunds",
      href: "/admin/refunds",
      icon: RotateCcw,
      active: pathname === "/admin/refunds",
    },
    {
      label: "Reconciliation",
      href: "/admin/reconciliation",
      icon: RefreshCw,
      active: pathname === "/admin/reconciliation",
    },
    {
      label: "Settings",
      href: "/admin/settings",
      icon: Settings,
      active: pathname === "/admin/settings",
    },
  ];

  return (
    <aside className="w-60 bg-[#0c182c] text-slate-300 p-5 flex flex-col justify-between shrink-0 min-h-screen">
      <div className="space-y-6">
        {/* Brand Logo matching screenshots */}
        <Link href="/" className="flex items-center gap-2.5 px-2">
          <div className="w-7 h-7 rounded-lg bg-blue-600 flex items-center justify-center text-white">
            <svg viewBox="0 0 24 24" fill="currentColor" className="w-4 h-4">
              <path d="M12 2L2 22h4.5l2.5-5.5h6l2.5 5.5H22L12 2zm0 6.5l2 4.5h-4l2-4.5z" />
            </svg>
          </div>
          <span className="text-lg font-bold tracking-tight text-white">
            ApexVault
          </span>
        </Link>

        {/* Main Navigation Menu */}
        <nav className="space-y-1">
          {navLinks.map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.label}
                href={item.href}
                className={`flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-semibold transition-all ${
                  item.active
                    ? "bg-blue-600 text-white shadow-sm shadow-blue-500/30"
                    : "text-slate-400 hover:text-white hover:bg-slate-800/60"
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>
      </div>

      {/* Bottom Actions: Store link & Logout */}
      <div className="pt-4 border-t border-slate-800 space-y-1">
        <Link
          href="/"
          className="flex items-center gap-3 px-3.5 py-2 text-xs font-semibold text-slate-400 hover:text-white hover:bg-slate-800/60 rounded-xl transition-all"
        >
          <ExternalLink className="w-4 h-4" />
          <span>View Store</span>
        </Link>

        <button
          type="button"
          onClick={handleLogout}
          className="w-full flex items-center gap-3 px-3.5 py-2 text-xs font-semibold text-rose-400 hover:text-rose-300 hover:bg-slate-800/60 rounded-xl transition-all cursor-pointer"
        >
          <LogOut className="w-4 h-4" />
          <span>Logout</span>
        </button>
      </div>
    </aside>
  );
}
