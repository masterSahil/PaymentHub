"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Bell,
  Check,
  CheckCheck,
  CheckCircle2,
  AlertCircle,
  AlertTriangle,
  Info,
  ArrowRight,
  MailOpen,
} from "lucide-react";
import { StatCardsSkeleton } from "@/components/Skeletons";
import AdminStatCard from "@/components/ui/AdminStatCard";
import AdminPagination from "@/components/ui/AdminPagination";
import SearchInput from "@/components/ui/SearchInput";
import FilterSelect from "@/components/ui/FilterSelect";
import RefreshButton from "@/components/ui/RefreshButton";
import { FormAlert } from "@/components/ui/FormField";
import {
  useAdminNotifications,
  type AdminNotificationItem,
} from "@/context/AdminNotificationContext";
import { useAuth } from "@/context/AuthContext";
import { useToast } from "@/context/ToastContext";
import { DEFAULT_ADMIN_PAGE_LIMIT } from "@/lib/constants";
import { fetchJsonWithTimeout, isAbortError } from "@/lib/fetch-utils";
import { resolveAdminNotificationHref } from "@/lib/notification-links";
import { hasPermission, PERMISSIONS } from "@/lib/permissions";
import { formatDate, getErrorMessage } from "@/lib/utils";

export const dynamic = "force-dynamic";

const STATUS_OPTIONS = [
  { value: "all", label: "All Notifications" },
  { value: "unread", label: "Unread Only" },
  { value: "read", label: "Read Only" },
];

const CATEGORY_OPTIONS = [
  { value: "all", label: "All Categories" },
  { value: "auth", label: "Authentication" },
  { value: "user", label: "Users & Profiles" },
  { value: "product", label: "Products" },
  { value: "order", label: "Orders" },
  { value: "refund", label: "Refunds" },
  { value: "reconciliation", label: "Reconciliation" },
  { value: "team", label: "Team & Roles" },
];

function getTypeMeta(type: string) {
  switch (type) {
    case "success":
      return {
        bg: "bg-emerald-50 text-emerald-600 border-emerald-200/80",
        Icon: CheckCircle2,
      };
    case "error":
      return {
        bg: "bg-rose-50 text-rose-600 border-rose-200/80",
        Icon: AlertCircle,
      };
    case "warning":
      return {
        bg: "bg-amber-50 text-amber-600 border-amber-200/80",
        Icon: AlertTriangle,
      };
    default:
      return {
        bg: "bg-blue-50 text-blue-600 border-blue-200/80",
        Icon: Info,
      };
  }
}

export default function AdminNotificationsPage() {
  const router = useRouter();
  const { user } = useAuth();
  const canManageNotifications = hasPermission(
    user?.permissions,
    PERMISSIONS.NOTIFICATIONS_MANAGE
  );
  const { unreadCount, markAsRead, markAllAsRead, refreshNotifications } =
    useAdminNotifications();
  const toast = useToast();

  const [items, setItems] = useState<AdminNotificationItem[]>([]);
  const [totalAllCount, setTotalAllCount] = useState(0);
  const [pagination, setPagination] = useState({
    page: 1,
    limit: DEFAULT_ADMIN_PAGE_LIMIT,
    totalCount: 0,
    totalPages: 1,
  });
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(DEFAULT_ADMIN_PAGE_LIMIT);
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);
  const [loadedOnce, setLoadedOnce] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleRefresh = () => {
    if (refreshing || loading) return;
    setItems([]);
    setRefreshing(true);
    setLoading(true);
    setRefreshKey((prev) => prev + 1);
  };

  useEffect(() => {
    const trimmed = search.trim();
    if (trimmed === debouncedSearch) return;
    const timer = setTimeout(() => {
      setLoading(true);
      setPage(1);
      setDebouncedSearch(trimmed);
    }, 300);
    return () => clearTimeout(timer);
  }, [search, debouncedSearch]);

  useEffect(() => {
    void refreshKey;
    const controller = new AbortController();
    const params = new URLSearchParams({
      page: String(page),
      limit: String(limit),
      status: statusFilter,
      category: categoryFilter,
      ...(debouncedSearch ? { search: debouncedSearch } : {}),
    });

    fetchJsonWithTimeout<{
      success?: boolean;
      error?: string;
      notifications?: AdminNotificationItem[];
      totalAllCount?: number;
      pagination?: typeof pagination;
    }>(`/api/admin/notifications?${params.toString()}`, {
      signal: controller.signal,
    })
      .then(({ ok, data }) => {
        if (!ok || !data.success) {
          throw new Error(data.error || "Failed to load notifications.");
        }
        if (controller.signal.aborted) return;
        setError(null);
        setItems(Array.isArray(data.notifications) ? data.notifications : []);
        setTotalAllCount(Number(data.totalAllCount ?? 0));
        if (data.pagination) setPagination(data.pagination);
        setLoadedOnce(true);
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted && isAbortError(err)) return;
        if (!controller.signal.aborted) {
          setError(getErrorMessage(err, "Failed to load notifications."));
        }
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
  }, [refreshKey, page, limit, statusFilter, categoryFilter, debouncedSearch]);

  const handleMarkOne = async (id: string) => {
    await markAsRead(id);
    setItems((prev) =>
      prev
        .map((n) => (n.id === id ? { ...n, isRead: true } : n))
        .filter((n) => (statusFilter === "unread" ? !n.isRead : true))
    );
  };

  const handleMarkAll = async () => {
    await markAllAsRead();
    await refreshNotifications({ silentToast: true });
    setItems((prev) =>
      statusFilter === "unread"
        ? []
        : prev.map((n) => ({ ...n, isRead: true }))
    );
    toast.success("Notifications cleared", "All notifications marked as read.");
  };

  const readCount = useMemo(
    () => Math.max(0, totalAllCount - unreadCount),
    [totalAllCount, unreadCount]
  );

  return (
    <div className="space-y-6 w-full">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-[28px] font-bold text-slate-900 tracking-tight">
            Notifications
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Real-time operational alerts for creations, updates, deletions, orders, refunds, and user activity
          </p>
        </div>

        {canManageNotifications && (
          <button
            type="button"
            onClick={() => void handleMarkAll()}
            disabled={unreadCount === 0}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:bg-slate-200 disabled:text-slate-400 text-white text-sm font-semibold transition-colors cursor-pointer disabled:cursor-not-allowed shadow-xs"
          >
            <CheckCheck className="w-4 h-4" />
            <span>Mark all as read</span>
          </button>
        )}
      </div>

      {error && <FormAlert message={error} onDismiss={() => setError(null)} />}

      {!loadedOnce ? (
        <StatCardsSkeleton count={3} />
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <AdminStatCard
            label="Total Notifications"
            value={totalAllCount}
            icon={<Bell className="w-4 h-4" />}
            tone="blue"
          />
          <AdminStatCard
            label="Unread Alerts"
            value={unreadCount}
            icon={<AlertTriangle className="w-4 h-4" />}
            tone="blue"
          />
          <AdminStatCard
            label="Read"
            value={readCount}
            icon={<MailOpen className="w-4 h-4" />}
            tone="blue"
          />
        </div>
      )}

      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-slate-100 flex flex-col lg:flex-row lg:items-center gap-3">
          <SearchInput
            value={search}
            onChange={setSearch}
            placeholder="Search notifications by title, message, or actor..."
            className="flex-1 max-w-md"
          />
          <div className="flex flex-wrap items-center gap-2.5">
            <FilterSelect
              value={statusFilter}
              onChange={(val) => {
                setLoading(true);
                setPage(1);
                setStatusFilter(val);
              }}
              options={STATUS_OPTIONS}
              ariaLabel="Filter by read status"
            />
            <FilterSelect
              value={categoryFilter}
              onChange={(val) => {
                setLoading(true);
                setPage(1);
                setCategoryFilter(val);
              }}
              options={CATEGORY_OPTIONS}
              ariaLabel="Filter by category"
            />
          </div>
          <div className="lg:ml-auto flex items-center justify-end">
            <RefreshButton
              refreshing={refreshing}
              disabled={loading}
              onClick={handleRefresh}
              ariaLabel="Refresh notifications"
              title="Refresh notifications"
            />
          </div>
        </div>

        {loading ? (
          <div className="p-6 space-y-3">
            {Array.from({ length: 5 }).map((_, i) => (
              <div
                key={i}
                className="h-16 rounded-xl bg-slate-100 animate-pulse"
              />
            ))}
          </div>
        ) : items.length === 0 ? (
          <div className="py-16 px-4 text-center space-y-2">
            <Bell className="w-10 h-10 text-slate-300 mx-auto" />
            <div className="text-base font-bold text-slate-900">
              No notifications found
            </div>
            <p className="text-sm text-slate-500">
              New alerts will show up here whenever activity occurs in the platform.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {items.map((item) => {
              const { bg, Icon } = getTypeMeta(item.type);
              const targetHref = resolveAdminNotificationHref(item);
              const handleRowOpen = () => {
                if (!targetHref) return;
                if (canManageNotifications && !item.isRead) {
                  void handleMarkOne(item.id);
                }
                router.push(targetHref);
              };
              return (
                <div
                  key={item.id}
                  onClick={targetHref ? handleRowOpen : undefined}
                  className={`p-4 sm:px-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 transition-colors ${
                    targetHref ? "cursor-pointer" : ""
                  } ${
                    item.isRead
                      ? targetHref
                        ? "bg-white hover:bg-slate-50/80"
                        : "bg-white"
                      : targetHref
                      ? "bg-blue-50/30 hover:bg-blue-50/55"
                      : "bg-blue-50/30"
                  }`}
                >
                  <div className="flex items-start gap-3.5 min-w-0">
                    <div
                      className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${bg}`}
                    >
                      <Icon className="w-5 h-5" />
                    </div>
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-bold text-slate-900">
                          {item.title}
                        </span>
                        <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 text-[11px] font-semibold capitalize">
                          {item.category}
                        </span>
                        {!item.isRead && (
                          <span className="px-2 py-0.5 rounded-md bg-blue-100 text-blue-700 text-[11px] font-bold">
                            Unread
                          </span>
                        )}
                      </div>
                      <p className="text-sm text-slate-600 break-words">
                        {item.message}
                      </p>
                      <div className="text-xs text-slate-400">
                        {formatDate(item.createdAt)}
                        {item.actorName ? ` • ${item.actorName}` : ""}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                    {canManageNotifications && !item.isRead && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          void handleMarkOne(item.id);
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer transition-colors"
                      >
                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                        <span>Mark read</span>
                      </button>
                    )}
                    {targetHref && (
                      <Link
                        href={targetHref}
                        onClick={(e) => {
                          e.stopPropagation();
                          if (canManageNotifications && !item.isRead) {
                            void handleMarkOne(item.id);
                          }
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold transition-colors"
                      >
                        <span>Open</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </Link>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        <AdminPagination
          loading={loading}
          pagination={{
            page: pagination.page,
            limit: pagination.limit,
            totalCount: pagination.totalCount,
            totalPages: pagination.totalPages,
            itemLabel: "notifications",
            onPageChange: (nextPage) => {
              setLoading(true);
              setPage(nextPage);
            },
            onLimitChange: (nextLimit) => {
              setLoading(true);
              setPage(1);
              setLimit(nextLimit);
            },
          }}
        />
      </div>
    </div>
  );
}

