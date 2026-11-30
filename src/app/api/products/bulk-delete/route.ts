import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/api-utils";
import { recordActivity, toAuditActor } from "@/lib/activity";
import { PERMISSIONS } from "@/lib/permissions";
import { buildSoftDeletedKey, getErrorMessage } from "@/lib/utils";

async function handleBulkDelete(req: NextRequest) {
  try {
    const auth = await requirePermission(PERMISSIONS.PRODUCTS_DELETE);
    if (auth.errorResponse) return auth.errorResponse;

    const body = await req.json().catch(() => ({}));
    const rawIds: unknown[] = Array.isArray(body?.ids) ? body.ids : [];
    const uniqueIds = Array.from(
      new Set(
        rawIds
          .map((id) => (typeof id === "string" ? id.trim() : ""))
          .filter(Boolean)
      )
    );

    if (uniqueIds.length === 0) {
      return NextResponse.json(
        { error: "At least one valid product ID is required." },
        { status: 400 }
      );
    }

    const targets = await prisma.product.findMany({
      where: { id: { in: uniqueIds }, deletedAt: null },
      select: { id: true, title: true, slug: true },
    });

    if (targets.length === 0) {
      return NextResponse.json(
        { error: "No matching products found to delete." },
        { status: 404 }
      );
    }

    const deletedAt = new Date();
    const updatedProducts = await prisma.$transaction(
      targets.map((target) =>
        prisma.product.update({
          where: { id: target.id },
          data: {
            deletedAt,
            slug: buildSoftDeletedKey(target.slug, target.id),
          },
          select: { id: true },
        })
      )
    );
    const result = { count: updatedProducts.length };

    await recordActivity({
      req,
      actor: toAuditActor(auth.session),
      action:
        result.count === 1 ? "product.deleted" : "product.bulk_deleted",
      category: "product",
      entityType: "Product",
      entityId: result.count === 1 ? targets[0].id : null,
      entityLabel:
        result.count === 1
          ? targets[0].title
          : `${result.count} products`,
      status: "warning",
      summary:
        result.count === 1
          ? `${auth.session.name} deleted product "${targets[0].title}".`
          : `${auth.session.name} deleted ${result.count} products.`,
      metadata: {
        deletedCount: result.count,
        titles: targets.map((t) => t.title),
      },
      notification: {
        type: "warning",
        title: result.count === 1 ? "Product Deleted" : "Products Deleted",
        message:
          result.count === 1
            ? `"${targets[0].title}" was deleted by ${auth.session.name}.`
            : `${result.count} products were deleted by ${auth.session.name}.`,
        href: "/admin/products",
        requiredPermission: PERMISSIONS.PRODUCTS_READ,
      },
    });

    return NextResponse.json({
      success: true,
      deletedCount: result.count,
      deletedIds: targets.map((t) => t.id),
      message:
        result.count === 1
          ? "Product deleted."
          : `${result.count} products deleted.`,
    });
  } catch (error: unknown) {
    console.error("[Products Bulk Delete Error]", error);
    return NextResponse.json(
      { error: getErrorMessage(error, "Failed to delete products.") },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  return handleBulkDelete(req);
}

export async function DELETE(req: NextRequest) {
  return handleBulkDelete(req);
}

