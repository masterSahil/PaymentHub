"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import ProductCard, { ProductItem } from "@/components/ProductCard";
import { ProductGridSkeleton } from "@/components/Skeletons";
import {
  ShieldCheck,
  CreditCard,
  Percent,
  CheckCircle2,
  ArrowRight,
} from "lucide-react";

export default function HomePage() {
  const [products, setProducts] = useState<ProductItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/products")
      .then((res) => res.json())
      .then((data) => {
        if (data.products) setProducts(data.products);
      })
      .catch((e) => console.error(e))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-10">
      {/* 1. Hero Section */}
      <section className="relative rounded-3xl bg-gradient-to-br from-white via-slate-50/60 to-blue-50/70 border border-slate-200/80 p-7 sm:p-10 lg:p-14 overflow-hidden shadow-xs">
        {/* Subtle soft background accent */}
        <div className="absolute -top-24 -right-24 w-96 h-96 bg-blue-100/60 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute -bottom-24 left-1/3 w-72 h-72 bg-indigo-100/40 rounded-full blur-3xl pointer-events-none" />

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center relative z-10">
          {/* Left Content Column */}
          <div className="lg:col-span-6 space-y-6">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-blue-50 border border-blue-100 text-xs font-semibold text-blue-700">
              <span className="w-1.5 h-1.5 rounded-full bg-blue-600" />
              <span>Powered by ApexVault • PaymentHub</span>
            </div>

            <div className="space-y-4">
              <h1 className="text-4xl sm:text-5xl font-extrabold tracking-tight text-slate-900 leading-[1.1]">
                Premium Tech. <br />
                <span className="text-blue-600">Seamless Payments.</span>
              </h1>

              <p className="text-slate-600 text-base max-w-md leading-relaxed">
                Curated hardware and workspace essentials for creators and developers.
                Checkout effortlessly in INR with 18% GST included.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Link
                href="/products"
                className="group px-6 py-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold text-sm transition-all shadow-sm shadow-blue-600/20 active:scale-[0.98] flex items-center gap-2"
              >
                <span>Shop Products</span>
                <ArrowRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" />
              </Link>
            </div>
          </div>

          {/* Right Column: Clean Editorial Image */}
          <div className="lg:col-span-6">
            <div className="relative rounded-2xl overflow-hidden bg-slate-100 border border-slate-200/80 shadow-md">
              <img
                src="https://images.unsplash.com/photo-1593642632823-8f785ba67e45?auto=format&fit=crop&w=1000&q=85"
                alt="Premium Technology Workspace"
                className="w-full h-64 sm:h-80 object-cover"
              />
              {/* Single clean floating glass badge */}
              <div className="absolute bottom-4 left-4 right-4 sm:right-auto bg-white/92 backdrop-blur-md border border-white/80 rounded-xl px-4 py-3 shadow-lg flex items-center gap-3">
                <div className="w-9 h-9 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
                  <CheckCircle2 className="w-5 h-5" />
                </div>
                <div>
                  <div className="text-xs font-bold text-slate-900">
                    Instant INR Checkout
                  </div>
                  <div className="text-[11px] text-slate-500">
                    Cards, UPI, NetBanking &amp; Wallets
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 2. Value Props Bar matching reference screenshot */}
      <section className="bg-white rounded-2xl border border-slate-200/90 p-4 sm:p-5 shadow-xs">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-6 divide-y md:divide-y-0 md:divide-x divide-slate-100 text-center">
          <div className="flex items-center justify-center gap-3 pt-3 md:pt-0">
            <div className="w-9 h-9 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div className="text-left">
              <div className="font-bold text-xs text-slate-900">Secure Payments</div>
              <div className="text-[11px] text-slate-500">with PaymentHub</div>
            </div>
          </div>

          <div className="flex items-center justify-center gap-3 pt-3 md:pt-0">
            <div className="w-9 h-9 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
              <Percent className="w-5 h-5" />
            </div>
            <div className="text-left">
              <div className="font-bold text-xs text-slate-900">GST Included</div>
              <div className="text-[11px] text-slate-500">(18% India standard)</div>
            </div>
          </div>

          <div className="flex items-center justify-center gap-3 pt-3 md:pt-0">
            <div className="w-9 h-9 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
              <CreditCard className="w-5 h-5" />
            </div>
            <div className="text-left">
              <div className="font-bold text-xs text-slate-900">Multiple Payment</div>
              <div className="text-[11px] text-slate-500">Methods supported</div>
            </div>
          </div>

          <div className="flex items-center justify-center gap-3 pt-3 md:pt-0">
            <div className="w-9 h-9 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-5 h-5" />
            </div>
            <div className="text-left">
              <div className="font-bold text-xs text-slate-900">Trusted in India</div>
              <div className="text-[11px] text-slate-500">Fast pan-India fulfillment</div>
            </div>
          </div>
        </div>
      </section>

      {/* 3. Our Products Section matching reference screenshot */}
      <section id="products" className="space-y-6 pt-2">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">Our Products</h2>
            <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
              Premium technology for developers and creators
            </p>
          </div>
          <Link
            href="/products"
            className="text-xs font-bold text-blue-600 hover:text-blue-700 flex items-center gap-1"
          >
            <span>View All Products</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        {/* 6 Product Cards Grid matching reference */}
        {loading ? (
          <ProductGridSkeleton count={6} />
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {products.map((product) => (
              <ProductCard key={product.id || product.slug} product={product} />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
