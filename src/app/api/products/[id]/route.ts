import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { getErrorMessage } from "@/lib/utils";

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const product = await prisma.product.findUnique({
      where: { id },
    });

    if (!product) {
      return NextResponse.json({ error: "Product not found." }, { status: 404 });
    }

    return NextResponse.json({
      success: true,
      product: { ...product, _id: product.id },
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
    const session = await getCurrentUser();
    if (!session || session.role !== "admin") {
      return NextResponse.json({ error: "Admin access required." }, { status: 403 });
    }

    const { id } = await params;
    const body = await req.json();

    const existing = await prisma.product.findUnique({ where: { id } });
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
    if (body.imageUrl !== undefined) updateData.imageUrl = String(body.imageUrl).trim();
    if (body.inStock !== undefined) updateData.inStock = Boolean(body.inStock);

    const updated = await prisma.product.update({
      where: { id },
      data: updateData,
    });

    return NextResponse.json({
      success: true,
      product: { ...updated, _id: updated.id },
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
    const session = await getCurrentUser();
    if (!session || session.role !== "admin") {
      return NextResponse.json({ error: "Admin access required." }, { status: 403 });
    }

    const { id } = await params;
    const existing = await prisma.product.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ error: "Product not found." }, { status: 404 });
    }

    await prisma.product.delete({
      where: { id },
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
