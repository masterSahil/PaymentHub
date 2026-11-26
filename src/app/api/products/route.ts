import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { getErrorMessage } from "@/lib/utils";

export async function GET() {
  try {
    const products = await prisma.product.findMany({
      orderBy: { createdAt: "desc" },
    });

    const formatted = products.map((p: Record<string, unknown> & { id: string }) => ({
      ...p,
      _id: p.id,
    }));

    return NextResponse.json({ success: true, products: formatted });
  } catch (error: unknown) {
    console.error("[Products GET Error]", error);
    return NextResponse.json(
      { error: getErrorMessage(error, "Failed to load products.") },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = await getCurrentUser();
    if (!session || session.role !== "admin") {
      return NextResponse.json({ error: "Admin access required." }, { status: 403 });
    }

    const body = await req.json();
    const { title, description, price, features, badge, category, imageUrl, inStock } = body;

    const numericPrice = Number(price);
    if (!title?.trim() || !description?.trim() || !Number.isFinite(numericPrice) || numericPrice <= 0) {
      return NextResponse.json(
        { error: "Valid title, description, and price greater than 0 are required." },
        { status: 400 }
      );
    }

    const slug =
      title
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/(^-|-$)+/g, "") + `-${Date.now().toString().slice(-4)}`;

    const cleanFeatures = Array.isArray(features)
      ? features.map((f: unknown) => String(f).trim()).filter(Boolean)
      : [];

    const newProduct = await prisma.product.create({
      data: {
        title: title.trim(),
        slug,
        description: description.trim(),
        features: cleanFeatures,
        price: Number(numericPrice.toFixed(2)),
        currency: "INR",
        badge: typeof badge === "string" ? badge.trim() : "",
        category: typeof category === "string" && category.trim() ? category.trim() : "Hardware",
        imageUrl: typeof imageUrl === "string" ? imageUrl.trim() : "",
        inStock: inStock !== undefined ? Boolean(inStock) : true,
      },
    });

    return NextResponse.json({
      success: true,
      product: { ...newProduct, _id: newProduct.id },
    });
  } catch (error: unknown) {
    console.error("[Products POST Error]", error);
    return NextResponse.json(
      { error: getErrorMessage(error, "Failed to create product.") },
      { status: 500 }
    );
  }
}
