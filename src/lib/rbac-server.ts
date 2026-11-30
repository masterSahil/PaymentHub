import crypto from "crypto";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import {
  isSuperAdminUser,
  MANDATORY_ADMIN_PERMISSIONS,
  resolveEffectivePermissions,
  resolveRoleDisplayName,
  validateRolePermissionPayload,
  type PermissionKey,
} from "@/lib/permissions";
import type { AuthenticatedSessionUser } from "@/lib/auth";

export const ROLE_WITH_COUNT_INCLUDE = {
  _count: {
    select: {
      users: {
        where: { deletedAt: null },
      },
    },
  },
} as const;

export const TEAM_MEMBER_SELECT = {
  id: true,
  name: true,
  email: true,
  role: true,
  roleId: true,
  permissions: true,
  isActive: true,
  createdAt: true,
  updatedAt: true,
  assignedRole: {
    select: {
      id: true,
      name: true,
      permissions: true,
      deletedAt: true,
    },
  },
} as const;

export type RoleWithCountRecord = Prisma.RoleGetPayload<{
  include: typeof ROLE_WITH_COUNT_INCLUDE;
}>;

export type TeamMemberRecord = Prisma.UserGetPayload<{
  select: typeof TEAM_MEMBER_SELECT;
}>;

export function formatRoleRecord(role: RoleWithCountRecord) {
  return {
    id: role.id,
    name: role.name,
    slug: role.slug,
    description: role.description,
    permissions: role.permissions,
    isSystem: role.isSystem,
    memberCount: role._count.users,
    createdAt: role.createdAt,
    updatedAt: role.updatedAt,
  };
}

export function formatTeamMemberRecord(member: TeamMemberRecord) {
  const activeRole =
    member.assignedRole && !member.assignedRole.deletedAt
      ? member.assignedRole
      : null;
  const effectivePermissions = resolveEffectivePermissions({
    role: member.role,
    roleId: activeRole ? member.roleId : null,
    rolePermissions: activeRole?.permissions,
    directPermissions: member.permissions,
  });
  const isSuperAdmin = isSuperAdminUser(member);
  const roleName =
    resolveRoleDisplayName({
      role: member.role,
      roleId: activeRole ? member.roleId : null,
      assignedRoleName: activeRole?.name,
    }) ?? "Dashboard Only";

  return {
    id: member.id,
    name: member.name,
    email: member.email,
    role: member.role,
    roleId: member.roleId,
    roleName,
    isSuperAdmin,
    isActive: member.isActive,
    effectivePermissions,
    createdAt: member.createdAt,
    updatedAt: member.updatedAt,
  };
}

export function buildRoleSlugBase(name: string): string {
  return (
    name
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/(^-|-$)+/g, "") || "role"
  );
}

type RoleDbClient = Pick<typeof prisma, "role">;

export async function generateUniqueRoleSlug(
  name: string,
  db: RoleDbClient = prisma
): Promise<string> {
  const base = buildRoleSlugBase(name);
  const existing = await db.role.findUnique({
    where: { slug: base },
    select: { id: true },
  });
  if (!existing) return base;
  const suffix = crypto.randomBytes(3).toString("hex");
  return `${base}-${suffix}`;
}

/**
 * Prevents privilege escalation: non-super-admins cannot grant or assign permissions
 * they do not themselves hold.
 */
function checkActorPermissionSubset(
  actor: AuthenticatedSessionUser,
  targetPermissions: readonly string[],
  errorPrefix: string
): { valid: true } | { valid: false; error: string; status: number } {
  if (isSuperAdminUser(actor)) {
    return { valid: true };
  }
  const actorPerms = new Set<string>(actor.permissions ?? []);
  const missingFromActor = targetPermissions.filter((p) => !actorPerms.has(p));
  if (missingFromActor.length > 0) {
    return {
      valid: false,
      error: `${errorPrefix} (${missingFromActor[0]}).`,
      status: 403,
    };
  }
  return { valid: true };
}

export async function validateRoleInput(input: {
  name: unknown;
  description?: unknown;
  permissions: unknown;
  excludeRoleId?: string;
  actor: AuthenticatedSessionUser;
}): Promise<
  | {
      valid: true;
      name: string;
      description: string | null;
      permissions: PermissionKey[];
    }
  | { valid: false; error: string; status: number }
> {
  const name = typeof input.name === "string" ? input.name.trim() : "";
  if (name.length < 2 || name.length > 60) {
    return {
      valid: false,
      error: "Role name must be between 2 and 60 characters.",
      status: 400,
    };
  }

  const description =
    typeof input.description === "string" && input.description.trim()
      ? input.description.trim()
      : null;
  if (description && description.length > 240) {
    return {
      valid: false,
      error: "Role description cannot exceed 240 characters.",
      status: 400,
    };
  }

  const permCheck = validateRolePermissionPayload(input.permissions);
  if (!permCheck.valid) {
    return { valid: false, error: permCheck.error, status: 400 };
  }

  const actorCheck = checkActorPermissionSubset(
    input.actor,
    permCheck.permissions,
    "You cannot assign permissions you do not hold"
  );
  if (!actorCheck.valid) {
    return actorCheck;
  }

  const duplicate = await prisma.role.findFirst({
    where: {
      deletedAt: null,
      name: { equals: name, mode: "insensitive" },
      ...(input.excludeRoleId ? { id: { not: input.excludeRoleId } } : {}),
    },
    select: { id: true },
  });

  if (duplicate) {
    return {
      valid: false,
      error: `A role named "${name}" already exists. Please choose a different name.`,
      status: 409,
    };
  }

  return {
    valid: true,
    name,
    description,
    permissions: permCheck.permissions,
  };
}

export type TeamRoleMode = "default" | "existing" | "create";

export interface ValidatedTeamRolePlan {
  roleId?: string | null;
  directPermissions?: string[];
  newRole?: {
    name: string;
    description: string | null;
    permissions: PermissionKey[];
  };
}

export async function validateTeamRoleAssignment(input: {
  roleMode: TeamRoleMode | null;
  roleId: unknown;
  newRole?: {
    name?: unknown;
    description?: unknown;
    permissions?: unknown;
  };
  actor: AuthenticatedSessionUser;
}): Promise<
  | { valid: true; plan: ValidatedTeamRolePlan }
  | { valid: false; error: string; status: number }
> {
  if (!input.roleMode) {
    return { valid: true, plan: {} };
  }

  if (input.roleMode === "default") {
    return {
      valid: true,
      plan: {
        roleId: null,
        directPermissions: [...MANDATORY_ADMIN_PERMISSIONS],
      },
    };
  }

  if (input.roleMode === "existing") {
    const targetRoleId =
      typeof input.roleId === "string" ? input.roleId.trim() : "";
    if (!targetRoleId) {
      return {
        valid: false,
        error: "Please select an existing role to assign.",
        status: 400,
      };
    }

    const roleRow = await prisma.role.findFirst({
      where: { id: targetRoleId, deletedAt: null },
      select: { id: true, permissions: true },
    });
    if (!roleRow) {
      return {
        valid: false,
        error: "Selected role does not exist.",
        status: 404,
      };
    }

    const actorCheck = checkActorPermissionSubset(
      input.actor,
      roleRow.permissions,
      "You cannot assign a role containing permissions you do not hold"
    );
    if (!actorCheck.valid) {
      return actorCheck;
    }

    return {
      valid: true,
      plan: {
        roleId: roleRow.id,
        directPermissions: [],
      },
    };
  }

  const check = await validateRoleInput({
    name: input.newRole?.name,
    description: input.newRole?.description,
    permissions: input.newRole?.permissions,
    actor: input.actor,
  });
  if (!check.valid) {
    return check;
  }

  return {
    valid: true,
    plan: {
      directPermissions: [],
      newRole: {
        name: check.name,
        description: check.description,
        permissions: check.permissions,
      },
    },
  };
}

export async function resolveRoleIdForTransaction(
  tx: RoleDbClient,
  plan: ValidatedTeamRolePlan
): Promise<string | null | undefined> {
  if (!plan.newRole) {
    return plan.roleId;
  }
  const slug = await generateUniqueRoleSlug(plan.newRole.name, tx);
  const createdRole = await tx.role.create({
    data: {
      name: plan.newRole.name,
      slug,
      description: plan.newRole.description,
      permissions: plan.newRole.permissions,
      isSystem: false,
    },
    select: { id: true },
  });
  return createdRole.id;
}
