import crypto from "crypto";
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
  formatProductRecord,
  normalizeProductImages,
} from "@/lib/product-images";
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
      const auth = await requirePermission(PERMISSIONS.PRODUCTS_READ);
      if (auth.errorResponse) return auth.errorResponse;
    }

    if (!hasPaginationParam) {
      const products = await prisma.product.findMany({
        where: { deletedAt: null },
        orderBy: { createdAt: "desc" },
      });

      const formatted = products.map((p) => formatProductRecord(p));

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
    const dateFilter = parseDateRangeFilter(sp);

    const conditions: Prisma.ProductWhereInput[] = [{ deletedAt: null }];
    if (category && category.toLowerCase() !== "all") {
      conditions.push({ category: { equals: category, mode: "insensitive" } });
    }
    if (dateFilter) {
      conditions.push({ createdAt: dateFilter });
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

    const formatted = products.map((p) => formatProductRecord(p));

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

const MAX_BULK_PRODUCTS = 100;

interface RawProductInput {
  title?: unknown;
  description?: unknown;
  price?: unknown;
  features?: unknown;
  badge?: unknown;
  category?: unknown;
  imageUrl?: unknown;
  images?: unknown;
  inStock?: unknown;
}

function buildUniqueProductSlug(title: string): string {
  const baseSlug =
    title
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/(^-|-$)+/g, "") || "product";
  const uniqueSuffix = `${Date.now().toString(36)}-${crypto
    .randomBytes(3)
    .toString("hex")}`;
  return `${baseSlug}-${uniqueSuffix}`;
}

function parseBooleanInput(val: unknown, fallback = true): boolean {
  if (typeof val === "boolean") return val;
  if (typeof val === "string") {
    const normalized = val.trim().toLowerCase();
    if (normalized === "false" || normalized === "0" || normalized === "no") {
      return false;
    }
    if (normalized === "true" || normalized === "1" || normalized === "yes") {
      return true;
    }
  }
  if (typeof val === "number") return val !== 0;
  return val !== undefined && val !== null ? Boolean(val) : fallback;
}

function validateAndNormalizeProductInput(
  raw: RawProductInput,
  index: number,
  total: number
): { data?: Prisma.ProductCreateManyInput; error?: string } {
  const title = typeof raw.title === "string" ? raw.title.trim() : "";
  const description =
    typeof raw.description === "string" ? raw.description.trim() : "";
  const numericPrice = Number(raw.price);
  const labelPrefix =
    total > 1
      ? `Product #${index + 1}${title ? ` ("${title}")` : ""}: `
      : "";

  if (!title || !description || !Number.isFinite(numericPrice) || numericPrice <= 0) {
    return {
      error: `${labelPrefix}Valid title, description, and price greater than 0 are required.`,
    };
  }

  const { images, error: imageError } = normalizeProductImages(
    raw.images,
    raw.imageUrl
  );
  if (imageError) {
    return {
      error: `${labelPrefix}${imageError}`,
    };
  }

  const cleanFeatures = Array.isArray(raw.features)
    ? raw.features.map((f: unknown) => String(f).trim()).filter(Boolean)
    : [];

  return {
    data: {
      title,
      slug: buildUniqueProductSlug(title),
      description,
      features: cleanFeatures,
      price: Number(numericPrice.toFixed(2)),
      currency: "INR",
      badge: typeof raw.badge === "string" ? raw.badge.trim() : "",
      category:
        typeof raw.category === "string" && raw.category.trim()
          ? raw.category.trim()
          : "Hardware",
      imageUrl: images[0] ?? "",
      images,
      inStock: parseBooleanInput(raw.inStock, true),
    },
  };
}

export async function POST(req: NextRequest) {
  try {
    const auth = await requirePermission(PERMISSIONS.PRODUCTS_CREATE);
    if (auth.errorResponse) return auth.errorResponse;

    const body: unknown = await req.json();
    let rawItems: RawProductInput[];

    if (Array.isArray(body)) {
      rawItems = body as RawProductInput[];
    } else if (
      body &&
      typeof body === "object" &&
      "products" in body &&
      Array.isArray((body as { products?: unknown }).products)
    ) {
      rawItems = (body as { products: RawProductInput[] }).products;
    } else if (body && typeof body === "object") {
      rawItems = [body as RawProductInput];
    } else {
      return NextResponse.json(
        { error: "Invalid request payload." },
        { status: 400 }
      );
    }

    if (rawItems.length === 0) {
      return NextResponse.json(
        { error: "At least one product is required." },
        { status: 400 }
      );
    }

    if (rawItems.length > MAX_BULK_PRODUCTS) {
      return NextResponse.json(
        {
          error: `Maximum ${MAX_BULK_PRODUCTS} products can be uploaded per batch.`,
        },
        { status: 400 }
      );
    }

    const preparedData: Prisma.ProductCreateManyInput[] = [];
    for (let i = 0; i < rawItems.length; i++) {
      const item = rawItems[i];
      if (!item || typeof item !== "object") {
        return NextResponse.json(
          { error: `Product #${i + 1}: Invalid product entry.` },
          { status: 400 }
        );
      }
      const result = validateAndNormalizeProductInput(item, i, rawItems.length);
      if (result.error || !result.data) {
        return NextResponse.json(
          { error: result.error || "Invalid product data." },
          { status: 400 }
        );
      }
      preparedData.push(result.data);
    }

    if (preparedData.length === 1) {
      const newProduct = await prisma.product.create({
        data: preparedData[0],
      });
      const formatted = formatProductRecord(newProduct);

      await recordActivity({
        req,
        actor: toAuditActor(auth.session),
        action: "product.created",
        category: "product",
        entityType: "Product",
        entityId: newProduct.id,
        entityLabel: newProduct.title,
        summary: `${auth.session.name} created product "${newProduct.title}" (₹${newProduct.price}).`,
        metadata: {
          title: newProduct.title,
          category: newProduct.category,
          price: newProduct.price,
          inStock: newProduct.inStock,
        },
        notification: {
          type: "success",
          title: "New Product Added",
          message: `"${newProduct.title}" (${newProduct.category}) added by ${auth.session.name}.`,
          href: `/admin/products?open=${encodeURIComponent(newProduct.id)}`,
          requiredPermission: PERMISSIONS.PRODUCTS_READ,
        },
      });

      return NextResponse.json({
        success: true,
        count: 1,
        product: formatted,
        products: [formatted],
      });
    }

    const createdProducts = await prisma.$transaction((tx) =>
      tx.product.createManyAndReturn({
        data: preparedData,
      })
    );

    const formattedProducts = createdProducts.map((p) => formatProductRecord(p));

    await recordActivity({
      req,
      actor: toAuditActor(auth.session),
      action: "product.bulk_created",
      category: "product",
      entityType: "Product",
      entityLabel: `${formattedProducts.length} products`,
      summary: `${auth.session.name} bulk-created ${formattedProducts.length} products.`,
      metadata: {
        count: formattedProducts.length,
        titles: createdProducts.slice(0, 10).map((p) => p.title),
      },
      notification: {
        type: "success",
        title: "Bulk Products Added",
        message: `${formattedProducts.length} new products added by ${auth.session.name}.`,
        href: "/admin/products",
        requiredPermission: PERMISSIONS.PRODUCTS_READ,
      },
    });

    return NextResponse.json({
      success: true,
      count: formattedProducts.length,
      products: formattedProducts,
      message: `${formattedProducts.length} products created.`,
    });
  } catch (error: unknown) {
    console.error("[Products POST Error]", error);
    return NextResponse.json(
      { error: getErrorMessage(error, "Failed to create product.") },
      { status: 500 }
    );
  }
}
