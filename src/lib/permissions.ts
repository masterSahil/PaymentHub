/**
 * Central Role-Based Access Control (RBAC) permission registry & helpers.
 * Safe for both Server Components/API routes and Client Components.
 */

export const PERMISSIONS = {
  DASHBOARD_VIEW: "dashboard:view",
  USERS_READ: "users:read",
  USERS_WRITE: "users:write",
  PRODUCTS_READ: "products:read",
  PRODUCTS_WRITE: "products:write",
  PRODUCTS_DELETE: "products:delete",
  ORDERS_READ: "orders:read",
  ORDERS_REFUND: "orders:refund",
  REFUNDS_READ: "refunds:read",
  REFUNDS_RESOLVE: "refunds:resolve",
  RECONCILIATION_READ: "reconciliation:read",
  RECONCILIATION_RUN: "reconciliation:run",
  AUDIT_LOGS_READ: "audit_logs:read",
  NOTIFICATIONS_READ: "notifications:read",
  NOTIFICATIONS_MANAGE: "notifications:manage",
  SETTINGS_READ: "settings:read",
  SETTINGS_MANAGE: "settings:manage",
  TEAM_READ: "team:read",
  TEAM_MANAGE: "team:manage",
} as const;

export type PermissionKey = (typeof PERMISSIONS)[keyof typeof PERMISSIONS];

export const ALL_ADMIN_PERMISSIONS: readonly PermissionKey[] =
  Object.values(PERMISSIONS);

const PERMISSION_SET = new Set<string>(ALL_ADMIN_PERMISSIONS);

export interface PermissionCatalogGroup {
  module: string;
  permissions: Array<{
    key: PermissionKey;
    label: string;
    description: string;
  }>;
}

/** Structured catalog for building future Team & Role assignment UIs. */
export const PERMISSION_CATALOG: PermissionCatalogGroup[] = [
  {
    module: "Overview",
    permissions: [
      {
        key: PERMISSIONS.DASHBOARD_VIEW,
        label: "View Dashboard",
        description: "Access revenue charts, KPI stats, and overview metrics.",
      },
    ],
  },
  {
    module: "Customers",
    permissions: [
      {
        key: PERMISSIONS.USERS_READ,
        label: "View Customers",
        description: "View customer directory and order summaries.",
      },
      {
        key: PERMISSIONS.USERS_WRITE,
        label: "Manage Customer Status",
        description: "Activate or deactivate customer accounts.",
      },
    ],
  },
  {
    module: "Products",
    permissions: [
      {
        key: PERMISSIONS.PRODUCTS_READ,
        label: "View Products",
        description: "View product catalog in admin workspace.",
      },
      {
        key: PERMISSIONS.PRODUCTS_WRITE,
        label: "Create & Edit Products",
        description: "Add single/bulk products and update existing listings.",
      },
      {
        key: PERMISSIONS.PRODUCTS_DELETE,
        label: "Delete Products",
        description: "Delete single or multiple catalog products.",
      },
    ],
  },
  {
    module: "Orders & Refunds",
    permissions: [
      {
        key: PERMISSIONS.ORDERS_READ,
        label: "View Orders",
        description: "Inspect orders, payment metadata, and receipts.",
      },
      {
        key: PERMISSIONS.ORDERS_REFUND,
        label: "Initiate Direct Refunds",
        description: "Issue full or partial Razorpay refunds directly from orders.",
      },
      {
        key: PERMISSIONS.REFUNDS_READ,
        label: "View Refund Appeals",
        description: "View customer refund requests and statuses.",
      },
      {
        key: PERMISSIONS.REFUNDS_RESOLVE,
        label: "Approve / Reject Refunds",
        description: "Resolve customer refund appeals.",
      },
    ],
  },
  {
    module: "Reconciliation & Observability",
    permissions: [
      {
        key: PERMISSIONS.RECONCILIATION_READ,
        label: "View Reconciliation",
        description: "View webhook logs and payment sync status.",
      },
      {
        key: PERMISSIONS.RECONCILIATION_RUN,
        label: "Run Reconciliation",
        description: "Execute single-order or batch Razorpay reconciliation.",
      },
      {
        key: PERMISSIONS.AUDIT_LOGS_READ,
        label: "View Audit Logs",
        description: "Inspect security and activity audit trail.",
      },
      {
        key: PERMISSIONS.NOTIFICATIONS_READ,
        label: "View Notifications",
        description: "View admin notification center and alerts.",
      },
      {
        key: PERMISSIONS.NOTIFICATIONS_MANAGE,
        label: "Manage Notifications",
        description: "Mark notifications read across workspace.",
      },
    ],
  },
  {
    module: "System & Team",
    permissions: [
      {
        key: PERMISSIONS.SETTINGS_READ,
        label: "View Settings",
        description: "View store currency, tax, and database configuration.",
      },
      {
        key: PERMISSIONS.SETTINGS_MANAGE,
        label: "Manage Settings",
        description: "Modify system configuration.",
      },
      {
        key: PERMISSIONS.TEAM_READ,
        label: "View Team & Roles",
        description: "View team members and custom RBAC roles.",
      },
      {
        key: PERMISSIONS.TEAM_MANAGE,
        label: "Manage Team & Roles",
        description: "Create team members, roles, and assign permissions.",
      },
    ],
  },
];

export const ADMIN_ROUTE_PERMISSIONS: Record<string, PermissionKey> = {
  "/admin": PERMISSIONS.DASHBOARD_VIEW,
  "/admin/users": PERMISSIONS.USERS_READ,
  "/admin/products": PERMISSIONS.PRODUCTS_READ,
  "/admin/orders": PERMISSIONS.ORDERS_READ,
  "/admin/refunds": PERMISSIONS.REFUNDS_READ,
  "/admin/reconciliation": PERMISSIONS.RECONCILIATION_READ,
  "/admin/audit-logs": PERMISSIONS.AUDIT_LOGS_READ,
  "/admin/notifications": PERMISSIONS.NOTIFICATIONS_READ,
  "/admin/settings": PERMISSIONS.SETTINGS_READ,
};

export function isValidPermission(value: string): value is PermissionKey {
  return PERMISSION_SET.has(value);
}

export function resolveEffectivePermissions(input: {
  role: string;
  roleId?: string | null;
  rolePermissions?: readonly string[] | null;
  directPermissions?: readonly string[] | null;
}): PermissionKey[] {
  const hasAssignedRole = Boolean(input.roleId);
  const direct = (input.directPermissions ?? []).filter(isValidPermission);
  const fromRole = (input.rolePermissions ?? []).filter(isValidPermission);

  // Full backward compatibility for built-in super-admin accounts without a custom Role row.
  if (input.role === "admin" && !hasAssignedRole && direct.length === 0) {
    return [...ALL_ADMIN_PERMISSIONS];
  }

  return Array.from(new Set<PermissionKey>([...fromRole, ...direct]));
}

export function hasPermission(
  userPermissions: readonly string[] | undefined | null,
  required?: PermissionKey
): boolean {
  if (!required) return true;
  if (!userPermissions || userPermissions.length === 0) return false;
  return userPermissions.includes(required);
}

export function hasAnyPermission(
  userPermissions: readonly string[] | undefined | null,
  required: readonly PermissionKey[]
): boolean {
  if (required.length === 0) return true;
  if (!userPermissions || userPermissions.length === 0) return false;
  return required.some((perm) => userPermissions.includes(perm));
}

export function isAdminPortalUser(input: {
  role?: string | null;
  roleId?: string | null;
  permissions?: readonly string[] | null;
}): boolean {
  if (input.role === "admin") return true;
  if (input.roleId) return true;
  return Boolean(input.permissions && input.permissions.length > 0);
}

export function getRequiredPermissionForPath(
  pathname: string | null | undefined
): PermissionKey | undefined {
  if (!pathname) return undefined;
  if (ADMIN_ROUTE_PERMISSIONS[pathname]) {
    return ADMIN_ROUTE_PERMISSIONS[pathname];
  }
  const matchedPrefix = Object.keys(ADMIN_ROUTE_PERMISSIONS)
    .filter((route) => route !== "/admin" && pathname.startsWith(`${route}/`))
    .sort((a, b) => b.length - a.length)[0];
  return matchedPrefix ? ADMIN_ROUTE_PERMISSIONS[matchedPrefix] : undefined;
}

