"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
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
  Eye,
} from "lucide-react";
import { StatCardsSkeleton } from "@/components/Skeletons";
import AdminStatCard from "@/components/ui/AdminStatCard";
import AdminDataTable, { type AdminColumnMeta } from "@/components/ui/AdminDataTable";
import ActionMenu from "@/components/ui/ActionMenu";
import CopyButton from "@/components/ui/CopyButton";
import DateRangeFilter from "@/components/ui/DateRangeFilter";
import ExportCsvButton from "@/components/ui/ExportCsvButton";
import { FormAlert } from "@/components/ui/FormField";
import { RefundStatusBadge } from "@/components/ui/StatusBadge";
import PaymentActivityChart, {
  type DailyActivityPoint,
} from "@/components/admin/PaymentActivityChart";
import RefundDetailDrawer, {
  type RefundDetailRecord,
} from "@/components/admin/RefundDetailDrawer";
import { useAuth } from "@/context/AuthContext";
import {
  appendDateRangeParams,
  type DateRangeValue,
} from "@/hooks/useAdminTableState";
import { downloadRawCsvRows, type CsvCellValue } from "@/lib/csv";
import { fetchJsonWithTimeout, isAbortError } from "@/lib/fetch-utils";
import { hasPermission, PERMISSIONS } from "@/lib/permissions";
import { getReceiptPdfUrl } from "@/lib/receipt-url";
import { formatDate, formatDateParts, formatINR, getErrorMessage } from "@/lib/utils";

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

type PendingRefundRow = RefundDetailRecord;

export default function AdminDashboardPage() {
  const { user } = useAuth();
  const canViewRefunds = hasPermission(
    user?.permissions,
    PERMISSIONS.REFUNDS_READ
  );
  const canResolveRefunds = hasPermission(
    user?.permissions,
    PERMISSIONS.REFUNDS_RESOLVE
  );

  const [stats, setStats] = useState<AdminStats | null>(null);
  const [pendingRefunds, setPendingRefunds] = useState<PendingRefundRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [dateRange, setDateRange] = useState<DateRangeValue>({
    preset: "all",
    startDate: "",
    endDate: "",
  });
  const [selectedRefund, setSelectedRefund] = useState<PendingRefundRow | null>(
    null
  );
  const [loadError, setLoadError] = useState<string | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    const params = new URLSearchParams();
    appendDateRangeParams(params, dateRange);
    const qs = params.toString();

    fetchJsonWithTimeout<{
      stats?: AdminStats;
      pendingRefunds?: PendingRefundRow[];
      error?: string;
    }>(`/api/admin/stats${qs ? `?${qs}` : ""}`, { signal: controller.signal })
      .then(({ ok, status, data }) => {
        if (!ok) {
          throw new Error(data.error || `Failed to load dashboard (${status}).`);
        }
        if (controller.signal.aborted) return;
        setLoadError(null);
        if (data.stats) setStats(data.stats);
        if (Array.isArray(data.pendingRefunds)) {
          setPendingRefunds(data.pendingRefunds);
        }
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted || isAbortError(err)) return;
        setLoadError(getErrorMessage(err, "Failed to load dashboard overview."));
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => {
      controller.abort();
    };
  }, [dateRange]);

  const handleExportDashboard = useCallback(async () => {
    setExportError(null);
    const params = new URLSearchParams({ all: "true" });
    appendDateRangeParams(params, dateRange);

    const { ok, data } = await fetchJsonWithTimeout<{
      stats?: AdminStats;
      pendingRefunds?: PendingRefundRow[];
      error?: string;
    }>(`/api/admin/stats?${params.toString()}`);
    if (!ok) {
      throw new Error(data.error || "Failed to export dashboard data.");
    }

    const s: AdminStats = data.stats ?? stats ?? {
      totalOrders: 0,
      totalRevenue: 0,
      successRate: 0,
      totalUsers: 0,
      weeklyVolume: 0,
      dailyActivity: [],
    };
    const activity: DailyActivityPoint[] = Array.isArray(s.dailyActivity)
      ? s.dailyActivity
      : [];
    const refunds: PendingRefundRow[] = Array.isArray(data.pendingRefunds)
      ? data.pendingRefunds
      : pendingRefunds;

    const rows: CsvCellValue[][] = [
      ["Section", "Metric / Reference", "Customer / Details", "Amount / Value", "Count / Status", "Date / Period"],
      ["Summary KPI", "Total Orders", "All recorded orders", s.totalOrders, `${s.paidOrdersCount ?? 0} captured`, "All Time"],
      ["Summary KPI", "Total Revenue (INR)", "Net captured revenue", Number(s.totalRevenue ?? 0).toFixed(2), `${Number(s.weeklyVolume ?? 0).toFixed(2)} in last 7 days`, "All Time"],
      ["Summary KPI", "Successful Payments", "Order settlement rate", `${s.successRate ?? 0}%`, `${s.paidOrdersCount ?? 0} of ${s.totalOrders} settled`, "All Time"],
      ["Summary KPI", "Total Customers", "Registered accounts", Number(s.totalUsers ?? 0), `${Number(s.totalProducts ?? 0)} catalog items`, "All Time"],
      ["Summary KPI", "Total Refunded (INR)", "Processed bank payouts", Number(s.totalRefundedAmount ?? 0).toFixed(2), `${s.refundsAccepted ?? 0} accepted / ${s.refundsPending ?? 0} pending / ${s.refundsRejected ?? 0} rejected`, "All Time"],
      [],
      ["7-Day Payment Activity", "Day", "Net Captured Volume (INR)", "Orders Settled", "", "Period"],
      ...activity.map((pt) => [
        "7-Day Activity",
        pt.day,
        Number(pt.amount ?? 0).toFixed(2),
        pt.ordersCount ?? 0,
        "",
        pt.day,
      ]),
      [],
      ...(canViewRefunds
        ? [
            [
              "Pending Refund Requests",
              "Invoice Number",
              "Customer Name & Email",
              "Refund Amount (INR)",
              "Status",
              "Requested At",
            ],
            ...refunds.map((ref) => [
              "Pending Refund",
              ref.order?.invoiceNumber || ref.orderId,
              `${ref.order?.user?.name || "Customer"}${
                ref.order?.user?.email ? ` (${ref.order.user.email})` : ""
              }`,
              Number(ref.amount ?? 0).toFixed(2),
              ref.status,
              formatDate(ref.createdAt),
            ]),
          ]
        : []),
    ];

    downloadRawCsvRows("dashboard-overview", rows);
  }, [canViewRefunds, dateRange, pendingRefunds, stats]);

  const refundColumns = useMemo<ColumnDef<PendingRefundRow, unknown>[]>(
    () => [
      {
        accessorFn: (row) => row.order?.invoiceNumber || row.orderId,
        id: "invoice",
        header: "Invoice",
        cell: ({ row }) => {
          const item = row.original;
          const inv = item.order?.invoiceNumber || "";
          return (
            <div className="inline-flex items-center gap-1">
              <a
                href={getReceiptPdfUrl(item.orderId)}
                target="_blank"
                rel="noopener noreferrer"
                onClick={(e) => e.stopPropagation()}
                className="font-semibold text-slate-900 hover:text-blue-600 transition-colors"
              >
                {inv || item.orderId}
              </a>
              {inv && <CopyButton value={inv} label="Invoice number" />}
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
                <div className="inline-flex items-center gap-1 max-w-[190px]">
                  <span className="text-xs text-slate-400 truncate">
                    {user.email}
                  </span>
                  <CopyButton value={user.email} label="Email address" />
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
        accessorKey: "createdAt",
        id: "createdAt",
        header: "Date & Time",
        cell: ({ row }) => {
          const parts = formatDateParts(row.original.createdAt);
          return (
            <div className="whitespace-nowrap">
              <div className="text-slate-700 font-medium">{parts.date}</div>
              {parts.time && (
                <div className="text-xs text-slate-400">{parts.time}</div>
              )}
            </div>
          );
        },
      },
      {
        id: "actions",
        header: "Action",
        enableSorting: false,
        meta: { align: "right" } satisfies AdminColumnMeta,
        cell: ({ row }) => {
          const item = row.original;
          return (
            <ActionMenu
              ariaLabel={`Actions for refund ${item.order?.invoiceNumber || item.id}`}
              items={[
                {
                  label: "View Details",
                  onClick: () => setSelectedRefund(item),
                  icon: <Eye className="w-3.5 h-3.5 text-slate-500" />,
                },
                {
                  label: "View Receipt",
                  href: getReceiptPdfUrl(item.orderId),
                  newTab: true,
                  icon: <FileText className="w-3.5 h-3.5 text-slate-500" />,
                },
                {
                  label: "Review Appeal",
                  href: "/admin/refunds",
                  icon: <ArrowUpRight className="w-3.5 h-3.5" />,
                  variant: "primary",
                  hidden: !canResolveRefunds,
                },
              ]}
            />
          );
        },
      },
    ],
    [canResolveRefunds]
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
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-[28px] font-bold text-slate-900 tracking-tight">
            Admin Dashboard
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Live overview of your store activity
          </p>
        </div>

        <ExportCsvButton
          onExport={handleExportDashboard}
          disabled={loading}
          label="Export CSV"
          title="Export all dashboard metrics, 7-day activity, and pending refunds"
          onError={(msg) => setExportError(msg)}
        />
      </div>

      {(loadError || exportError) && (
        <FormAlert
          type="error"
          message={(loadError || exportError) as string}
          onDismiss={() => {
            setLoadError(null);
            setExportError(null);
          }}
        />
      )}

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
        {canViewRefunds && (
          <div className="lg:col-span-7 flex flex-col [&>*]:flex-1">
            <AdminDataTable
              data={pendingRefunds}
              columns={refundColumns}
              getRowId={(row) => row.id}
              loading={loading}
              skeletonRows={4}
              skeletonCols={6}
              onRowClick={(row) => setSelectedRefund(row)}
              title="Pending Refund Requests"
              badgeCount={refundsPending}
              subtitle="Customer refund appeals awaiting review or gateway settlement"
              headerRight={
                <DateRangeFilter
                  ariaLabel="Filter pending refunds by date"
                  value={dateRange}
                  onChange={(next) => {
                    setLoading(true);
                    setDateRange(next);
                  }}
                />
              }
              minBodyHeightClass="min-h-[260px]"
              emptyIcon={<Clock className="w-5 h-5" />}
              emptyTitle="No pending refund requests"
              emptyDescription={
                dateRange.preset !== "all"
                  ? "No pending refund requests matched your selected date filter."
                  : "All customer refund appeals have been reviewed and settled."
              }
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
        )}

        <div
          className={`${
            canViewRefunds ? "lg:col-span-5" : "lg:col-span-12"
          } flex flex-col [&>*]:flex-1`}
        >
          <PaymentActivityChart
            data={dailyActivity}
            weeklyVolume={weeklyVolume}
            loading={loading}
          />
        </div>
      </div>

      <RefundDetailDrawer
        refund={selectedRefund}
        onClose={() => setSelectedRefund(null)}
      />
    </div>
  );
}
