"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import type { ColumnDef } from "@tanstack/react-table";
import {
  ShoppingBag,
  CreditCard,
  CheckCircle2,
  Users,
  RotateCcw,
  ArrowUpRight,
  Clock,
  FileText,
} from "lucide-react";
import { StatCardsSkeleton } from "@/components/Skeletons";
import AdminStatCard from "@/components/ui/AdminStatCard";
import AdminDataTable, { type AdminColumnMeta } from "@/components/ui/AdminDataTable";
import PaymentActivityChart, {
  type DailyActivityPoint,
} from "@/components/admin/PaymentActivityChart";
import { RefundStatusBadge } from "@/components/ui/StatusBadge";
import { formatINR, formatShortDate } from "@/lib/utils";

export const dynamic = "force-dynamic";

interface AdminStats {
  totalOrders: number;
  paidOrdersCount?: number;
  totalRevenue: number;
  successRate: number;
  totalUsers: number;
  totalProducts?: number;
  weeklyVolume: number;
  totalRefundedAmount?: number;
  refundsAccepted?: number;
  refundsPending?: number;
  refundsRejected?: number;
  dailyActivity: DailyActivityPoint[];
}

interface PendingRefundRow {
  id: string;
  orderId: string;
  amount: number;
  status: string;
  reason: string;
  createdAt: string;
  order?: {
    id: string;
    invoiceNumber: string;
    amount: number;
    user?: { name?: string; email?: string };
    product?: { title?: string };
  };
}

export default function AdminDashboardPage() {
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [pendingRefunds, setPendingRefunds] = useState<PendingRefundRow[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/admin/stats", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
      .then((data) => {
        if (data.stats) setStats(data.stats);
        if (Array.isArray(data.pendingRefunds)) {
          setPendingRefunds(data.pendingRefunds);
        }
      })
      .catch((err) => console.error("[Admin Dashboard Fetch Error]", err))
      .finally(() => setLoading(false));
  }, []);

  const refundColumns = useMemo<ColumnDef<PendingRefundRow, unknown>[]>(
    () => [
      {
        accessorFn: (row) => row.order?.invoiceNumber || row.orderId,
        id: "invoice",
        header: "Invoice",
        cell: ({ row }) => {
          const item = row.original;
          return (
            <div>
              <Link
                href={`/orders/${item.orderId}/receipt`}
                className="font-semibold text-slate-900 hover:text-blue-600 transition-colors"
              >
                {item.order?.invoiceNumber || item.orderId}
              </Link>
              <div className="text-xs text-slate-400 mt-0.5">
                {formatShortDate(item.createdAt, "en-IN")}
              </div>
            </div>
          );
        },
      },
      {
        accessorFn: (row) => row.order?.user?.name || "Customer",
        id: "customer",
        header: "Customer",
        cell: ({ row }) => {
          const user = row.original.order?.user;
          return (
            <div className="min-w-0">
              <div className="font-medium text-slate-800 truncate max-w-[160px]">
                {user?.name || "Customer"}
              </div>
              {user?.email && (
                <div className="text-xs text-slate-400 truncate max-w-[160px]">
                  {user.email}
                </div>
              )}
            </div>
          );
        },
      },
      {
        accessorKey: "amount",
        header: "Amount",
        cell: ({ row }) => (
          <div>
            <div className="font-bold text-slate-900 tabular-nums">
              {formatINR(Number(row.original.amount))}
            </div>
            <div className="text-xs text-slate-400 tabular-nums">
              of {formatINR(Number(row.original.order?.amount || 0))}
            </div>
          </div>
        ),
      },
      {
        accessorKey: "status",
        header: "Status",
        cell: ({ row }) => <RefundStatusBadge status={row.original.status} />,
      },
      {
        id: "actions",
        header: "Action",
        enableSorting: false,
        meta: { align: "right" } satisfies AdminColumnMeta,
        cell: ({ row }) => (
          <div className="inline-flex items-center justify-end gap-1.5">
            <Link
              href={`/orders/${row.original.orderId}/receipt`}
              title="View receipt"
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"
            >
              <FileText className="w-4 h-4" />
            </Link>
            <Link
              href="/admin/refunds"
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 text-xs font-semibold transition-colors"
            >
              <span>Review</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        ),
      },
    ],
    []
  );

  const totalOrders = stats?.totalOrders ?? 0;
  const paidOrdersCount = stats?.paidOrdersCount ?? 0;
  const totalRevenue = formatINR(Number(stats?.totalRevenue ?? 0));
  const successRate = `${stats?.successRate ?? 0}%`;
  const totalCustomers = Number(stats?.totalUsers ?? 0);
  const totalProducts = Number(stats?.totalProducts ?? 0);
  const weeklyVolume = Number(stats?.weeklyVolume ?? 0);
  const totalRefunded = formatINR(Number(stats?.totalRefundedAmount ?? 0));
  const refundsAccepted = Number(stats?.refundsAccepted ?? 0);
  const refundsPending = Number(stats?.refundsPending ?? 0);
  const refundsRejected = Number(stats?.refundsRejected ?? 0);
  const dailyActivity: DailyActivityPoint[] = Array.isArray(stats?.dailyActivity)
    ? stats.dailyActivity
    : [];

  return (
    <div className="space-y-6 w-full">
      {/* Top Header */}
      <div>
        <h1 className="text-2xl sm:text-[28px] font-bold text-slate-900 tracking-tight">
          Admin Dashboard
        </h1>
        <p className="text-sm text-slate-500 mt-1">
          Live overview of your store activity
        </p>
      </div>

      {/* 5 Stat Cards in 1 Row */}
      {loading ? (
        <StatCardsSkeleton count={5} />
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          <AdminStatCard
            label="Total Orders"
            value={totalOrders}
            tone="blue"
            icon={<ShoppingBag className="w-4 h-4" />}
            hint={<span>{paidOrdersCount} captured orders</span>}
          />

          <AdminStatCard
            label="Total Revenue"
            value={totalRevenue}
            tone="blue"
            icon={<CreditCard className="w-4 h-4" />}
            hint={
              <span>
                ₹{weeklyVolume.toLocaleString("en-IN", { minimumFractionDigits: 2 })} in last 7 days
              </span>
            }
          />

          <AdminStatCard
            label="Successful Payments"
            value={successRate}
            tone="blue"
            icon={<CheckCircle2 className="w-4 h-4" />}
            hint={
              <span>
                {paidOrdersCount} of {totalOrders} orders settled
              </span>
            }
          />

          <AdminStatCard
            label="Total Customers"
            value={totalCustomers.toLocaleString("en-IN")}
            tone="blue"
            icon={<Users className="w-4 h-4" />}
            hint={<span>{totalProducts} active catalog items</span>}
          />

          <AdminStatCard
            label="Total Refunded"
            value={totalRefunded}
            tone="blue"
            icon={<RotateCcw className="w-4 h-4" />}
            hint={
              <span>
                {refundsAccepted} accepted · {refundsPending} pending · {refundsRejected} rejected
              </span>
            }
          />
        </div>
      )}

      {/* Pending Refund Requests Table & Recharts 7-Day Payment Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-7 flex flex-col [&>*]:flex-1">
          <AdminDataTable
            data={pendingRefunds}
            columns={refundColumns}
            getRowId={(row) => row.id}
            loading={loading}
            skeletonRows={4}
            skeletonCols={5}
            title="Pending Refund Requests"
            badgeCount={refundsPending}
            subtitle="Customer refund appeals awaiting review or gateway settlement"
            minBodyHeightClass="min-h-[260px]"
            emptyIcon={<Clock className="w-5 h-5" />}
            emptyTitle="No pending refund requests"
            emptyDescription="All customer refund appeals have been reviewed and settled."
            emptyAction={
              <Link
                href="/admin/refunds"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:border-blue-300 hover:text-blue-600 text-sm font-semibold text-slate-700 transition-colors shadow-2xs"
              >
                <span>Browse Refund History</span>
                <ArrowUpRight className="w-4 h-4" />
              </Link>
            }
            footer={
              <div className="flex items-center justify-between gap-3">
                <span className="text-xs text-slate-500">
                  {refundsPending > 0
                    ? `Showing ${pendingRefunds.length} of ${refundsPending} pending ${
                        refundsPending === 1 ? "request" : "requests"
                      }`
                    : "Queue clear — all appeals resolved"}
                </span>
                <Link
                  href="/admin/refunds"
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-slate-200 hover:border-blue-300 hover:text-blue-600 text-sm font-semibold text-slate-700 shadow-2xs transition-colors"
                >
                  <span>Full Refunds Workspace</span>
                  <ArrowUpRight className="w-4 h-4" />
                </Link>
              </div>
            }
          />
        </div>

        <div className="lg:col-span-5 flex flex-col [&>*]:flex-1">
          <PaymentActivityChart
            data={dailyActivity}
            weeklyVolume={weeklyVolume}
            loading={loading}
          />
        </div>
      </div>
    </div>
  );
}
