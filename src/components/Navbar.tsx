"use client";

import React, { useSyncExternalStore } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ShoppingBag, User as UserIcon } from "lucide-react";
import { useCart } from "@/context/CartContext";
import { useAuth } from "@/context/AuthContext";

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

  const isAdmin = user?.role === "admin";
  const isLoggedInUser = Boolean(user && !isAdmin);

  const navLinks = [
    { label: "Home", href: "/" },
    { label: "Products", href: "/products" },
    ...(isLoggedInUser ? [{ label: "My Receipts", href: "/my-orders" }] : []),
  ];

  return (
    <header className="sticky top-0 z-50 w-full bg-white/95 backdrop-blur-md border-b border-slate-100 transition-all">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
        {/* Brand Logo */}
        <Link href="/" className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-blue-600 flex items-center justify-center text-white shadow-sm shadow-blue-500/20">
            <svg viewBox="0 0 24 24" fill="currentColor" className="w-5 h-5">
              <path d="M12 2L2 22h4.5l2.5-5.5h6l2.5 5.5H22L12 2zm0 6.5l2 4.5h-4l2-4.5z" />
            </svg>
          </div>
          <span className="text-xl font-bold tracking-tight text-slate-900">
            ApexVault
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

        {/* Right Action Icons: Cart (non-admin) & User */}
        <div className="flex items-center gap-4">
          {!isAdmin && (
            <Link
              href="/checkout"
              className="relative p-2 text-slate-700 hover:text-blue-600 transition-colors rounded-full hover:bg-slate-100"
              aria-label="Shopping Cart"
            >
              <ShoppingBag className="w-5 h-5" />
              {mounted && totalItems > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[20px] h-5 px-1 rounded-full bg-blue-600 text-white text-[11px] font-bold flex items-center justify-center shadow-sm">
                  {totalItems}
                </span>
              )}
            </Link>
          )}

          {/* User profile / Login */}
          {user ? (
            <div className="flex items-center gap-2 pl-2 border-l border-slate-200">
              {isAdmin && (
                <Link
                  href="/admin"
                  className="px-2.5 py-1 text-xs font-semibold text-blue-600 bg-blue-50 rounded-lg hover:bg-blue-100 transition-colors"
                >
                  Admin
                </Link>
              )}
              <Link
                href="/profile"
                className="w-8 h-8 rounded-full bg-slate-100 text-slate-700 font-bold text-xs flex items-center justify-center hover:bg-blue-50 hover:text-blue-600 transition-colors border border-slate-200"
                title={user.name}
              >
                {user.name.charAt(0).toUpperCase()}
              </Link>
            </div>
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
