"use client";

import React, { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import type { ColumnDef } from "@tanstack/react-table";
import {
  Users,
  UserCheck,
  UserPlus,
  ShoppingBag,
  UserX,
  Eye,
  Loader2,
  User,
} from "lucide-react";
import { StatCardsSkeleton } from "@/components/Skeletons";
import AdminStatCard from "@/components/ui/AdminStatCard";
import AdminDataTable, {
  type AdminColumnMeta,
} from "@/components/ui/AdminDataTable";
import ActionMenu from "@/components/ui/ActionMenu";
import CopyButton from "@/components/ui/CopyButton";
import DateRangeFilter from "@/components/ui/DateRangeFilter";
import RefreshButton from "@/components/ui/RefreshButton";
import SearchInput from "@/components/ui/SearchInput";
import FilterSelect from "@/components/ui/FilterSelect";
import SlideOverDrawer from "@/components/ui/SlideOverDrawer";
import { FormAlert } from "@/components/ui/FormField";
import { BooleanStatusBadge } from "@/components/ui/StatusBadge";
import ExportCsvButton from "@/components/ui/ExportCsvButton";
import {
  appendDateRangeParams,
  useAdminTableState,
} from "@/hooks/useAdminTableState";
import { useNotificationDeepLink } from "@/hooks/useNotificationDeepLink";
import { useAuth } from "@/context/AuthContext";
import { useToast } from "@/context/ToastContext";
import { useAdminNotifications } from "@/context/AdminNotificationContext";
import { downloadCsvFile } from "@/lib/csv";
import { fetchJsonWithTimeout, isAbortError } from "@/lib/fetch-utils";
import { hasPermission, PERMISSIONS } from "@/lib/permissions";
import {
  formatDate,
  formatDateParts,
  formatINR,
  getErrorMessage,
} from "@/lib/utils";

export const dynamic = "force-dynamic";

interface AdminCustomerRow {
  id: string;
  name: string;
  email: string;
  isActive: boolean;
  createdAt: string;
  orderCount?: number;
}

interface CustomerRecentOrder {
  id: string;
  invoiceNumber: string;
  amount: number;
  refundedAmount: number;
  status: string;
  productTitle: string;
  createdAt: string;
}

interface CustomerDetail extends AdminCustomerRow {
  totalOrders: number;
  paidOrders: number;
  totalSpent: number;
  totalRefunded: number;
}

const ORDER_STATUS_STYLES: Record<string, string> = {
  paid: "bg-emerald-50 text-emerald-700 border-emerald-200",
  refunded: "bg-slate-100 text-slate-700 border-slate-200",
  partially_refunded: "bg-amber-50 text-amber-700 border-amber-200",
  pending: "bg-amber-50 text-amber-700 border-amber-200",
  failed: "bg-rose-50 text-rose-700 border-rose-200",
};

const VALID_SORT_FIELDS = new Set([
  "name",
  "email",
  "orderCount",
  "isActive",
  "createdAt",
]);

const STATUS_FILTER_OPTIONS = [
  { value: "all", label: "All Statuses" },
  { value: "active", label: "Active" },
  { value: "inactive", label: "Inactive" },
];

function AdminCustomersContent() {
  const searchParams = useSearchParams();
  const rawStatus = (searchParams.get("status") || "all").toLowerCase();
  const initialStatus =
    rawStatus === "active" || rawStatus === "inactive" ? rawStatus : "all";

  const [statusFilter, setStatusFilter] = useState(initialStatus);

  const extraParams = useMemo(
    () => (statusFilter !== "all" ? { status: statusFilter } : undefined),
    [statusFilter]
  );

  const {
    page,
    setPage,
    limit,
    search,
    setSearch,
    debouncedSearch,
    dateRange,
    onDateRangeChange,
    sorting,
    sortBy,
    sortOrder,
    pagination,
    applyPagination,
    loading,
    setLoading,
    refreshing,
    setRefreshing,
    refreshKey,
    triggerRefresh,
    onSortingChange,
    onPageChange,
    onLimitChange,
  } = useAdminTableState({
    validSortKeys: VALID_SORT_FIELDS,
    extraParams,
  });

  const [customers, setCustomers] = useState<AdminCustomerRow[]>([]);
  const [stats, setStats] = useState({
    totalCustomers: 0,
    newThisMonth: 0,
    activeBuyers: 0,
    repeatBuyers: 0,
  });
  const [statsLoaded, setStatsLoaded] = useState(false);
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [pageError, setPageError] = useState<string | null>(null);
  const { user } = useAuth();
  const canManageUsers = hasPermission(user?.permissions, PERMISSIONS.USERS_WRITE);
  const appToast = useToast();
  const { refreshNotifications } = useAdminNotifications();

  // Customer details drawer state
  const [selectedCustomer, setSelectedCustomer] =
    useState<AdminCustomerRow | null>(null);
  const [detailData, setDetailData] = useState<CustomerDetail | null>(null);
  const [recentOrders, setRecentOrders] = useState<CustomerRecentOrder[]>([]);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    const params = new URLSearchParams({
      page: String(page),
      limit: String(limit),
      sortBy,
      sortOrder,
    });
    if (debouncedSearch) {
      params.set("search", debouncedSearch);
    }
    if (statusFilter !== "all") {
      params.set("status", statusFilter);
    }
    appendDateRangeParams(params, dateRange);

    fetchJsonWithTimeout<{
      users?: AdminCustomerRow[];
      pagination?: {
        page: number;
        limit: number;
        totalCount: number;
        totalPages: number;
      };
      stats?: typeof stats;
      error?: string;
    }>(`/api/admin/users?${params.toString()}`, { signal: controller.signal })
      .then(({ ok, data }) => {
        if (!ok) {
          throw new Error(data.error || "Failed to load customers.");
        }
        if (controller.signal.aborted) return;
        setPageError(null);
        if (Array.isArray(data.users)) setCustomers(data.users);
        if (data.pagination) applyPagination(data.pagination);
        if (data.stats) {
          setStats(data.stats);
          setStatsLoaded(true);
        }
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted || isAbortError(err)) return;
        setPageError(getErrorMessage(err, "Failed to load customers."));
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false);
          setRefreshing(false);
        }
      });

    return () => {
      controller.abort();
    };
  }, [
    page,
    limit,
    debouncedSearch,
    dateRange,
    statusFilter,
    sortBy,
    sortOrder,
    refreshKey,
    applyPagination,
    setLoading,
    setRefreshing,
  ]);

  const detailAbortRef = React.useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      detailAbortRef.current?.abort();
    };
  }, []);

  const openUserId = (searchParams.get("open") || "").trim();
  useNotificationDeepLink(openUserId ? `user:${openUserId}` : "", async (isCurrent) => {
    try {
      const { ok, data } = await fetchJsonWithTimeout<{
        success?: boolean;
        error?: string;
        customer?: CustomerDetail;
        recentOrders?: CustomerRecentOrder[];
      }>(`/api/admin/users/${encodeURIComponent(openUserId)}`);
      if (!isCurrent()) return;
      if (ok && data.success && data.customer) {
        setSelectedCustomer(data.customer);
        setDetailData(data.customer);
        setRecentOrders(Array.isArray(data.recentOrders) ? data.recentOrders : []);
        setDetailError(null);
        setDetailLoading(false);
      } else {
        appToast.warning(
          "Customer unavailable",
          data.error || "This customer account was not found."
        );
      }
    } catch (err: unknown) {
      if (!isCurrent()) return;
      appToast.error(
        "Failed to open customer",
        getErrorMessage(err, "Failed to load customer details.")
      );
    }
  });

  const openDetailsDrawer = useCallback(async (customer: AdminCustomerRow) => {
    detailAbortRef.current?.abort();
    const controller = new AbortController();
    detailAbortRef.current = controller;

    setSelectedCustomer(customer);
    setDetailData(null);
    setRecentOrders([]);
    setDetailError(null);
    setDetailLoading(true);

    try {
      const { ok, data } = await fetchJsonWithTimeout<{
        success?: boolean;
        error?: string;
        customer?: CustomerDetail;
        recentOrders?: CustomerRecentOrder[];
      }>(`/api/admin/users/${customer.id}`, { signal: controller.signal });
      if (controller.signal.aborted) return;
      if (!ok || !data.success || !data.customer) {
        throw new Error(data.error || "Failed to load customer details.");
      }
      setDetailData(data.customer);
      setRecentOrders(
        Array.isArray(data.recentOrders) ? data.recentOrders : []
      );
    } catch (err: unknown) {
      if (controller.signal.aborted || isAbortError(err)) return;
      setDetailError(
        getErrorMessage(err, "Failed to load customer account details.")
      );
    } finally {
      if (!controller.signal.aborted) {
        setDetailLoading(false);
      }
    }
  }, []);

  const handleToggleStatus = useCallback(
    async (customer: AdminCustomerRow) => {
      setTogglingId(customer.id);
      setPageError(null);
      const nextIsActive = !customer.isActive;

      try {
        const { ok, data } = await fetchJsonWithTimeout<{
          success?: boolean;
          error?: string;
          message?: string;
          user?: { isActive?: boolean };
        }>(`/api/admin/users/${customer.id}/status`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ isActive: nextIsActive }),
        });
        if (!ok || !data.success) {
          throw new Error(data.error || "Failed to update customer status.");
        }

        const updatedActive = Boolean(data.user?.isActive);
        setCustomers((prev) =>
          prev
            .map((item) =>
              item.id === customer.id
                ? { ...item, isActive: updatedActive }
                : item
            )
            .filter((item) => {
              if (statusFilter === "active") return item.isActive;
              if (statusFilter === "inactive") return !item.isActive;
              return true;
            })
        );
        setSelectedCustomer((prev) =>
          prev && prev.id === customer.id
            ? { ...prev, isActive: updatedActive }
            : prev
        );
        setDetailData((prev) =>
          prev && prev.id === customer.id
            ? { ...prev, isActive: updatedActive }
            : prev
        );
        appToast.success(
          updatedActive ? "Customer activated" : "Customer deactivated",
          data.message ||
            `${customer.name} is now ${updatedActive ? "active" : "inactive"}.`
        );
        void refreshNotifications({ silentToast: true });
      } catch (err: unknown) {
        const msg = getErrorMessage(
          err,
          "Failed to update customer account status."
        );
        setPageError(msg);
        appToast.error("Status update failed", msg);
      } finally {
        setTogglingId(null);
      }
    },
    [statusFilter, appToast, refreshNotifications]
  );

  const columns = useMemo<ColumnDef<AdminCustomerRow, unknown>[]>(
    () => [
      {
        accessorKey: "name",
        id: "name",
        header: "Name",
        cell: ({ row }) => (
          <span className="font-semibold text-slate-900">
            {row.original.name}
          </span>
        ),
      },
      {
        accessorKey: "email",
        id: "email",
        header: "Email",
        cell: ({ row }) => (
          <div className="inline-flex items-center gap-1 max-w-full">
            <span className="text-slate-600 truncate">{row.original.email}</span>
            <CopyButton value={row.original.email} label="Email address" />
          </div>
        ),
      },
      {
        accessorFn: (row) => row.orderCount ?? 0,
        id: "orderCount",
        header: "Orders",
        cell: ({ row }) => (
          <span className="font-semibold text-slate-700 tabular-nums">
            {row.original.orderCount ?? 0}
          </span>
        ),
      },
      {
        accessorKey: "isActive",
        id: "isActive",
        header: "Status",
        cell: ({ row }) => (
          <BooleanStatusBadge active={row.original.isActive} />
        ),
      },
      {
        accessorKey: "createdAt",
        id: "createdAt",
        header: "Joined",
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
        header: "Actions",
        enableSorting: false,
        meta: { align: "right" } satisfies AdminColumnMeta,
        cell: ({ row }) => {
          const customer = row.original;
          const isUpdating = togglingId === customer.id;
          return (
            <ActionMenu
              ariaLabel={`Actions for ${customer.name}`}
              items={[
                {
                  label: "View Details",
                  onClick: () => void openDetailsDrawer(customer),
                  icon: <Eye className="w-3.5 h-3.5 text-slate-500" />,
                },
                {
                  label: isUpdating
                    ? "Updating..."
                    : customer.isActive
                    ? "Deactivate Customer"
                    : "Activate Customer",
                  onClick: () => {
                    if (!isUpdating) {
                      void handleToggleStatus(customer);
                    }
                  },
                  icon: customer.isActive ? (
                    <UserX className="w-3.5 h-3.5" />
                  ) : (
                    <UserCheck className="w-3.5 h-3.5" />
                  ),
                  variant: customer.isActive ? "danger" : "primary",
                  hidden: !canManageUsers,
                },
              ]}
            />
          );
        },
      },
    ],
    [canManageUsers, handleToggleStatus, openDetailsDrawer, togglingId]
  );

  const handleExportCsv = useCallback(async () => {
    const params = new URLSearchParams({
      all: "true",
      sortBy,
      sortOrder,
    });
    if (debouncedSearch) params.set("search", debouncedSearch);
    if (statusFilter !== "all") params.set("status", statusFilter);
    appendDateRangeParams(params, dateRange);

    const { ok, data } = await fetchJsonWithTimeout<{
      users?: AdminCustomerRow[];
      error?: string;
    }>(`/api/admin/users?${params.toString()}`);
    if (!ok) {
      throw new Error(data.error || "Failed to export customers.");
    }

    const rows: AdminCustomerRow[] = Array.isArray(data.users) ? data.users : [];
    downloadCsvFile("customers", rows, [
      { header: "Name", accessor: (row) => row.name },
      { header: "Email", accessor: (row) => row.email },
      { header: "Orders", accessor: (row) => row.orderCount ?? 0 },
      {
        header: "Status",
        accessor: (row) => (row.isActive ? "Active" : "Inactive"),
      },
      {
        header: "Joined Date & Time",
        accessor: (row) => formatDate(row.createdAt),
      },
    ]);
  }, [debouncedSearch, dateRange, sortBy, sortOrder, statusFilter]);

  return (
    <div className="space-y-6 w-full">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-[28px] font-bold text-slate-900 tracking-tight">
            Customers
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            View and search registered customer accounts
          </p>
        </div>

        <ExportCsvButton
          onExport={handleExportCsv}
          disabled={loading || pagination.totalCount === 0}
          onError={(msg) => setPageError(msg)}
        />
      </div>

      {/* 4 Live Customer Stat Cards */}
      {!statsLoaded && loading ? (
        <StatCardsSkeleton count={4} />
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <AdminStatCard
            label="Total Customers"
            value={stats.totalCustomers}
            tone="blue"
            icon={<Users className="w-4 h-4" />}
            hint={<span>Registered buyer accounts</span>}
          />

          <AdminStatCard
            label="New This Month"
            value={stats.newThisMonth}
            tone="blue"
            icon={<UserPlus className="w-4 h-4" />}
            hint={<span>Joined this calendar month</span>}
          />

          <AdminStatCard
            label="Active Buyers"
            value={stats.activeBuyers}
            tone="blue"
            icon={<ShoppingBag className="w-4 h-4" />}
            hint={<span>Completed 1+ purchases</span>}
          />

          <AdminStatCard
            label="Repeat Customers"
            value={stats.repeatBuyers}
            tone="blue"
            icon={<UserCheck className="w-4 h-4" />}
            hint={<span>Completed 2+ orders</span>}
          />
        </div>
      )}

      {pageError && (
        <FormAlert
          type="error"
          message={pageError}
          onDismiss={() => setPageError(null)}
        />
      )}

      {/* Customers Table */}
      <AdminDataTable
        data={customers}
        columns={columns}
        getRowId={(row) => row.id}
        loading={loading}
        skeletonRows={6}
        skeletonCols={6}
        manualSorting
        sorting={sorting}
        onSortingChange={onSortingChange}
        onRowClick={(row) => void openDetailsDrawer(row)}
        toolbar={
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-2.5">
              <SearchInput
                value={search}
                onChange={setSearch}
                placeholder="Search customers by name or email..."
                className="w-full sm:w-80"
              />
              <FilterSelect
                ariaLabel="Filter by customer status"
                value={statusFilter}
                onChange={(next) => {
                  if (next !== statusFilter) {
                    setLoading(true);
                    setPage(1);
                    setStatusFilter(next);
                  }
                }}
                options={STATUS_FILTER_OPTIONS}
              />
              <DateRangeFilter
                ariaLabel="Filter customers by join date"
                value={dateRange}
                onChange={onDateRangeChange}
              />
            </div>

            <RefreshButton
              refreshing={refreshing}
              disabled={loading}
              ariaLabel="Refresh customers"
              title="Refresh customers"
              onClick={() => triggerRefresh(() => setCustomers([]))}
            />
          </div>
        }
        pagination={{
          page: pagination.page,
          limit: pagination.limit,
          totalCount: pagination.totalCount,
          totalPages: pagination.totalPages,
          itemLabel: "customers",
          onPageChange,
          onLimitChange,
        }}
        emptyIcon={<Users className="w-5 h-5" />}
        emptyTitle="No customers found"
        emptyDescription="No registered customer accounts match your current search."
      />

      {/* Customer Details Drawer */}
      <SlideOverDrawer
        isOpen={Boolean(selectedCustomer)}
        onClose={() => setSelectedCustomer(null)}
        title="Customer Details"
        subtitle={selectedCustomer?.email}
        icon={<User className="w-4 h-4" />}
        maxWidth="md"
        footer={
          selectedCustomer ? (
            <div className="flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setSelectedCustomer(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-sm font-semibold text-slate-700 cursor-pointer transition-colors"
              >
                Close
              </button>
              {canManageUsers && (
                <button
                  type="button"
                  disabled={togglingId === selectedCustomer.id}
                  onClick={() => void handleToggleStatus(selectedCustomer)}
                  className={`px-4 py-2 rounded-xl text-sm font-semibold text-white flex items-center gap-1.5 cursor-pointer disabled:opacity-60 transition-colors ${
                    selectedCustomer.isActive
                      ? "bg-rose-600 hover:bg-rose-700"
                      : "bg-blue-600 hover:bg-blue-700"
                  }`}
                >
                  {togglingId === selectedCustomer.id ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : selectedCustomer.isActive ? (
                    <UserX className="w-4 h-4" />
                  ) : (
                    <UserCheck className="w-4 h-4" />
                  )}
                  <span>
                    {selectedCustomer.isActive
                      ? "Deactivate Customer"
                      : "Activate Customer"}
                  </span>
                </button>
              )}
            </div>
          ) : undefined
        }
      >
        {selectedCustomer && (
          <div className="p-6 space-y-5 text-sm">
            {detailLoading ? (
              <div className="py-16 flex flex-col items-center justify-center gap-2.5 text-slate-500">
                <Loader2 className="w-5 h-5 animate-spin text-blue-600" />
                <span>Loading customer details...</span>
              </div>
            ) : detailError ? (
              <FormAlert
                type="error"
                message={detailError}
                onDismiss={() => setDetailError(null)}
              />
            ) : (
              detailData && (
                <>
                  {/* Profile Summary */}
                  <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80 space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-base font-bold text-slate-900 truncate">
                          {detailData.name}
                        </p>
                        <div className="inline-flex items-center gap-1 mt-0.5 max-w-full">
                          <p className="text-sm text-slate-500 truncate">
                            {detailData.email}
                          </p>
                          <CopyButton
                            value={detailData.email}
                            label="Email address"
                          />
                        </div>
                      </div>
                      <BooleanStatusBadge active={detailData.isActive} />
                    </div>

                    <div className="pt-2.5 border-t border-slate-200/70 text-xs">
                      <div>
                        <span className="text-slate-400 block">Joined</span>
                        <span className="text-slate-700 font-semibold">
                          {formatDate(detailData.createdAt)}
                        </span>
                      </div>
                    </div>
                  </div>
                  {/* Order Metrics */}
                  <div className="grid grid-cols-2 gap-3">
                    <div className="p-3.5 rounded-xl border border-slate-200/80 bg-white">
                      <span className="text-xs text-slate-400 block">
                        Total Orders
                      </span>
                      <span className="text-lg font-bold text-slate-900 tabular-nums mt-0.5 block">
                        {detailData.totalOrders}
                      </span>
                    </div>
                    <div className="p-3.5 rounded-xl border border-slate-200/80 bg-white">
                      <span className="text-xs text-slate-400 block">
                        Paid Orders
                      </span>
                      <span className="text-lg font-bold text-slate-900 tabular-nums mt-0.5 block">
                        {detailData.paidOrders}
                      </span>
                    </div>
                    <div className="p-3.5 rounded-xl border border-slate-200/80 bg-white">
                      <span className="text-xs text-slate-400 block">
                        Total Spent
                      </span>
                      <span className="text-lg font-bold text-slate-900 tabular-nums mt-0.5 block">
                        {formatINR(detailData.totalSpent)}
                      </span>
                    </div>
                    <div className="p-3.5 rounded-xl border border-slate-200/80 bg-white">
                      <span className="text-xs text-slate-400 block">
                        Total Refunded
                      </span>
                      <span className="text-lg font-bold text-slate-900 tabular-nums mt-0.5 block">
                        {formatINR(detailData.totalRefunded)}
                      </span>
                    </div>
                  </div>

                  {/* Recent Orders */}
                  <div className="space-y-2">
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                      Recent Orders
                    </h3>
                    {recentOrders.length === 0 ? (
                      <div className="p-4 rounded-xl border border-dashed border-slate-200 text-center text-slate-400">
                        No orders placed yet.
                      </div>
                    ) : (
                      <div className="divide-y divide-slate-100 rounded-xl border border-slate-200/80 bg-white overflow-hidden">
                        {recentOrders.map((order) => (
                          <div
                            key={order.id}
                            className="p-3.5 flex items-center justify-between gap-3"
                          >
                            <div className="min-w-0">
                              <div className="inline-flex items-center gap-1 max-w-full">
                                <p className="font-mono font-semibold text-slate-900 truncate">
                                  {order.invoiceNumber}
                                </p>
                                <CopyButton
                                  value={order.invoiceNumber}
                                  label="Invoice number"
                                />
                              </div>
                              <p className="text-xs text-slate-500 truncate mt-0.5">
                                {order.productTitle}
                              </p>
                              <p className="text-[11px] text-slate-400 mt-0.5">
                                {formatDate(order.createdAt)}
                              </p>
                            </div>
                            <div className="text-right shrink-0 space-y-1">
                              <p className="font-bold text-slate-900 tabular-nums">
                                {formatINR(order.amount)}
                              </p>
                              <span
                                className={`px-2 py-0.5 rounded-lg text-xs font-semibold border uppercase inline-block ${
                                  ORDER_STATUS_STYLES[order.status] ||
                                  "bg-slate-50 text-slate-700 border-slate-200"
                                }`}
                              >
                                {order.status.replace("_", " ")}
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </>
              )
            )}
          </div>
        )}
      </SlideOverDrawer>
    </div>
  );
}

export default function AdminUsersPage() {
  return (
    <Suspense
      fallback={
        <div className="space-y-6 w-full">
          <StatCardsSkeleton count={4} />
        </div>
      }
    >
      <AdminCustomersContent />
    </Suspense>
  );
}
