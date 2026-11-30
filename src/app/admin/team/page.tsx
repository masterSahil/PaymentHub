"use client";

import React, { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import type { ColumnDef } from "@tanstack/react-table";
import {
  ShieldCheck,
  UserPlus,
  Users,
  UserCheck,
  UserX,
  Plus,
  Edit2,
  Trash2,
  Eye,
  LayoutDashboard,
} from "lucide-react";
import { StatCardsSkeleton } from "@/components/Skeletons";
import AdminStatCard from "@/components/ui/AdminStatCard";
import AdminDataTable, { type AdminColumnMeta } from "@/components/ui/AdminDataTable";
import ActionMenu from "@/components/ui/ActionMenu";
import CopyButton from "@/components/ui/CopyButton";
import DateRangeFilter from "@/components/ui/DateRangeFilter";
import SearchInput from "@/components/ui/SearchInput";
import FilterSelect from "@/components/ui/FilterSelect";
import ConfirmDialog from "@/components/ui/ConfirmDialog";
import ExportCsvButton from "@/components/ui/ExportCsvButton";
import RefreshButton from "@/components/ui/RefreshButton";
import { FormAlert } from "@/components/ui/FormField";
import { BooleanStatusBadge } from "@/components/ui/StatusBadge";
import RoleFormDrawer, {
  type AdminRoleRow,
} from "@/components/admin/RoleFormDrawer";
import RoleDetailDrawer from "@/components/admin/RoleDetailDrawer";
import TeamMemberFormDrawer, {
  type TeamMemberRow,
} from "@/components/admin/TeamMemberFormDrawer";
import TeamMemberDetailDrawer from "@/components/admin/TeamMemberDetailDrawer";
import { useAuth } from "@/context/AuthContext";
import { useToast } from "@/context/ToastContext";
import { useAdminNotifications } from "@/context/AdminNotificationContext";
import {
  appendDateRangeParams,
  parseDateRangeFromParams,
  parsePositiveInt,
  useTableControls,
  type DateRangeValue,
  type TablePaginationState,
} from "@/hooks/useAdminTableState";
import { useNotificationDeepLink } from "@/hooks/useNotificationDeepLink";
import { DEFAULT_ADMIN_PAGE_LIMIT, MAX_ADMIN_PAGE_LIMIT } from "@/lib/constants";
import { downloadCsvFile } from "@/lib/csv";
import { fetchJsonWithTimeout, isAbortError } from "@/lib/fetch-utils";
import {
  hasPermission,
  isSuperAdminUser,
  PERMISSIONS,
} from "@/lib/permissions";
import { formatDate, formatDateParts, getErrorMessage } from "@/lib/utils";

export const dynamic = "force-dynamic";

const VALID_MEMBER_SORTS = new Set(["name", "email", "isActive", "createdAt"]);
const VALID_ROLE_SORTS = new Set(["name", "memberCount", "createdAt"]);

const STATUS_FILTER_OPTIONS = [
  { value: "all", label: "All Statuses" },
  { value: "active", label: "Active" },
  { value: "inactive", label: "Inactive" },
];

interface MembersApiResponse {
  error?: string;
  members?: TeamMemberRow[];
  pagination?: TablePaginationState;
  stats?: {
    totalAdmins: number;
    activeAdmins: number;
    customRolesCount: number;
    dashboardOnlyCount: number;
  };
}

interface RolesApiResponse {
  error?: string;
  roles?: AdminRoleRow[];
  pagination?: TablePaginationState;
}

async function fetchMembersData(
  page: number,
  limit: number,
  search: string,
  statusFilter: string,
  roleFilter: string,
  sortBy: string,
  sortOrder: "asc" | "desc",
  dateRange: DateRangeValue,
  signal?: AbortSignal
) {
  const params = new URLSearchParams({
    page: String(page),
    limit: String(limit),
    sortBy,
    sortOrder,
  });
  if (search) params.set("search", search);
  if (statusFilter !== "all") params.set("status", statusFilter);
  if (roleFilter !== "all") params.set("roleFilter", roleFilter);
  appendDateRangeParams(params, dateRange);

  const { ok, data } = await fetchJsonWithTimeout<MembersApiResponse>(
    `/api/admin/team?${params.toString()}`,
    { signal }
  );
  if (!ok) {
    throw new Error(data.error || "Failed to load team members.");
  }
  return data;
}

async function fetchRolesData(
  page: number,
  limit: number,
  search: string,
  sortBy: string,
  sortOrder: "asc" | "desc",
  dateRange: DateRangeValue,
  signal?: AbortSignal
) {
  const params = new URLSearchParams({
    page: String(page),
    limit: String(limit),
    sortBy,
    sortOrder,
  });
  if (search) params.set("search", search);
  appendDateRangeParams(params, dateRange);

  const [pagedRes, allRes] = await Promise.all([
    fetchJsonWithTimeout<RolesApiResponse>(
      `/api/admin/roles?${params.toString()}`,
      { signal }
    ),
    fetchJsonWithTimeout<RolesApiResponse>("/api/admin/roles?all=true", {
      signal,
    }),
  ]);

  if (!pagedRes.ok) {
    throw new Error(pagedRes.data.error || "Failed to load roles.");
  }
  return {
    pagedData: pagedRes.data,
    allData: allRes.data,
    allOk: allRes.ok,
  };
}

function AdminTeamContent() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { user, refreshAuth } = useAuth();
  const appToast = useToast();
  const { refreshNotifications } = useAdminNotifications();

  const canManage = hasPermission(user?.permissions, PERMISSIONS.TEAM_MANAGE);
  const actorIsSuperAdmin = Boolean(user && isSuperAdminUser(user));
  const allowedPermissions = actorIsSuperAdmin
    ? undefined
    : user?.permissions;

  const initialTab =
    searchParams.get("tab") === "roles" ? "roles" : "members";
  const [activeTab, setActiveTab] = useState<"members" | "roles">(initialTab);
  const [statusFilter, setStatusFilter] = useState(
    (searchParams.get("status") || "all").toLowerCase()
  );
  const [roleFilter, setRoleFilter] = useState(
    searchParams.get("roleFilter") || "all"
  );

  const membersTable = useTableControls({
    initialPage: parsePositiveInt(searchParams.get("page"), 1),
    initialLimit: Math.min(
      MAX_ADMIN_PAGE_LIMIT,
      parsePositiveInt(searchParams.get("limit"), DEFAULT_ADMIN_PAGE_LIMIT)
    ),
    initialSearch: (searchParams.get("search") || "").trim(),
    initialSortBy: VALID_MEMBER_SORTS.has(searchParams.get("sortBy") || "")
      ? (searchParams.get("sortBy") as string)
      : "createdAt",
    initialSortDesc: searchParams.get("sortOrder") !== "asc",
    initialDateRange: parseDateRangeFromParams(searchParams),
  });

  const rolesTable = useTableControls({
    initialPage: parsePositiveInt(searchParams.get("rolesPage"), 1),
    initialLimit: Math.min(
      MAX_ADMIN_PAGE_LIMIT,
      parsePositiveInt(searchParams.get("rolesLimit"), DEFAULT_ADMIN_PAGE_LIMIT)
    ),
    initialSearch: (searchParams.get("rolesSearch") || "").trim(),
    initialSortBy: VALID_ROLE_SORTS.has(searchParams.get("rolesSortBy") || "")
      ? (searchParams.get("rolesSortBy") as string)
      : "createdAt",
    initialSortDesc: searchParams.get("rolesSortOrder") !== "asc",
    initialDateRange: parseDateRangeFromParams(searchParams, "roles"),
  });

  const [members, setMembers] = useState<TeamMemberRow[]>([]);
  const [roles, setRoles] = useState<AdminRoleRow[]>([]);
  const [allRolesForDropdown, setAllRolesForDropdown] = useState<AdminRoleRow[]>([]);
  const [stats, setStats] = useState({
    totalAdmins: 0,
    activeAdmins: 0,
    customRolesCount: 0,
    dashboardOnlyCount: 0,
  });
  const [statsLoaded, setStatsLoaded] = useState(false);
  const [banner, setBanner] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  // Drawers & confirmation dialogs
  const [memberDrawerOpen, setMemberDrawerOpen] = useState(false);
  const [memberSessionKey, setMemberSessionKey] = useState(0);
  const [editingMember, setEditingMember] = useState<TeamMemberRow | null>(null);
  const [detailMember, setDetailMember] = useState<TeamMemberRow | null>(null);

  const [roleDrawerOpen, setRoleDrawerOpen] = useState(false);
  const [roleSessionKey, setRoleSessionKey] = useState(0);
  const [editingRole, setEditingRole] = useState<AdminRoleRow | null>(null);
  const [detailRole, setDetailRole] = useState<AdminRoleRow | null>(null);

  const [deleteTarget, setDeleteTarget] = useState<{
    kind: "member" | "role";
    id: string;
    name: string;
  } | null>(null);
  const [deleting, setDeleting] = useState(false);

  const openMemberId = (searchParams.get("openMember") || "").trim();
  const openRoleId = (searchParams.get("openRole") || "").trim();
  const teamDeepLinkKey = openMemberId
    ? `member:${openMemberId}`
    : openRoleId
    ? `role:${openRoleId}`
    : "";

  useNotificationDeepLink(teamDeepLinkKey, async (isCurrent) => {
    try {
      if (openMemberId) {
        setActiveTab("members");
        const { ok, data } = await fetchJsonWithTimeout<{
          success?: boolean;
          member?: TeamMemberRow;
          error?: string;
        }>(`/api/admin/team/${encodeURIComponent(openMemberId)}`);
        if (!isCurrent()) return;
        if (ok && data.success && data.member) {
          setDetailMember(data.member);
        } else {
          appToast.warning(
            "Team member unavailable",
            data.error || "This team member may have been removed."
          );
        }
      } else if (openRoleId) {
        setActiveTab("roles");
        const { ok, data } = await fetchJsonWithTimeout<{
          success?: boolean;
          role?: AdminRoleRow;
          error?: string;
        }>(`/api/admin/roles/${encodeURIComponent(openRoleId)}`);
        if (!isCurrent()) return;
        if (ok && data.success && data.role) {
          setDetailRole(data.role);
        } else {
          appToast.warning(
            "Role unavailable",
            data.error || "This role may have been deleted."
          );
        }
      }
    } catch (err: unknown) {
      if (!isCurrent()) return;
      appToast.error(
        "Failed to open details",
        getErrorMessage(err, "Could not load requested item.")
      );
    }
  });

  // Sync URL query params
  useEffect(() => {
    const next = new URLSearchParams();
    if (activeTab !== "members") next.set("tab", activeTab);
    if (membersTable.page > 1) next.set("page", String(membersTable.page));
    if (membersTable.limit !== DEFAULT_ADMIN_PAGE_LIMIT) {
      next.set("limit", String(membersTable.limit));
    }
    if (membersTable.debouncedSearch) {
      next.set("search", membersTable.debouncedSearch);
    }
    if (statusFilter !== "all") next.set("status", statusFilter);
    if (roleFilter !== "all") next.set("roleFilter", roleFilter);
    appendDateRangeParams(next, membersTable.dateRange, "", false);
    if (membersTable.sortBy !== "createdAt" || membersTable.sortOrder !== "desc") {
      next.set("sortBy", membersTable.sortBy);
      next.set("sortOrder", membersTable.sortOrder);
    }

    if (rolesTable.page > 1) next.set("rolesPage", String(rolesTable.page));
    if (rolesTable.limit !== DEFAULT_ADMIN_PAGE_LIMIT) {
      next.set("rolesLimit", String(rolesTable.limit));
    }
    if (rolesTable.debouncedSearch) {
      next.set("rolesSearch", rolesTable.debouncedSearch);
    }
    appendDateRangeParams(next, rolesTable.dateRange, "roles", false);
    if (rolesTable.sortBy !== "createdAt" || rolesTable.sortOrder !== "desc") {
      next.set("rolesSortBy", rolesTable.sortBy);
      next.set("rolesSortOrder", rolesTable.sortOrder);
    }

    const nextStr = next.toString();
    const currStr = searchParams.toString();
    if (nextStr !== currStr) {
      router.replace(nextStr ? `${pathname}?${nextStr}` : pathname, {
        scroll: false,
      });
    }
  }, [
    activeTab,
    statusFilter,
    roleFilter,
    membersTable.page,
    membersTable.limit,
    membersTable.debouncedSearch,
    membersTable.dateRange,
    membersTable.sortBy,
    membersTable.sortOrder,
    rolesTable.page,
    rolesTable.limit,
    rolesTable.debouncedSearch,
    rolesTable.dateRange,
    rolesTable.sortBy,
    rolesTable.sortOrder,
    pathname,
    router,
    searchParams,
  ]);

  const {
    page: mPage,
    limit: mLimit,
    debouncedSearch: mSearch,
    dateRange: mDateRange,
    sortBy: mSortBy,
    sortOrder: mSortOrder,
    applyPagination: applyMembersPagination,
    setLoading: setMembersLoading,
    setRefreshing: setMembersRefreshing,
    refreshKey: membersRefreshKey,
  } = membersTable;

  const {
    page: rPage,
    limit: rLimit,
    debouncedSearch: rSearch,
    dateRange: rDateRange,
    sortBy: rSortBy,
    sortOrder: rSortOrder,
    applyPagination: applyRolesPagination,
    setLoading: setRolesLoading,
    setRefreshing: setRolesRefreshing,
    refreshKey: rolesRefreshKey,
  } = rolesTable;

  const applyMembersPayload = useCallback(
    (data: MembersApiResponse) => {
      if (Array.isArray(data.members)) setMembers(data.members);
      if (data.pagination) applyMembersPagination(data.pagination);
      if (data.stats) {
        setStats(data.stats);
        setStatsLoaded(true);
      }
    },
    [applyMembersPagination]
  );

  const applyRolesPayload = useCallback(
    (payload: {
      pagedData: RolesApiResponse;
      allData: RolesApiResponse;
      allOk: boolean;
    }) => {
      if (Array.isArray(payload.pagedData.roles)) {
        setRoles(payload.pagedData.roles);
      }
      if (payload.pagedData.pagination) {
        applyRolesPagination(payload.pagedData.pagination);
      }
      if (payload.allOk && Array.isArray(payload.allData.roles)) {
        setAllRolesForDropdown(payload.allData.roles);
      }
    },
    [applyRolesPagination]
  );

  const loadMembers = useCallback(async () => {
    const data = await fetchMembersData(
      mPage,
      mLimit,
      mSearch,
      statusFilter,
      roleFilter,
      mSortBy,
      mSortOrder,
      mDateRange
    );
    applyMembersPayload(data);
  }, [
    mPage,
    mLimit,
    mSearch,
    mDateRange,
    mSortBy,
    mSortOrder,
    statusFilter,
    roleFilter,
    applyMembersPayload,
  ]);

  const loadRoles = useCallback(async () => {
    const payload = await fetchRolesData(
      rPage,
      rLimit,
      rSearch,
      rSortBy,
      rSortOrder,
      rDateRange
    );
    applyRolesPayload(payload);
  }, [
    rPage,
    rLimit,
    rSearch,
    rDateRange,
    rSortBy,
    rSortOrder,
    applyRolesPayload,
  ]);

  const refreshAll = useCallback(async () => {
    await Promise.all([loadMembers(), loadRoles()]);
  }, [loadMembers, loadRoles]);

  useEffect(() => {
    void membersRefreshKey;
    const controller = new AbortController();
    fetchMembersData(
      mPage,
      mLimit,
      mSearch,
      statusFilter,
      roleFilter,
      mSortBy,
      mSortOrder,
      mDateRange,
      controller.signal
    )
      .then((data) => {
        if (controller.signal.aborted) return;
        applyMembersPayload(data);
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted || isAbortError(err)) return;
        setBanner({
          type: "error",
          message: getErrorMessage(err, "Failed to load team members."),
        });
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setMembersLoading(false);
          setMembersRefreshing(false);
        }
      });
    return () => {
      controller.abort();
    };
  }, [
    membersRefreshKey,
    mPage,
    mLimit,
    mSearch,
    mDateRange,
    mSortBy,
    mSortOrder,
    statusFilter,
    roleFilter,
    applyMembersPayload,
    setMembersLoading,
    setMembersRefreshing,
  ]);

  useEffect(() => {
    void rolesRefreshKey;
    const controller = new AbortController();
    fetchRolesData(
      rPage,
      rLimit,
      rSearch,
      rSortBy,
      rSortOrder,
      rDateRange,
      controller.signal
    )
      .then((payload) => {
        if (controller.signal.aborted) return;
        applyRolesPayload(payload);
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted || isAbortError(err)) return;
        setBanner({
          type: "error",
          message: getErrorMessage(err, "Failed to load roles."),
        });
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setRolesLoading(false);
          setRolesRefreshing(false);
        }
      });
    return () => {
      controller.abort();
    };
  }, [
    rolesRefreshKey,
    rPage,
    rLimit,
    rSearch,
    rDateRange,
    rSortBy,
    rSortOrder,
    applyRolesPayload,
    setRolesLoading,
    setRolesRefreshing,
  ]);

  const openCreateMember = () => {
    setEditingMember(null);
    setMemberSessionKey((k) => k + 1);
    setMemberDrawerOpen(true);
  };

  const openEditMember = useCallback((member: TeamMemberRow) => {
    setEditingMember(member);
    setMemberSessionKey((k) => k + 1);
    setMemberDrawerOpen(true);
  }, []);

  const openCreateRole = () => {
    setEditingRole(null);
    setRoleSessionKey((k) => k + 1);
    setRoleDrawerOpen(true);
  };

  const openEditRole = useCallback((role: AdminRoleRow) => {
    setEditingRole(role);
    setRoleSessionKey((k) => k + 1);
    setRoleDrawerOpen(true);
  }, []);

  const handleToggleMemberStatus = useCallback(
    async (member: TeamMemberRow) => {
      setBanner(null);
      try {
        const { ok, data } = await fetchJsonWithTimeout<{
          success?: boolean;
          error?: string;
          message?: string;
        }>(`/api/admin/team/${member.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ isActive: !member.isActive }),
        });
        if (!ok || !data.success) {
          throw new Error(data.error || "Failed to update team member status.");
        }
        const msg =
          data.message ||
          `${member.name} is now ${!member.isActive ? "active" : "inactive"}.`;
        setBanner({ type: "success", message: msg });
        appToast.success("Status updated", msg);
        void refreshNotifications({ silentToast: true });
        await refreshAll();
      } catch (err: unknown) {
        const msg = getErrorMessage(err, "Failed to update status.");
        setBanner({ type: "error", message: msg });
        appToast.error("Update failed", msg);
      }
    },
    [appToast, refreshAll, refreshNotifications]
  );

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setBanner(null);
    try {
      const url =
        deleteTarget.kind === "member"
          ? `/api/admin/team/${deleteTarget.id}`
          : `/api/admin/roles/${deleteTarget.id}`;
      const { ok, data } = await fetchJsonWithTimeout<{
        success?: boolean;
        error?: string;
        message?: string;
      }>(url, { method: "DELETE" });
      if (!ok || !data.success) {
        throw new Error(data.error || "Delete failed.");
      }

      const msg = data.message || `Removed "${deleteTarget.name}".`;
      setBanner({ type: "success", message: msg });
      appToast.success("Deleted", msg);
      setDeleteTarget(null);
      void refreshNotifications({ silentToast: true });
      await refreshAll();
      await refreshAuth();
    } catch (err: unknown) {
      const msg = getErrorMessage(err, "Failed to delete.");
      setBanner({ type: "error", message: msg });
      appToast.error("Delete failed", msg);
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  };

  const handleExportCsv = useCallback(async () => {
    if (activeTab === "roles") {
      const params = new URLSearchParams({
        all: "true",
        sortBy: rSortBy,
        sortOrder: rSortOrder,
      });
      if (rSearch) {
        params.set("search", rSearch);
      }
      appendDateRangeParams(params, rDateRange);
      const { ok, data } = await fetchJsonWithTimeout<RolesApiResponse>(
        `/api/admin/roles?${params.toString()}`
      );
      if (!ok) throw new Error(data.error || "Failed to export roles.");
      const rows: AdminRoleRow[] = Array.isArray(data.roles) ? data.roles : [];
      downloadCsvFile("admin-roles", rows, [
        { header: "Role Name", accessor: (r) => r.name },
        { header: "Slug", accessor: (r) => r.slug },
        { header: "Description", accessor: (r) => r.description || "" },
        { header: "Assigned Members", accessor: (r) => r.memberCount },
        { header: "Permissions Count", accessor: (r) => r.permissions.length },
        { header: "Permissions", accessor: (r) => r.permissions.join(" | ") },
        { header: "Created At", accessor: (r) => formatDate(r.createdAt) },
      ]);
      return;
    }

    const params = new URLSearchParams({
      all: "true",
      sortBy: mSortBy,
      sortOrder: mSortOrder,
    });
    if (mSearch) {
      params.set("search", mSearch);
    }
    if (statusFilter !== "all") params.set("status", statusFilter);
    if (roleFilter !== "all") params.set("roleFilter", roleFilter);
    appendDateRangeParams(params, mDateRange);

    const { ok, data } = await fetchJsonWithTimeout<MembersApiResponse>(
      `/api/admin/team?${params.toString()}`
    );
    if (!ok) {
      throw new Error(data.error || "Failed to export team members.");
    }
    const rows: TeamMemberRow[] = Array.isArray(data.members)
      ? data.members
      : [];
    downloadCsvFile("admin-team", rows, [
      { header: "Name", accessor: (m) => m.name },
      { header: "Email", accessor: (m) => m.email },
      { header: "Assigned Role", accessor: (m) => m.roleName },
      { header: "Status", accessor: (m) => (m.isActive ? "Active" : "Inactive") },
      {
        header: "Effective Permissions",
        accessor: (m) => m.effectivePermissions.join(" | "),
      },
      { header: "Created At", accessor: (m) => formatDate(m.createdAt) },
    ]);
  }, [
    activeTab,
    mDateRange,
    mSearch,
    mSortBy,
    mSortOrder,
    rDateRange,
    rSearch,
    rSortBy,
    rSortOrder,
    roleFilter,
    statusFilter,
  ]);

  const roleFilterOptions = useMemo(
    () => [
      { value: "all", label: "All Roles" },
      { value: "super_admin", label: "Super Admin" },
      { value: "dashboard_only", label: "Dashboard Only" },
      ...allRolesForDropdown.map((r) => ({ value: r.id, label: r.name })),
    ],
    [allRolesForDropdown]
  );

  const memberColumns = useMemo<ColumnDef<TeamMemberRow, unknown>[]>(
    () => [
      {
        accessorKey: "name",
        id: "name",
        header: "Admin Name",
        cell: ({ row }) => {
          const m = row.original;
          const isMe = m.id === user?.id;
          return (
            <div className="flex items-center gap-2">
              <span className="font-semibold text-slate-900">{m.name}</span>
              {isMe && (
                <span className="px-2 py-0.5 rounded-md bg-blue-50 text-blue-700 border border-blue-200/80 text-[11px] font-bold">
                  You
                </span>
              )}
            </div>
          );
        },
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
        id: "roleName",
        header: "Role",
        enableSorting: false,
        cell: ({ row }) => {
          const m = row.original;
          return (
            <span
              className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg text-xs font-semibold border ${
                m.isSuperAdmin
                  ? "bg-indigo-50 text-indigo-700 border-indigo-200"
                  : m.roleId
                  ? "bg-blue-50 text-blue-700 border-blue-200/80"
                  : "bg-slate-100 text-slate-700 border-slate-200"
              }`}
            >
              <ShieldCheck className="w-3 h-3" />
              <span>{m.roleName}</span>
            </span>
          );
        },
      },
      {
        id: "permissionsCount",
        header: "Access",
        enableSorting: false,
        cell: ({ row }) => (
          <span className="text-xs font-semibold text-slate-600 tabular-nums">
            {row.original.effectivePermissions.length} permissions
          </span>
        ),
      },
      {
        accessorKey: "isActive",
        id: "isActive",
        header: "Status",
        cell: ({ row }) => <BooleanStatusBadge active={row.original.isActive} />,
      },
      {
        accessorKey: "createdAt",
        id: "createdAt",
        header: "Created",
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
          const m = row.original;
          const isMe = m.id === user?.id;
          const canEditThis = canManage && (!m.isSuperAdmin || isMe);
          const canToggleOrRemove = canManage && !m.isSuperAdmin && !isMe;
          return (
            <ActionMenu
              ariaLabel={`Actions for ${m.name}`}
              items={[
                {
                  label: "View Details",
                  onClick: () => setDetailMember(m),
                  icon: <Eye className="w-3.5 h-3.5 text-slate-500" />,
                },
                {
                  label: "Edit Member",
                  onClick: () => openEditMember(m),
                  icon: <Edit2 className="w-3.5 h-3.5 text-slate-500" />,
                  hidden: !canEditThis,
                },
                {
                  label: m.isActive ? "Deactivate" : "Activate",
                  onClick: () => void handleToggleMemberStatus(m),
                  icon: m.isActive ? (
                    <UserX className="w-3.5 h-3.5" />
                  ) : (
                    <UserCheck className="w-3.5 h-3.5" />
                  ),
                  variant: m.isActive ? "danger" : "primary",
                  hidden: !canToggleOrRemove,
                },
                {
                  label: "Remove Member",
                  onClick: () =>
                    setDeleteTarget({ kind: "member", id: m.id, name: m.name }),
                  icon: <Trash2 className="w-3.5 h-3.5" />,
                  variant: "danger",
                  hidden: !canToggleOrRemove,
                },
              ]}
            />
          );
        },
      },
    ],
    [canManage, handleToggleMemberStatus, openEditMember, user?.id]
  );

  const roleColumns = useMemo<ColumnDef<AdminRoleRow, unknown>[]>(
    () => [
      {
        accessorKey: "name",
        id: "name",
        header: "Role Name",
        cell: ({ row }) => {
          const r = row.original;
          return (
            <div className="max-w-md">
              <div className="font-semibold text-slate-900">{r.name}</div>
              {r.description && (
                <p className="text-xs text-slate-400 truncate mt-0.5">
                  {r.description}
                </p>
              )}
            </div>
          );
        },
      },
      {
        accessorKey: "memberCount",
        id: "memberCount",
        header: "Assigned Admins",
        cell: ({ row }) => (
          <span className="font-semibold text-slate-700 tabular-nums">
            {row.original.memberCount}
          </span>
        ),
      },
      {
        id: "permissionsCount",
        header: "Permissions",
        enableSorting: false,
        cell: ({ row }) => (
          <span className="px-2.5 py-0.5 rounded-lg bg-blue-50 text-blue-700 border border-blue-200/80 text-xs font-semibold tabular-nums">
            {row.original.permissions.length} permissions
          </span>
        ),
      },
      {
        accessorKey: "createdAt",
        id: "createdAt",
        header: "Created",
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
          const r = row.original;
          return (
            <ActionMenu
              ariaLabel={`Actions for role ${r.name}`}
              items={[
                {
                  label: "View Details",
                  onClick: () => setDetailRole(r),
                  icon: <Eye className="w-3.5 h-3.5 text-slate-500" />,
                },
                {
                  label: "Edit Role",
                  onClick: () => openEditRole(r),
                  icon: <Edit2 className="w-3.5 h-3.5 text-slate-500" />,
                  hidden: !canManage || r.isSystem,
                },
                {
                  label: "Delete Role",
                  onClick: () =>
                    setDeleteTarget({ kind: "role", id: r.id, name: r.name }),
                  icon: <Trash2 className="w-3.5 h-3.5" />,
                  variant: "danger",
                  hidden: !canManage || r.isSystem,
                },
              ]}
            />
          );
        },
      },
    ],
    [canManage, openEditRole]
  );

  return (
    <div className="space-y-6 w-full">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-[28px] font-bold text-slate-900 tracking-tight">
            Team &amp; Roles
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Create admin team members, configure custom RBAC roles, and enforce module permissions
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 self-start sm:self-auto">
          {canManage && (
            <>
              <button
                type="button"
                onClick={openCreateRole}
                className="px-4 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-sm font-semibold inline-flex items-center gap-1.5 shadow-2xs transition-colors cursor-pointer"
              >
                <Plus className="w-4 h-4 text-blue-600" />
                <span>Create Role</span>
              </button>

              <button
                type="button"
                onClick={openCreateMember}
                className="px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold inline-flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer"
              >
                <UserPlus className="w-4 h-4" />
                <span>Create Admin User</span>
              </button>
            </>
          )}

          <ExportCsvButton
            onExport={handleExportCsv}
            disabled={
              activeTab === "members"
                ? membersTable.loading || membersTable.pagination.totalCount === 0
                : rolesTable.loading || rolesTable.pagination.totalCount === 0
            }
            onError={(msg) => setBanner({ type: "error", message: msg })}
          />
        </div>
      </div>

      {/* Stat Cards */}
      {!statsLoaded && membersTable.loading ? (
        <StatCardsSkeleton count={4} />
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <AdminStatCard
            label="Total Admin Team"
            value={stats.totalAdmins}
            tone="blue"
            icon={<Users className="w-4 h-4" />}
            hint={<span>Super admins &amp; team members</span>}
          />
          <AdminStatCard
            label="Active Admins"
            value={stats.activeAdmins}
            tone="blue"
            icon={<UserCheck className="w-4 h-4" />}
            hint={<span>Currently permitted to sign in</span>}
          />
          <AdminStatCard
            label="Custom Roles"
            value={stats.customRolesCount}
            tone="blue"
            icon={<ShieldCheck className="w-4 h-4" />}
            hint={<span>Reusable RBAC permission profiles</span>}
          />
          <AdminStatCard
            label="Dashboard Only"
            value={stats.dashboardOnlyCount}
            tone="blue"
            icon={<LayoutDashboard className="w-4 h-4" />}
            hint={<span>Members with default access only</span>}
          />
        </div>
      )}

      {banner && (
        <FormAlert
          type={banner.type}
          message={banner.message}
          onDismiss={() => setBanner(null)}
        />
      )}

      {/* Segmented View Switcher */}
      <div className="inline-flex items-center p-1 rounded-xl bg-white border border-slate-200/90 shadow-2xs gap-1">
        <button
          type="button"
          onClick={() => setActiveTab("members")}
          className={`px-4 py-2 rounded-lg text-sm font-semibold transition-colors cursor-pointer ${
            activeTab === "members"
              ? "bg-blue-600 text-white shadow-2xs"
              : "text-slate-600 hover:text-slate-900 hover:bg-slate-50"
          }`}
        >
          Team Members ({stats.totalAdmins})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("roles")}
          className={`px-4 py-2 rounded-lg text-sm font-semibold transition-colors cursor-pointer ${
            activeTab === "roles"
              ? "bg-blue-600 text-white shadow-2xs"
              : "text-slate-600 hover:text-slate-900 hover:bg-slate-50"
          }`}
        >
          Roles &amp; Permissions ({stats.customRolesCount})
        </button>
      </div>

      {/* Team Members Table */}
      {activeTab === "members" ? (
        <AdminDataTable
          data={members}
          columns={memberColumns}
          getRowId={(row) => row.id}
          loading={membersTable.loading}
          skeletonRows={6}
          skeletonCols={7}
          manualSorting
          sorting={membersTable.sorting}
          onSortingChange={membersTable.onSortingChange}
          onRowClick={(row) => setDetailMember(row)}
          toolbar={
            <div className="flex flex-wrap items-center gap-2.5">
              <SearchInput
                value={membersTable.search}
                onChange={membersTable.setSearch}
                placeholder="Search admin name, email, or role..."
                className="w-full sm:w-80"
              />
              <FilterSelect
                ariaLabel="Filter by member status"
                value={statusFilter}
                onChange={(next) => {
                  if (next !== statusFilter) {
                    membersTable.setLoading(true);
                    membersTable.setPage(1);
                    setStatusFilter(next);
                  }
                }}
                options={STATUS_FILTER_OPTIONS}
              />
              <FilterSelect
                ariaLabel="Filter by assigned role"
                value={roleFilter}
                onChange={(next) => {
                  if (next !== roleFilter) {
                    membersTable.setLoading(true);
                    membersTable.setPage(1);
                    setRoleFilter(next);
                  }
                }}
                options={roleFilterOptions}
              />
              <DateRangeFilter
                ariaLabel="Filter team members by created date"
                value={membersTable.dateRange}
                onChange={membersTable.onDateRangeChange}
              />
              <div className="ml-auto">
                <RefreshButton
                  refreshing={membersTable.refreshing}
                  disabled={membersTable.loading}
                  onClick={() =>
                    membersTable.triggerRefresh(() => setMembers([]))
                  }
                  ariaLabel="Refresh team members"
                  title="Refresh team members"
                />
              </div>
            </div>
          }
          pagination={{
            page: membersTable.pagination.page,
            limit: membersTable.pagination.limit,
            totalCount: membersTable.pagination.totalCount,
            totalPages: membersTable.pagination.totalPages,
            itemLabel: "admins",
            onPageChange: membersTable.onPageChange,
            onLimitChange: membersTable.onLimitChange,
          }}
          emptyIcon={<Users className="w-5 h-5" />}
          emptyTitle="No team members found"
          emptyDescription="No admin accounts matched your current search or filter."
        />
      ) : (
        <AdminDataTable
          data={roles}
          columns={roleColumns}
          getRowId={(row) => row.id}
          loading={rolesTable.loading}
          skeletonRows={6}
          skeletonCols={5}
          manualSorting
          sorting={rolesTable.sorting}
          onSortingChange={rolesTable.onSortingChange}
          onRowClick={(row) => setDetailRole(row)}
          toolbar={
            <div className="flex flex-wrap items-center gap-2.5">
              <SearchInput
                value={rolesTable.search}
                onChange={rolesTable.setSearch}
                placeholder="Search roles by name or description..."
                className="w-full sm:w-80"
              />
              <DateRangeFilter
                ariaLabel="Filter roles by created date"
                value={rolesTable.dateRange}
                onChange={rolesTable.onDateRangeChange}
              />
              <div className="ml-auto">
                <RefreshButton
                  refreshing={rolesTable.refreshing}
                  disabled={rolesTable.loading}
                  onClick={() => rolesTable.triggerRefresh(() => setRoles([]))}
                  ariaLabel="Refresh roles"
                  title="Refresh roles"
                />
              </div>
            </div>
          }
          pagination={{
            page: rolesTable.pagination.page,
            limit: rolesTable.pagination.limit,
            totalCount: rolesTable.pagination.totalCount,
            totalPages: rolesTable.pagination.totalPages,
            itemLabel: "roles",
            onPageChange: rolesTable.onPageChange,
            onLimitChange: rolesTable.onLimitChange,
          }}
          emptyIcon={<ShieldCheck className="w-5 h-5" />}
          emptyTitle="No custom roles yet"
          emptyDescription='Click "Create Role" to define granular module permissions for your admin team.'
        />
      )}

      {/* Create / Edit Admin Member Drawer */}
      <TeamMemberFormDrawer
        key={`member-form-${memberSessionKey}`}
        isOpen={memberDrawerOpen}
        editingMember={editingMember}
        roles={allRolesForDropdown}
        currentUserId={user?.id}
        allowedPermissions={allowedPermissions}
        onClose={() => {
          setMemberDrawerOpen(false);
          setEditingMember(null);
        }}
        onSaved={async (msg) => {
          setMemberDrawerOpen(false);
          setEditingMember(null);
          setBanner({ type: "success", message: msg });
          appToast.success("Team updated", msg);
          void refreshNotifications({ silentToast: true });
          await refreshAll();
          await refreshAuth();
        }}
      />

      {/* Team Member Details Drawer */}
      <TeamMemberDetailDrawer
        member={detailMember}
        canManage={canManage}
        currentUserId={user?.id}
        onClose={() => setDetailMember(null)}
        onEdit={(m) => openEditMember(m)}
        onToggleStatus={(m) => void handleToggleMemberStatus(m)}
      />

      {/* Create / Edit Role Drawer */}
      <RoleFormDrawer
        key={`role-form-${roleSessionKey}`}
        isOpen={roleDrawerOpen}
        editingRole={editingRole}
        allowedPermissions={allowedPermissions}
        onClose={() => {
          setRoleDrawerOpen(false);
          setEditingRole(null);
        }}
        onSaved={async (msg) => {
          setRoleDrawerOpen(false);
          setEditingRole(null);
          setBanner({ type: "success", message: msg });
          appToast.success("Role saved", msg);
          void refreshNotifications({ silentToast: true });
          await refreshAll();
          await refreshAuth();
        }}
      />

      {/* Role Details Drawer */}
      <RoleDetailDrawer
        role={detailRole}
        canManage={canManage}
        onClose={() => setDetailRole(null)}
        onEdit={(r) => openEditRole(r)}
        onDelete={(r) =>
          setDeleteTarget({ kind: "role", id: r.id, name: r.name })
        }
      />

      {/* Confirm Delete Role / Remove Member */}
      <ConfirmDialog
        isOpen={Boolean(deleteTarget)}
        title={
          deleteTarget?.kind === "role"
            ? `Delete Role "${deleteTarget.name}"?`
            : `Remove Admin "${deleteTarget?.name || ""}"?`
        }
        description={
          deleteTarget?.kind === "role"
            ? "This permanently removes the custom RBAC role."
            : "This permanently removes this admin team account and revokes their portal access."
        }
        confirmLabel={deleteTarget?.kind === "role" ? "Delete Role" : "Remove"}
        loading={deleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}

export default function AdminTeamPage() {
  return (
    <Suspense
      fallback={
        <div className="space-y-6 w-full">
          <StatCardsSkeleton count={4} />
        </div>
      }
    >
      <AdminTeamContent />
    </Suspense>
  );
}
