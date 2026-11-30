import { NextRequest, NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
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
import { PERMISSIONS } from "@/lib/permissions";
import {
  formatRoleRecord,
  generateUniqueRoleSlug,
  ROLE_WITH_COUNT_INCLUDE,
  validateRoleInput,
} from "@/lib/rbac-server";
import { getErrorMessage } from "@/lib/utils";

type RoleSortKey = "name" | "createdAt" | "memberCount";
const ROLE_SORT_KEYS = new Set<RoleSortKey>(["name", "createdAt", "memberCount"]);

export async function GET(req: NextRequest) {
  try {
    const auth = await requirePermission(PERMISSIONS.TEAM_READ);
    if (auth.errorResponse) return auth.errorResponse;

    const sp = req.nextUrl.searchParams;
    const fetchAll = sp.get("all") === "true";
    const { page, limit } = parsePaginationParams(sp);
    const search = (sp.get("search") || "").trim();
    const sortBy = parseSortKey(sp.get("sortBy"), ROLE_SORT_KEYS, "createdAt");
    const sortOrder = parseSortOrder(sp.get("sortOrder"));
    const dateFilter = parseDateRangeFilter(sp);

    const conditions: Prisma.RoleWhereInput[] = [{ deletedAt: null }];
    if (dateFilter) {
      conditions.push({ createdAt: dateFilter });
    }
    if (search) {
      conditions.push({
        OR: [
          { name: { contains: search, mode: "insensitive" } },
          { description: { contains: search, mode: "insensitive" } },
        ],
      });
    }
    const where: Prisma.RoleWhereInput =
      conditions.length > 0 ? { AND: conditions } : {};

    const totalCount = await prisma.role.count({ where });
    const pagination = buildPaginationResult(page, limit, totalCount);

    const orderBy: Prisma.RoleOrderByWithRelationInput =
      sortBy === "memberCount"
        ? { users: { _count: sortOrder } }
        : { [sortBy]: sortOrder };

    const roles = await prisma.role.findMany({
      where,
      include: ROLE_WITH_COUNT_INCLUDE,
      orderBy: [orderBy, { id: "asc" }],
      ...(fetchAll ? {} : { skip: pagination.skip, take: pagination.take }),
    });

    return NextResponse.json({
      success: true,
      roles: roles.map(formatRoleRecord),
      pagination: {
        page: pagination.page,
        limit: pagination.limit,
        totalCount: pagination.totalCount,
        totalPages: pagination.totalPages,
      },
    });
  } catch (error: unknown) {
    console.error("[Admin Roles GET Error]", error);
    return NextResponse.json(
      { error: getErrorMessage(error, "Failed to load roles.") },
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
      description?: unknown;
      permissions?: unknown;
    };

    const validated = await validateRoleInput({
      name: body.name,
      description: body.description,
      permissions: body.permissions,
      actor: auth.session,
    });

    if (!validated.valid) {
      return NextResponse.json(
        { error: validated.error },
        { status: validated.status }
      );
    }

    const slug = await generateUniqueRoleSlug(validated.name);

    const role = await prisma.role.create({
      data: {
        name: validated.name,
        slug,
        description: validated.description,
        permissions: validated.permissions,
        isSystem: false,
      },
      include: ROLE_WITH_COUNT_INCLUDE,
    });

    await recordActivity({
      req,
      actor: toAuditActor(auth.session),
      action: "role.created",
      category: "team",
      entityType: "Role",
      entityId: role.id,
      entityLabel: role.name,
      summary: `${auth.session.name} created role "${role.name}" with ${role.permissions.length} permissions.`,
      metadata: {
        roleName: role.name,
        permissionsCount: role.permissions.length,
        permissions: role.permissions,
      },
      notification: {
        type: "success",
        title: "Role Created",
        message: `${auth.session.name} created role "${role.name}".`,
        href: `/admin/team?tab=roles&openRole=${encodeURIComponent(role.id)}`,
        requiredPermission: PERMISSIONS.TEAM_READ,
      },
    });

    return NextResponse.json(
      {
        success: true,
        role: formatRoleRecord(role),
        message: `Role "${role.name}" created successfully.`,
      },
      { status: 201 }
    );
  } catch (error: unknown) {
    console.error("[Admin Roles POST Error]", error);
    return NextResponse.json(
      { error: getErrorMessage(error, "Failed to create role.") },
      { status: 500 }
    );
  }
}
