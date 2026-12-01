import { NextRequest, NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/prisma";
import {
  buildPaginationResult,
  parseDateRangeFilter,
  parsePaginationParams,
  parseSortKey,
  parseSortOrder,
  requirePermission,
} from "@/lib/api-utils";
import { recordActivity, toAuditActor } from "@/lib/activity";
import { MANDATORY_ADMIN_PERMISSIONS, PERMISSIONS } from "@/lib/permissions";
import {
  formatTeamMemberRecord,
  resolveRoleIdForTransaction,
  TEAM_MEMBER_SELECT,
  validateTeamRoleAssignment,
  type TeamRoleMode,
} from "@/lib/rbac-server";
import { getErrorMessage, isValidEmail } from "@/lib/utils";

type TeamSortKey = "name" | "email" | "isActive" | "createdAt";
const TEAM_SORT_KEYS = new Set<TeamSortKey>([
  "name",
  "email",
  "isActive",
  "createdAt",
]);

export async function GET(req: NextRequest) {
  try {
    const auth = await requirePermission(PERMISSIONS.TEAM_READ);
    if (auth.errorResponse) return auth.errorResponse;

    const sp = req.nextUrl.searchParams;
    const fetchAll = sp.get("all") === "true";
    const { page, limit } = parsePaginationParams(sp);
    const search = (sp.get("search") || "").trim();
    const statusFilter = (sp.get("status") || "all").trim().toLowerCase();
    const roleFilter = (sp.get("roleFilter") || "all").trim();
    const sortBy = parseSortKey(sp.get("sortBy"), TEAM_SORT_KEYS, "createdAt");
    const sortOrder = parseSortOrder(sp.get("sortOrder"));
    const dateFilter = parseDateRangeFilter(sp);

    const conditions: Prisma.UserWhereInput[] = [
      { role: { in: ["admin", "staff"] }, deletedAt: null },
    ];

    if (statusFilter === "active") {
      conditions.push({ isActive: true });
    } else if (statusFilter === "inactive") {
      conditions.push({ isActive: false });
    }

    if (roleFilter === "super_admin") {
      conditions.push({ role: "admin", roleId: null });
    } else if (roleFilter === "dashboard_only") {
      conditions.push({ role: "staff", roleId: null });
    } else if (roleFilter && roleFilter !== "all") {
      conditions.push({ roleId: roleFilter });
    }

    if (dateFilter) {
      conditions.push({ createdAt: dateFilter });
    }

    if (search) {
      conditions.push({
        OR: [
          { name: { contains: search, mode: "insensitive" } },
          { email: { contains: search, mode: "insensitive" } },
          {
            assignedRole: {
              is: {
                name: { contains: search, mode: "insensitive" },
                deletedAt: null,
              },
            },
          },
        ],
      });
    }

    const where: Prisma.UserWhereInput = { AND: conditions };

    const [allPortalMembers, filteredTotalCount, rolesCount] =
      await Promise.all([
        prisma.user.findMany({
          where: { role: { in: ["admin", "staff"] }, deletedAt: null },
          select: { id: true, role: true, roleId: true, isActive: true },
        }),
        prisma.user.count({ where }),
        prisma.role.count({ where: { deletedAt: null } }),
      ]);

    const pagination = buildPaginationResult(page, limit, filteredTotalCount);

    const members = await prisma.user.findMany({
      where,
      select: TEAM_MEMBER_SELECT,
      orderBy: [{ [sortBy]: sortOrder }, { id: "asc" }],
      ...(fetchAll ? {} : { skip: pagination.skip, take: pagination.take }),
    });

    const stats = {
      totalAdmins: allPortalMembers.length,
      activeAdmins: allPortalMembers.filter((m) => m.isActive).length,
      customRolesCount: rolesCount,
      dashboardOnlyCount: allPortalMembers.filter(
        (m) => m.role === "staff" && !m.roleId
      ).length,
    };

    return NextResponse.json({
      success: true,
      members: members.map(formatTeamMemberRecord),
      stats,
      pagination: {
        page: pagination.page,
        limit: pagination.limit,
        totalCount: pagination.totalCount,
        totalPages: pagination.totalPages,
      },
    });
  } catch (error: unknown) {
    console.error("[Admin Team GET Error]", error);
    return NextResponse.json(
      { error: getErrorMessage(error, "Failed to load team members.") },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const auth = await requirePermission(PERMISSIONS.TEAM_MANAGE);
    if (auth.errorResponse) return auth.errorResponse;

    const body = (await req.json().catch(() => ({}))) as {
      name?: unknown;
      email?: unknown;
      password?: unknown;
      isActive?: unknown;
      roleMode?: unknown;
      roleId?: unknown;
      newRole?: {
        name?: unknown;
        description?: unknown;
        permissions?: unknown;
      };
    };

    const name = typeof body.name === "string" ? body.name.trim() : "";
    const email =
      typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    const password = typeof body.password === "string" ? body.password : "";
    const isActive =
      typeof body.isActive === "boolean" ? body.isActive : true;
    const roleMode: TeamRoleMode =
      body.roleMode === "existing" || body.roleMode === "create"
        ? body.roleMode
        : "default";

    if (name.length < 2) {
      return NextResponse.json(
        { error: "Full name must be at least 2 characters." },
        { status: 400 }
      );
    }

    if (!isValidEmail(email)) {
      return NextResponse.json(
        { error: "Please enter a valid email address." },
        { status: 400 }
      );
    }

    if (password.length < 6) {
      return NextResponse.json(
        { error: "Password must be at least 6 characters." },
        { status: 400 }
      );
    }

    const existingEmail = await prisma.user.findFirst({
      where: { email, deletedAt: null },
      select: { id: true },
    });
    if (existingEmail) {
      return NextResponse.json(
        { error: "An account with this email address already exists." },
        { status: 409 }
      );
    }

    const roleCheck = await validateTeamRoleAssignment({
      roleMode,
      roleId: body.roleId,
      newRole: body.newRole,
      actor: auth.session,
    });
    if (!roleCheck.valid) {
      return NextResponse.json(
        { error: roleCheck.error },
        { status: roleCheck.status }
      );
    }

    const hashedPassword = await bcrypt.hash(password, 10);

    const createdMember = await prisma.$transaction(async (tx) => {
      const resolvedRoleId = await resolveRoleIdForTransaction(
        tx,
        roleCheck.plan
      );

      return tx.user.create({
        data: {
          name,
          email,
          password: hashedPassword,
          role: "staff",
          roleId: resolvedRoleId ?? null,
          permissions: resolvedRoleId ? [] : [...MANDATORY_ADMIN_PERMISSIONS],
          isActive,
          emailVerifiedAt: new Date(),
        },
        select: TEAM_MEMBER_SELECT,
      });
    });

    const formatted = formatTeamMemberRecord(createdMember);

    await recordActivity({
      req,
      actor: toAuditActor(auth.session),
      action: "team_member.created",
      category: "team",
      entityType: "User",
      entityId: formatted.id,
      entityLabel: formatted.email,
      summary: `${auth.session.name} created admin member ${formatted.name} (${formatted.email}) with role "${formatted.roleName}".`,
      metadata: {
        roleName: formatted.roleName,
        permissionsCount: formatted.effectivePermissions.length,
      },
      notification: {
        type: "success",
        title: "Admin Member Added",
        message: `${formatted.name} was added as "${formatted.roleName}" by ${auth.session.name}.`,
        href: `/admin/team?tab=members&openMember=${encodeURIComponent(formatted.id)}`,
        requiredPermission: PERMISSIONS.TEAM_READ,
      },
    });

    return NextResponse.json(
      {
        success: true,
        member: formatted,
        message: `${formatted.name} created with "${formatted.roleName}" access.`,
      },
      { status: 201 }
    );
  } catch (error: unknown) {
    console.error("[Admin Team POST Error]", error);
    return NextResponse.json(
      { error: getErrorMessage(error, "Failed to create team member.") },
      { status: 500 }
    );
  }
}
