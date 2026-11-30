"use client";

import React, { useSyncExternalStore } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ShoppingBag, ShieldCheck, User as UserIcon } from "lucide-react";
import { useCart } from "@/context/CartContext";
import { useAuth } from "@/context/AuthContext";
import { isAdminPortalUser } from "@/lib/permissions";
import { BrandLogoMark } from "@/components/BrandLogo";
import CustomerNotificationBell from "@/components/CustomerNotificationBell";

const emptySubscribe = () => () => {};

export default function Navbar() {
  const pathname = usePathname();
  const { totalItems } = useCart();
  const { user } = useAuth();
  const mounted = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );

  // Don't show public navbar on admin pages
  if (pathname?.startsWith("/admin")) {
    return null;
  }

  const isAdmin = Boolean(user && isAdminPortalUser(user));
  const isLoggedInUser = Boolean(user && !isAdmin);

  const navLinks = [
    { label: "Home", href: "/" },
    ...(isLoggedInUser ? [{ label: "My Receipts", href: "/my-orders" }] : []),
  ];

  return (
    <header className="sticky top-0 z-50 w-full bg-white/95 backdrop-blur-md border-b border-slate-100 transition-all">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
        {/* Brand Logo */}
        <Link href="/" className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-blue-600 flex items-center justify-center text-white shadow-sm shadow-blue-500/20">
            <BrandLogoMark className="w-5 h-5" />
          </div>
          <span className="text-xl font-bold tracking-tight text-slate-900">
            PaymentHub
          </span>
        </Link>

        {/* Navigation Links */}
        <nav className="hidden md:flex items-center gap-7">
          {navLinks.map((link) => {
            const isActive = pathname === link.href;
            return (
              <Link
                key={link.label}
                href={link.href}
                className={`text-sm font-medium transition-colors ${
                  isActive ? "text-blue-600 font-semibold" : "text-slate-600 hover:text-blue-600"
                }`}
              >
                {link.label}
              </Link>
            );
          })}
        </nav>

        {/* Right Action Icons: Cart (non-admin), Notifications (customer) & User */}
        <div className="flex items-center gap-3">
          {!isAdmin && (
            <Link
              href="/checkout"
              className="relative p-2 text-slate-700 hover:text-blue-600 transition-colors rounded-full hover:bg-slate-100"
              aria-label="Shopping Cart"
            >
              <ShoppingBag className="w-5 h-5" />
              {mounted && totalItems > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[20px] h-5 px-1 rounded-full bg-blue-600 text-white text-xs font-bold flex items-center justify-center shadow-sm">
                  {totalItems}
                </span>
              )}
            </Link>
          )}

          {isLoggedInUser && <CustomerNotificationBell />}

          {/* User profile / Login */}
          {user ? (
            isAdmin ? (
              <div className="inline-flex items-center gap-1 p-1 rounded-full bg-slate-50/90 border border-slate-200/90 shadow-2xs">
                <Link
                  href="/admin"
                  className="inline-flex items-center gap-1.5 px-3 py-1 text-xs sm:text-sm font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-full transition-colors"
                >
                  <ShieldCheck className="w-3.5 h-3.5 text-blue-600" />
                  <span>Admin</span>
                </Link>
                <Link
                  href="/admin/settings"
                  className="w-7 h-7 rounded-full bg-blue-600 text-white font-bold text-xs flex items-center justify-center hover:bg-blue-700 transition-colors shrink-0"
                  title={`${user.name} (Profile & Settings)`}
                  aria-label={`${user.name} Profile`}
                >
                  {user.name.charAt(0).toUpperCase()}
                </Link>
              </div>
            ) : (
              <Link
                href="/profile"
                className="w-9 h-9 rounded-full bg-slate-100 text-slate-700 font-bold text-sm flex items-center justify-center hover:bg-blue-50 hover:text-blue-600 transition-colors border border-slate-200"
                title={user.name}
                aria-label={`${user.name} Profile`}
              >
                {user.name.charAt(0).toUpperCase()}
              </Link>
            )
          ) : (
            <Link
              href="/login"
              className="p-2 text-slate-700 hover:text-blue-600 transition-colors rounded-full hover:bg-slate-100"
              title="Sign in"
            >
              <UserIcon className="w-5 h-5" />
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}
