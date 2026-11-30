/**
 * Central Role-Based Access Control (RBAC) permission registry,
 * dependency rules, validation, and resolution helpers.
 * Safe for both Server Components/API routes and Client Components.
 */

export const PERMISSIONS = {
  DASHBOARD_VIEW: "dashboard:view",
  USERS_READ: "users:read",
  USERS_WRITE: "users:write",
  PRODUCTS_READ: "products:read",
  PRODUCTS_CREATE: "products:create",
  PRODUCTS_EDIT: "products:edit",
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

/**
 * Mandatory permissions assigned to every admin/team account and every role.
 * Dashboard View & Settings/Profile View cannot be removed.
 */
export const MANDATORY_ADMIN_PERMISSIONS: readonly PermissionKey[] = [
  PERMISSIONS.DASHBOARD_VIEW,
  PERMISSIONS.SETTINGS_READ,
];

const MANDATORY_PERMISSION_SET = new Set<PermissionKey>(
  MANDATORY_ADMIN_PERMISSIONS
);

/**
 * Rational permission dependencies:
 * Action/mutation permissions require their corresponding module View permission.
 */
export const PERMISSION_DEPENDENCIES: Partial<
  Record<PermissionKey, readonly PermissionKey[]>
> = {
  [PERMISSIONS.USERS_WRITE]: [PERMISSIONS.USERS_READ],
  [PERMISSIONS.PRODUCTS_CREATE]: [PERMISSIONS.PRODUCTS_READ],
  [PERMISSIONS.PRODUCTS_EDIT]: [PERMISSIONS.PRODUCTS_READ],
  [PERMISSIONS.PRODUCTS_DELETE]: [PERMISSIONS.PRODUCTS_READ],
  [PERMISSIONS.ORDERS_REFUND]: [PERMISSIONS.ORDERS_READ],
  [PERMISSIONS.REFUNDS_RESOLVE]: [PERMISSIONS.REFUNDS_READ],
  [PERMISSIONS.RECONCILIATION_RUN]: [PERMISSIONS.RECONCILIATION_READ],
  [PERMISSIONS.NOTIFICATIONS_MANAGE]: [PERMISSIONS.NOTIFICATIONS_READ],
  [PERMISSIONS.SETTINGS_MANAGE]: [PERMISSIONS.SETTINGS_READ],
  [PERMISSIONS.TEAM_MANAGE]: [PERMISSIONS.TEAM_READ],
};

export interface PermissionCatalogItem {
  key: PermissionKey;
  label: string;
  description: string;
  mandatory?: boolean;
  requires?: readonly PermissionKey[];
}

export interface PermissionCatalogGroup {
  module: string;
  permissions: PermissionCatalogItem[];
}

/** Structured catalog for Role & Team assignment UIs and human-readable validation messages. */
export const PERMISSION_CATALOG: PermissionCatalogGroup[] = [
  {
    module: "Dashboard",
    permissions: [
      {
        key: PERMISSIONS.DASHBOARD_VIEW,
        label: "View Dashboard",
        description: "Access live store overview, KPI cards, and activity charts.",
        mandatory: true,
      },
    ],
  },
  {
    module: "Customers",
    permissions: [
      {
        key: PERMISSIONS.USERS_READ,
        label: "View Customers",
        description: "View customer directory, order metrics, and CSV export.",
      },
      {
        key: PERMISSIONS.USERS_WRITE,
        label: "Manage Customer Status",
        description: "Activate or deactivate customer accounts.",
        requires: [PERMISSIONS.USERS_READ],
      },
    ],
  },
  {
    module: "Products",
    permissions: [
      {
        key: PERMISSIONS.PRODUCTS_READ,
        label: "View Products",
        description: "View product catalog, product details, and storefront previews.",
      },
      {
        key: PERMISSIONS.PRODUCTS_CREATE,
        label: "Create Products",
        description: "Add new single or bulk products and import catalog CSVs.",
        requires: [PERMISSIONS.PRODUCTS_READ],
      },
      {
        key: PERMISSIONS.PRODUCTS_EDIT,
        label: "Edit Products",
        description: "Update product pricing, stock status, images, and metadata.",
        requires: [PERMISSIONS.PRODUCTS_READ],
      },
      {
        key: PERMISSIONS.PRODUCTS_DELETE,
        label: "Delete Products",
        description: "Delete single or bulk products from the catalog.",
        requires: [PERMISSIONS.PRODUCTS_READ],
      },
    ],
  },
  {
    module: "Orders",
    permissions: [
      {
        key: PERMISSIONS.ORDERS_READ,
        label: "View Orders",
        description: "Inspect orders, payment gateway details, and GST receipts.",
      },
      {
        key: PERMISSIONS.ORDERS_REFUND,
        label: "Issue Direct Refunds",
        description: "Initiate full or partial Razorpay refunds directly from orders.",
        requires: [PERMISSIONS.ORDERS_READ],
      },
    ],
  },
  {
    module: "Refunds",
    permissions: [
      {
        key: PERMISSIONS.REFUNDS_READ,
        label: "View Refunds",
        description: "View customer refund appeals, settlement status, and bank RRNs.",
      },
      {
        key: PERMISSIONS.REFUNDS_RESOLVE,
        label: "Approve / Reject Refunds",
        description: "Review and approve or reject customer refund appeals.",
        requires: [PERMISSIONS.REFUNDS_READ],
      },
    ],
  },
  {
    module: "Reconciliation",
    permissions: [
      {
        key: PERMISSIONS.RECONCILIATION_READ,
        label: "View Reconciliation",
        description: "View pending orders, processing refunds, and webhook logs.",
      },
      {
        key: PERMISSIONS.RECONCILIATION_RUN,
        label: "Run Gateway Sync",
        description: "Execute single-order or batch Razorpay status reconciliation.",
        requires: [PERMISSIONS.RECONCILIATION_READ],
      },
    ],
  },
  {
    module: "Notifications",
    permissions: [
      {
        key: PERMISSIONS.NOTIFICATIONS_READ,
        label: "View Notifications",
        description: "View admin notification bell and alerts feed.",
      },
      {
        key: PERMISSIONS.NOTIFICATIONS_MANAGE,
        label: "Manage Notifications",
        description: "Mark individual or all notifications as read.",
        requires: [PERMISSIONS.NOTIFICATIONS_READ],
      },
    ],
  },
  {
    module: "Audit Logs",
    permissions: [
      {
        key: PERMISSIONS.AUDIT_LOGS_READ,
        label: "View Audit Logs",
        description: "Inspect security and operational audit trail.",
      },
    ],
  },
  {
    module: "System Settings",
    permissions: [
      {
        key: PERMISSIONS.SETTINGS_READ,
        label: "View Settings & Profile",
        description: "Access profile/password settings and store configuration.",
        mandatory: true,
      },
      {
        key: PERMISSIONS.SETTINGS_MANAGE,
        label: "Manage System Settings",
        description: "Modify system-level configuration defaults.",
        requires: [PERMISSIONS.SETTINGS_READ],
      },
    ],
  },
  {
    module: "Team & Roles",
    permissions: [
      {
        key: PERMISSIONS.TEAM_READ,
        label: "View Team & Roles",
        description: "View admin team members, custom roles, and permission sets.",
      },
      {
        key: PERMISSIONS.TEAM_MANAGE,
        label: "Manage Team & Roles",
        description: "Create/edit admin team members, roles, and assign permissions.",
        requires: [PERMISSIONS.TEAM_READ],
      },
    ],
  },
];

export const PERMISSION_LABELS: Record<PermissionKey, string> =
  PERMISSION_CATALOG.reduce(
    (acc, group) => {
      for (const item of group.permissions) {
        acc[item.key] = item.label;
      }
      return acc;
    },
    {} as Record<PermissionKey, string>
  );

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
  "/admin/team": PERMISSIONS.TEAM_READ,
};

export function isValidPermission(value: string): value is PermissionKey {
  return PERMISSION_SET.has(value);
}

export function isMandatoryPermission(key: PermissionKey): boolean {
  return MANDATORY_PERMISSION_SET.has(key);
}

/** Expands legacy permissions (e.g. `products:write`) into granular keys if encountered. */
function expandLegacyPermissions(raw: readonly string[]): PermissionKey[] {
  const result = new Set<PermissionKey>();
  for (const item of raw) {
    if (item === "products:write") {
      result.add(PERMISSIONS.PRODUCTS_READ);
      result.add(PERMISSIONS.PRODUCTS_CREATE);
      result.add(PERMISSIONS.PRODUCTS_EDIT);
    } else if (isValidPermission(item)) {
      result.add(item);
    }
  }
  return Array.from(result);
}

/**
 * UI helper for toggling a permission checkbox with rational dependency handling:
 * - Checking an action permission automatically checks its required parent View permission(s).
 * - Unchecking a View permission automatically unchecks any dependent action permissions.
 * - Mandatory permissions (Dashboard View, Settings View) always remain selected.
 */
export function togglePermissionWithDependencies(
  current: readonly PermissionKey[],
  targetKey: PermissionKey,
  checked: boolean
): PermissionKey[] {
  const next = new Set<PermissionKey>(current);
  for (const mandatory of MANDATORY_ADMIN_PERMISSIONS) {
    next.add(mandatory);
  }

  if (checked) {
    next.add(targetKey);
    const deps = PERMISSION_DEPENDENCIES[targetKey] ?? [];
    for (const dep of deps) {
      next.add(dep);
    }
  } else {
    if (isMandatoryPermission(targetKey)) {
      return Array.from(next);
    }
    next.delete(targetKey);
    // Cascade-remove any permission that depends on targetKey
    let changed = true;
    while (changed) {
      changed = false;
      for (const perm of Array.from(next)) {
        if (isMandatoryPermission(perm)) continue;
        const deps = PERMISSION_DEPENDENCIES[perm] ?? [];
        if (deps.some((dep) => !next.has(dep))) {
          next.delete(perm);
          changed = true;
        }
      }
    }
  }

  return Array.from(next);
}

/**
 * Strict backend validation for Role/Member permission payloads.
 * Rejects unknown keys, missing mandatory permissions, or missing parent View permissions
 * with human-readable error messages instead of silently mutating tampered requests.
 */
export function validateRolePermissionPayload(
  raw: unknown
): { valid: true; permissions: PermissionKey[] } | { valid: false; error: string } {
  if (!Array.isArray(raw)) {
    return {
      valid: false,
      error: "Permissions must be provided as an array of permission keys.",
    };
  }

  const deduped: PermissionKey[] = [];
  const seen = new Set<PermissionKey>();

  for (const item of raw) {
    if (typeof item !== "string" || !isValidPermission(item)) {
      return {
        valid: false,
        error: `Invalid permission key provided: "${String(item)}".`,
      };
    }
    if (!seen.has(item)) {
      seen.add(item);
      deduped.push(item);
    }
  }

  for (const mandatory of MANDATORY_ADMIN_PERMISSIONS) {
    if (!seen.has(mandatory)) {
      const label = PERMISSION_LABELS[mandatory] || mandatory;
      return {
        valid: false,
        error: `"${label}" (${mandatory}) is mandatory for all admin roles and cannot be removed.`,
      };
    }
  }

  for (const perm of deduped) {
    const requiredParents = PERMISSION_DEPENDENCIES[perm] ?? [];
    for (const parent of requiredParents) {
      if (!seen.has(parent)) {
        const permLabel = PERMISSION_LABELS[perm] || perm;
        const parentLabel = PERMISSION_LABELS[parent] || parent;
        return {
          valid: false,
          error: `"${permLabel}" cannot be assigned without "${parentLabel}" permission.`,
        };
      }
    }
  }

  return { valid: true, permissions: deduped };
}

export function resolveEffectivePermissions(input: {
  role: string;
  roleId?: string | null;
  rolePermissions?: readonly string[] | null;
  directPermissions?: readonly string[] | null;
}): PermissionKey[] {
  const hasAssignedRole = Boolean(input.roleId);
  const direct = expandLegacyPermissions(input.directPermissions ?? []);
  const fromRole = expandLegacyPermissions(input.rolePermissions ?? []);

  // Built-in super-admin accounts without a custom Role row receive all permissions.
  if (input.role === "admin" && !hasAssignedRole && direct.length === 0) {
    return [...ALL_ADMIN_PERMISSIONS];
  }

  // Non-customer portal accounts (e.g. "staff" or assigned-role users) always include mandatory defaults.
  const isPortalMember =
    input.role === "admin" ||
    input.role === "staff" ||
    hasAssignedRole ||
    direct.length > 0 ||
    fromRole.length > 0;

  if (!isPortalMember) {
    return [];
  }

  return Array.from(
    new Set<PermissionKey>([
      ...MANDATORY_ADMIN_PERMISSIONS,
      ...fromRole,
      ...direct,
    ])
  );
}

export function isSuperAdminUser(input: {
  role?: string | null;
  roleId?: string | null;
}): boolean {
  return input.role === "admin" && !input.roleId;
}

export function resolveRoleDisplayName(input: {
  role?: string | null;
  roleId?: string | null;
  assignedRoleName?: string | null;
}): string | null {
  if (input.assignedRoleName) return input.assignedRoleName;
  if (isSuperAdminUser(input)) return "Super Admin";
  if (input.role === "admin") return "Admin";
  if (input.role === "staff") return "Dashboard Only";
  return null;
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
  if (input.role === "admin" || input.role === "staff") return true;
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
