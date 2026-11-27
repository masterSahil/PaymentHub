import { NextRequest, NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import {
  buildPaginationResult,
  parsePaginationParams,
  parseSortKey,
  parseSortOrder,
  requireAdmin,
} from "@/lib/api-utils";
import { getErrorMessage } from "@/lib/utils";

type ProductSortKey = "title" | "category" | "price" | "inStock" | "createdAt";

const PRODUCT_SORT_KEYS = new Set<ProductSortKey>([
  "title",
  "category",
  "price",
  "inStock",
  "createdAt",
]);

export async function GET(req: NextRequest) {
  try {
    const sp = req.nextUrl.searchParams;
    const fetchAll = sp.get("all") === "true";
    const hasPaginationParam = sp.has("page") || sp.has("limit") || fetchAll;

    if (fetchAll) {
      const auth = await requireAdmin();
      if (auth.errorResponse) return auth.errorResponse;
    }

    if (!hasPaginationParam) {
      const products = await prisma.product.findMany({
        orderBy: { createdAt: "desc" },
      });

      const formatted = products.map((p) => ({
        ...p,
        _id: p.id,
      }));

      return NextResponse.json({ success: true, products: formatted });
    }

    const { page, limit } = parsePaginationParams(sp);
    const search = (sp.get("search") || "").trim();
    const category = (sp.get("category") || "").trim();
    const sortBy = parseSortKey(
      sp.get("sortBy"),
      PRODUCT_SORT_KEYS,
      "createdAt"
    );
    const sortOrder = parseSortOrder(sp.get("sortOrder"));

    const conditions: Prisma.ProductWhereInput[] = [];
    if (category && category.toLowerCase() !== "all") {
      conditions.push({ category: { equals: category, mode: "insensitive" } });
    }
    if (search) {
      conditions.push({
        OR: [
          { title: { contains: search, mode: "insensitive" } },
          { category: { contains: search, mode: "insensitive" } },
          { description: { contains: search, mode: "insensitive" } },
          { badge: { contains: search, mode: "insensitive" } },
        ],
      });
    }

    const where: Prisma.ProductWhereInput =
      conditions.length > 0 ? { AND: conditions } : {};

    const totalCount = await prisma.product.count({ where });
    const pagination = buildPaginationResult(page, limit, totalCount);

    const orderBy: Prisma.ProductOrderByWithRelationInput = {
      [sortBy]: sortOrder,
    };

    const products = await prisma.product.findMany({
      where,
      orderBy: [orderBy, { id: "asc" }],
      ...(fetchAll ? {} : { skip: pagination.skip, take: pagination.take }),
    });

    const formatted = products.map((p) => ({
      ...p,
      _id: p.id,
    }));

    return NextResponse.json({
      success: true,
      products: formatted,
      pagination: {
        page: pagination.page,
        limit: pagination.limit,
        totalCount: pagination.totalCount,
        totalPages: pagination.totalPages,
      },
    });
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
    const auth = await requireAdmin();
    if (auth.errorResponse) return auth.errorResponse;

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
