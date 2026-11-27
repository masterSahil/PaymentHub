import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/api-utils";
import { getErrorMessage } from "@/lib/utils";

async function handleBulkDelete(req: NextRequest) {
  try {
    const auth = await requireAdmin();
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

    const result = await prisma.product.deleteMany({
      where: { id: { in: uniqueIds } },
    });

    if (result.count === 0) {
      return NextResponse.json(
        { error: "No matching products found to delete." },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      deletedCount: result.count,
      deletedIds: uniqueIds,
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

