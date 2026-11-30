import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/api-utils";
import { recordActivity, toAuditActor } from "@/lib/activity";
import { buildAuditChanges } from "@/lib/audit";
import { PERMISSIONS } from "@/lib/permissions";
import {
  formatProductRecord,
  normalizeProductImages,
} from "@/lib/product-images";
import { getErrorMessage, buildSoftDeletedKey } from "@/lib/utils";

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const product = await prisma.product.findFirst({
      where: { id, deletedAt: null },
    });

    if (!product) {
      return NextResponse.json({ error: "Product not found." }, { status: 404 });
    }

    return NextResponse.json({
      success: true,
      product: formatProductRecord(product),
    });
  } catch (error: unknown) {
    return NextResponse.json({ error: getErrorMessage(error) }, { status: 500 });
  }
}

export async function PUT(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await requirePermission(PERMISSIONS.PRODUCTS_EDIT);
    if (auth.errorResponse) return auth.errorResponse;

    const { id } = await params;
    const body = await req.json();

    const existing = await prisma.product.findFirst({ where: { id, deletedAt: null } });
    if (!existing) {
      return NextResponse.json({ error: "Product not found." }, { status: 404 });
    }

    const updateData: Prisma.ProductUpdateInput = {};
    if (body.title !== undefined) {
      if (!String(body.title).trim()) {
        return NextResponse.json({ error: "Product title cannot be empty." }, { status: 400 });
      }
      updateData.title = String(body.title).trim();
    }
    if (body.description !== undefined) {
      if (!String(body.description).trim()) {
        return NextResponse.json({ error: "Description cannot be empty." }, { status: 400 });
      }
      updateData.description = String(body.description).trim();
    }
    if (body.price !== undefined) {
      const numericPrice = Number(body.price);
      if (!Number.isFinite(numericPrice) || numericPrice <= 0) {
        return NextResponse.json({ error: "Price must be greater than 0." }, { status: 400 });
      }
      updateData.price = Number(numericPrice.toFixed(2));
    }
    if (body.features !== undefined) {
      updateData.features = Array.isArray(body.features)
        ? body.features.map((f: unknown) => String(f).trim()).filter(Boolean)
        : [];
    }
    if (body.badge !== undefined) updateData.badge = String(body.badge).trim();
    if (body.category !== undefined) updateData.category = String(body.category).trim() || "Hardware";
    if (body.images !== undefined || body.imageUrl !== undefined) {
      const { images, error: imageError } = normalizeProductImages(
        body.images,
        body.imageUrl
      );
      if (imageError) {
        return NextResponse.json({ error: imageError }, { status: 400 });
      }
      updateData.images = images;
      updateData.imageUrl = images[0] ?? "";
    }
    if (body.inStock !== undefined) updateData.inStock = Boolean(body.inStock);

    const updated = await prisma.product.update({
      where: { id },
      data: updateData,
    });

    const changes = buildAuditChanges(
      existing as unknown as Record<string, unknown>,
      updated as unknown as Record<string, unknown>,
      ["title", "description", "price", "category", "badge", "inStock", "features", "images"]
    );

    await recordActivity({
      req,
      actor: toAuditActor(auth.session),
      action: "product.updated",
      category: "product",
      entityType: "Product",
      entityId: updated.id,
      entityLabel: updated.title,
      summary: `${auth.session.name} updated product "${updated.title}".`,
      metadata: { changes },
      notification: {
        type: "info",
        title: "Product Updated",
        message: `"${updated.title}" was updated by ${auth.session.name}.`,
        href: `/admin/products?open=${encodeURIComponent(updated.id)}`,
        requiredPermission: PERMISSIONS.PRODUCTS_READ,
      },
    });

    return NextResponse.json({
      success: true,
      product: formatProductRecord(updated),
    });
  } catch (error: unknown) {
    console.error("[Product PUT Error]", error);
    return NextResponse.json(
      { error: getErrorMessage(error, "Failed to update product.") },
      { status: 500 }
    );
  }
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await requirePermission(PERMISSIONS.PRODUCTS_DELETE);
    if (auth.errorResponse) return auth.errorResponse;

    const { id } = await params;
    const existing = await prisma.product.findFirst({ where: { id, deletedAt: null } });
    if (!existing) {
      return NextResponse.json({ error: "Product not found." }, { status: 404 });
    }

    await prisma.product.update({
      where: { id: existing.id },
      data: {
        deletedAt: new Date(),
        slug: buildSoftDeletedKey(existing.slug, existing.id),
      },
    });

    await recordActivity({
      req,
      actor: toAuditActor(auth.session),
      action: "product.deleted",
      category: "product",
      entityType: "Product",
      entityId: existing.id,
      entityLabel: existing.title,
      status: "warning",
      summary: `${auth.session.name} deleted product "${existing.title}".`,
      metadata: {
        title: existing.title,
        category: existing.category,
        price: existing.price,
      },
      notification: {
        type: "warning",
        title: "Product Deleted",
        message: `"${existing.title}" was deleted by ${auth.session.name}.`,
        href: "/admin/products",
        requiredPermission: PERMISSIONS.PRODUCTS_READ,
      },
    });

    return NextResponse.json({ success: true, message: "Product deleted." });
  } catch (error: unknown) {
    console.error("[Product DELETE Error]", error);
    return NextResponse.json(
      { error: getErrorMessage(error, "Failed to delete product.") },
      { status: 500 }
    );
  }
}
