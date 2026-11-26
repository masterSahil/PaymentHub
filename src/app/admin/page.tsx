"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  ShoppingBag,
  CreditCard,
  CheckCircle2,
  Users,
} from "lucide-react";
import { StatCardsSkeleton, TableSkeleton } from "@/components/Skeletons";
import { getOrderStatusMeta } from "@/lib/refund-status";

export const dynamic = "force-dynamic";

interface DailyActivityPoint {
  day: string;
  amount: number;
  heightPercent: number;
}

interface AdminStats {
  totalOrders: number;
  totalRevenue: number;
  successRate: number;
  totalUsers: number;
  weeklyVolume: number;
  dailyActivity: DailyActivityPoint[];
}

interface RecentOrderRow {
  id: string;
  invoiceNumber: string;
  amount: number;
  status: string;
  user?: { name?: string };
}

export default function AdminDashboardPage() {
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [recentOrders, setRecentOrders] = useState<RecentOrderRow[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/admin/stats")
      .then((r) => r.json())
      .then((data) => {
        if (data.stats) setStats(data.stats);
        if (Array.isArray(data.recentOrders)) setRecentOrders(data.recentOrders);
      })
      .catch((err) => console.error("[Admin Dashboard Fetch Error]", err))
      .finally(() => setLoading(false));
  }, []);

  const totalOrders = stats?.totalOrders ?? 0;
  const totalRevenue = `₹${Number(stats?.totalRevenue ?? 0).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
  const successRate = `${stats?.successRate ?? 0}%`;
  const totalCustomers = Number(stats?.totalUsers ?? 0);
  const weeklyVolume = Number(stats?.weeklyVolume ?? 0);
  const dailyActivity: DailyActivityPoint[] = Array.isArray(stats?.dailyActivity)
    ? stats.dailyActivity
    : [];

  return (
    <div className="space-y-6 max-w-7xl">
      {/* Top Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-black text-slate-900 tracking-tight">
            Admin Dashboard
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Live overview of your store activity
          </p>
        </div>

        <div className="flex items-center gap-2.5 bg-white px-3 py-1.5 rounded-full border border-slate-200/90 shadow-2xs">
          <div className="w-6 h-6 rounded-full bg-blue-600 text-white font-bold text-xs flex items-center justify-center">
            A
          </div>
          <span className="text-xs font-semibold text-slate-800">Admin</span>
        </div>
      </div>

      {loading ? (
        <div className="space-y-6">
          <StatCardsSkeleton count={4} />
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200/90 p-5 shadow-2xs">
              <TableSkeleton rows={5} cols={4} />
            </div>
            <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200/90 p-5 shadow-2xs space-y-4 animate-pulse">
              <div className="h-4 w-44 rounded bg-slate-200" />
              <div className="h-48 flex items-end justify-between gap-3 px-2 border-b border-slate-100">
                {[45, 70, 35, 85, 55, 65, 90].map((h, i) => (
                  <div key={i} className="flex-1 flex flex-col items-center gap-2 h-full justify-end">
                    <div className="w-full max-w-[28px] rounded-t-md bg-slate-200" style={{ height: `${h}%` }} />
                    <div className="h-2.5 w-8 rounded bg-slate-200/70" />
                  </div>
                ))}
              </div>
              <div className="h-3 w-full rounded bg-slate-200/70" />
            </div>
          </div>
        </div>
      ) : (
        <>
          {/* 4 Stat Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-2xs space-y-3">
              <div className="w-8 h-8 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
                <ShoppingBag className="w-4 h-4" />
              </div>
              <div>
                <div className="text-xs font-medium text-slate-500">Total Orders</div>
                <div className="text-2xl font-black text-slate-900 mt-1">{totalOrders}</div>
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-2xs space-y-3">
              <div className="w-8 h-8 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
                <CreditCard className="w-4 h-4" />
              </div>
              <div>
                <div className="text-xs font-medium text-slate-500">Total Revenue</div>
                <div className="text-2xl font-black text-slate-900 mt-1">{totalRevenue}</div>
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-2xs space-y-3">
              <div className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
                <CheckCircle2 className="w-4 h-4" />
              </div>
              <div>
                <div className="text-xs font-medium text-slate-500">Successful Payments</div>
                <div className="text-2xl font-black text-slate-900 mt-1">{successRate}</div>
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-2xs space-y-3">
              <div className="w-8 h-8 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
                <Users className="w-4 h-4" />
              </div>
              <div>
                <div className="text-xs font-medium text-slate-500">Total Customers</div>
                <div className="text-2xl font-black text-slate-900 mt-1">
                  {totalCustomers.toLocaleString("en-IN")}
                </div>
              </div>
            </div>
          </div>

          {/* Grid: Recent Orders & Real 7-Day Payment Activity */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200/90 p-5 shadow-2xs space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-slate-900">Recent Orders</h2>
                <Link
                  href="/admin/orders"
                  className="text-xs font-semibold text-blue-600 hover:text-blue-700 flex items-center gap-1"
                >
                  <span>View All</span>
                  <ArrowRight className="w-3 h-3" />
                </Link>
              </div>

              {recentOrders.length === 0 ? (
                <div className="py-12 text-center text-xs text-slate-400">
                  No orders recorded yet.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-left">
                    <thead className="border-b border-slate-100 text-slate-400 font-medium">
                      <tr>
                        <th className="py-2.5 px-3">Order #</th>
                        <th className="py-2.5 px-3">Customer</th>
                        <th className="py-2.5 px-3">Amount</th>
                        <th className="py-2.5 px-3 text-right">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {recentOrders.map((order) => {
                        const statusMeta = getOrderStatusMeta(order.status);

                        return (
                          <tr key={order.id} className="hover:bg-slate-50/70">
                            <td className="py-3 px-3 font-semibold text-slate-800">
                              {order.invoiceNumber}
                            </td>
                            <td className="py-3 px-3 text-slate-600">
                              {order.user?.name || "Customer"}
                            </td>
                            <td className="py-3 px-3 font-bold text-slate-900">
                              ₹{Number(order.amount).toFixed(2)}
                            </td>
                            <td className="py-3 px-3 text-right">
                              <span
                                className={`px-2 py-0.5 rounded text-[10px] font-bold ${statusMeta.badgeClass}`}
                              >
                                {statusMeta.label}
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200/90 p-5 shadow-2xs space-y-4">
              <h2 className="text-sm font-bold text-slate-900">Payment Activity (Last 7 Days)</h2>

              <div className="h-48 pt-6 flex items-end justify-between gap-3 px-2 border-b border-slate-100">
                {dailyActivity.map((bar, i) => (
                  <div
                    key={i}
                    className="flex-1 flex flex-col items-center gap-2 h-full justify-end group"
                    title={`${bar.day}: ₹${bar.amount.toFixed(2)}`}
                  >
                    <div
                      className={`w-full max-w-[28px] rounded-t-md transition-all duration-300 ${
                        bar.amount > 0
                          ? "bg-blue-500 group-hover:bg-blue-600"
                          : "bg-slate-200"
                      }`}
                      style={{ height: `${bar.heightPercent}%` }}
                    />
                    <span className="text-[10px] text-slate-400 font-medium whitespace-nowrap">
                      {bar.day}
                    </span>
                  </div>
                ))}
              </div>

              <div className="flex items-center justify-between text-xs text-slate-500 pt-1">
                <span>Weekly Volume</span>
                <span className="font-bold text-slate-900">
                  ₹{weeklyVolume.toLocaleString("en-IN", { minimumFractionDigits: 2 })} captured
                </span>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

function ArrowRight({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className={className}>
      <path d="M5 12h14M12 5l7 7-7 7" />
    </svg>
  );
}
