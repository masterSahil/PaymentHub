"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ShieldCheck } from "lucide-react";

export default function Footer() {
  const pathname = usePathname();

  // Hide footer in admin layout
  if (pathname?.startsWith("/admin")) {
    return null;
  }

  return (
    <footer className="bg-[#0b172a] text-slate-300 text-xs mt-auto">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-10">
          {/* Brand Info */}
          <div className="space-y-4">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-blue-600 flex items-center justify-center text-white">
                <svg viewBox="0 0 24 24" fill="currentColor" className="w-5 h-5">
                  <path d="M12 2L2 22h4.5l2.5-5.5h6l2.5 5.5H22L12 2zm0 6.5l2 4.5h-4l2-4.5z" />
                </svg>
              </div>
              <span className="text-xl font-bold tracking-tight text-white">
                ApexVault
              </span>
            </div>
            <p className="text-slate-400 text-xs leading-relaxed max-w-sm">
              Your trusted technology store with secure online checkout.
            </p>
            {/* Social icons */}
            <div className="flex items-center gap-3 text-slate-400">
              <span className="w-7 h-7 rounded-full bg-slate-800/80 hover:bg-blue-600 hover:text-white flex items-center justify-center cursor-pointer transition-colors">
                𝕏
              </span>
              <span className="w-7 h-7 rounded-full bg-slate-800/80 hover:bg-blue-600 hover:text-white flex items-center justify-center cursor-pointer transition-colors">
                in
              </span>
              <span className="w-7 h-7 rounded-full bg-slate-800/80 hover:bg-blue-600 hover:text-white flex items-center justify-center cursor-pointer transition-colors">
                github
              </span>
            </div>
          </div>

          {/* Quick Links */}
          <div>
            <h4 className="font-semibold text-white mb-3 text-sm">Quick Links</h4>
            <ul className="space-y-2.5 text-slate-400">
              <li>
                <Link href="/" className="hover:text-white transition-colors">
                  Home
                </Link>
              </li>
              <li>
                <Link href="/products" className="hover:text-white transition-colors">
                  Products
                </Link>
              </li>
              <li>
                <Link href="/my-orders" className="hover:text-white transition-colors">
                  My Receipts
                </Link>
              </li>
            </ul>
          </div>

          {/* Support */}
          <div>
            <h4 className="font-semibold text-white mb-3 text-sm">Support</h4>
            <ul className="space-y-2.5 text-slate-400">
              <li>
                <Link href="/#faq" className="hover:text-white transition-colors">
                  FAQ
                </Link>
              </li>
              <li>
                <Link href="/#contact" className="hover:text-white transition-colors">
                  Contact Us
                </Link>
              </li>
              <li>
                <Link href="/#about" className="hover:text-white transition-colors">
                  About
                </Link>
              </li>
            </ul>
          </div>

          {/* Secure Checkout */}
          <div>
            <h4 className="font-semibold text-white mb-3 text-sm flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-emerald-400" />
              Secure Online Checkout
            </h4>
            <div className="bg-slate-900/80 rounded-xl p-3 border border-slate-800 space-y-3">
              <div className="flex items-center gap-2">
                <div className="w-6 h-6 rounded bg-blue-600 flex items-center justify-center text-white font-bold text-xs">
                  P
                </div>
                <span className="font-bold text-white text-sm">PaymentHub</span>
              </div>
              {/* Payment badges */}
              <div className="flex items-center gap-2 pt-1">
                <span className="px-2 py-0.5 rounded bg-white text-blue-900 font-extrabold text-[10px]">
                  VISA
                </span>
                <span className="px-2 py-0.5 rounded bg-white text-orange-600 font-bold text-[10px]">
                  mastercard
                </span>
                <span className="px-2 py-0.5 rounded bg-black text-white font-semibold text-[10px]">
                   Pay
                </span>
                <span className="px-2 py-0.5 rounded bg-white text-slate-700 font-semibold text-[10px]">
                  G Pay
                </span>
              </div>
            </div>
            <div className="flex items-center gap-3 text-slate-400 text-[11px] mt-4">
              <Link href="/#privacy" className="hover:text-slate-200">
                Privacy Policy
              </Link>
              <span>•</span>
              <Link href="/#terms" className="hover:text-slate-200">
                Terms of Service
              </Link>
            </div>
          </div>
        </div>

        <div className="border-t border-slate-800/80 mt-10 pt-6 text-center text-slate-400 text-[11px]">
          © {new Date().getFullYear()} ApexVault Inc. All rights reserved. Powered by PaymentHub.
        </div>
      </div>
    </footer>
  );
}
