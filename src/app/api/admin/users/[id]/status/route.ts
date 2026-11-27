import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/api-utils";
import { getErrorMessage } from "@/lib/utils";

/** Toggle or explicitly set a customer's active/inactive status. */
export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await requireAdmin();
    if (auth.errorResponse) return auth.errorResponse;

    const { id } = await context.params;
    const trimmedId = id.trim();
    if (!trimmedId) {
      return NextResponse.json(
        { error: "Customer ID is required." },
        { status: 400 }
      );
    }

    let requestedIsActive: boolean | undefined;
    try {
      const body = (await req.json()) as { isActive?: unknown };
      if (typeof body?.isActive === "boolean") {
        requestedIsActive = body.isActive;
      } else if (body && "isActive" in body && body.isActive !== undefined) {
        return NextResponse.json(
          { error: "isActive must be a boolean." },
          { status: 400 }
        );
      }
    } catch {
      // Allow empty body to act as a pure toggle.
    }

    const existing = await prisma.user.findUnique({
      where: { id: trimmedId },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        isActive: true,
      },
    });

    if (!existing) {
      return NextResponse.json(
        { error: "Customer not found." },
        { status: 404 }
      );
    }

    if (existing.role !== "user") {
      return NextResponse.json(
        { error: "Only customer accounts can have their status toggled." },
        { status: 400 }
      );
    }

    const nextIsActive =
      typeof requestedIsActive === "boolean"
        ? requestedIsActive
        : !existing.isActive;

    const updated = await prisma.user.update({
      where: { id: trimmedId },
      data: { isActive: nextIsActive },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        isActive: true,
        createdAt: true,
      },
    });

    return NextResponse.json({
      success: true,
      user: {
        ...updated,
        _id: updated.id,
      },
      message: updated.isActive
        ? `${updated.name} has been activated.`
        : `${updated.name} has been deactivated.`,
    });
  } catch (error: unknown) {
    console.error("[Admin User Status PATCH Error]", error);
    return NextResponse.json(
      { error: getErrorMessage(error, "Failed to update customer status.") },
      { status: 500 }
    );
  }
}

