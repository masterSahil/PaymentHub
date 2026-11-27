"use client";

import React, { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import type { ColumnDef } from "@tanstack/react-table";
import { Plus, Edit2, Trash2, Loader2, Package } from "lucide-react";
import { TableSkeleton } from "@/components/Skeletons";
import AdminDataTable, {
  type AdminColumnMeta,
} from "@/components/ui/AdminDataTable";
import ActionMenu from "@/components/ui/ActionMenu";
import Checkbox from "@/components/ui/Checkbox";
import SearchInput from "@/components/ui/SearchInput";
import FilterSelect from "@/components/ui/FilterSelect";
import SlideOverDrawer from "@/components/ui/SlideOverDrawer";
import ConfirmDialog from "@/components/ui/ConfirmDialog";
import { BooleanStatusBadge } from "@/components/ui/StatusBadge";
import {
  FormAlert,
  FormField,
  getInputClassName,
} from "@/components/ui/FormField";
import ExportCsvButton from "@/components/ui/ExportCsvButton";
import type { ProductItem } from "@/components/ProductCard";
import { useAdminTableState } from "@/hooks/useAdminTableState";
import { PRODUCT_CATEGORIES } from "@/lib/constants";
import { downloadCsvFile } from "@/lib/csv";
import { formatINR, formatShortDate, getErrorMessage } from "@/lib/utils";

export const dynamic = "force-dynamic";

type AdminProductRow = ProductItem & { createdAt?: string };

interface ProductFormState {
  title: string;
  category: string;
  price: string;
  badge: string;
  imageUrl: string;
  description: string;
  featuresText: string;
  inStock: boolean;
}

const EMPTY_FORM: ProductFormState = {
  title: "",
  category: "Hardware",
  price: "",
  badge: "",
  imageUrl: "",
  description: "",
  featuresText: "",
  inStock: true,
};

const CATEGORY_TABS = ["All", ...PRODUCT_CATEGORIES];
const VALID_PRODUCT_SORTS = new Set([
  "title",
  "category",
  "price",
  "inStock",
  "createdAt",
]);

async function fetchAdminProductsData(
  page: number,
  limit: number,
  search: string,
  category: string,
  sortBy: string,
  sortOrder: "asc" | "desc",
  all = false
) {
  const params = new URLSearchParams({
    sortBy,
    sortOrder,
  });
  if (all) {
    params.set("all", "true");
  } else {
    params.set("page", String(page));
    params.set("limit", String(limit));
  }
  if (search) params.set("search", search);
  if (category && category !== "All") params.set("category", category);

  const res = await fetch(`/api/products?${params.toString()}`, {
    cache: "no-store",
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || "Failed to load products.");
  }
  return data;
}

function AdminProductsContent() {
  const searchParams = useSearchParams();
  const rawCategory = searchParams.get("category") || "All";
  const initialCategory = CATEGORY_TABS.includes(rawCategory)
    ? rawCategory
    : "All";

  const [categoryFilter, setCategoryFilter] = useState(initialCategory);

  const extraParams = useMemo(
    () => (categoryFilter !== "All" ? { category: categoryFilter } : undefined),
    [categoryFilter]
  );

  const {
    page,
    setPage,
    limit,
    search,
    setSearch,
    debouncedSearch,
    sorting,
    sortBy,
    sortOrder,
    pagination,
    applyPagination,
    loading,
    setLoading,
    onSortingChange,
    onPageChange,
    onLimitChange,
  } = useAdminTableState({
    validSortKeys: VALID_PRODUCT_SORTS,
    extraParams,
  });

  const [products, setProducts] = useState<AdminProductRow[]>([]);

  // Drawer state
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<AdminProductRow | null>(
    null
  );
  const [form, setForm] = useState<ProductFormState>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<{
    title?: string;
    price?: string;
    imageUrl?: string;
    description?: string;
  }>({});
  const [formError, setFormError] = useState<string | null>(null);

  // Selection & bulk/single delete confirmation state
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [deleteRequest, setDeleteRequest] = useState<{
    ids: string[];
    title?: string;
  } | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [pageError, setPageError] = useState<string | null>(null);

  const loadProducts = useCallback(async () => {
    try {
      const data = await fetchAdminProductsData(
        page,
        limit,
        debouncedSearch,
        categoryFilter,
        sortBy,
        sortOrder
      );
      if (Array.isArray(data.products)) setProducts(data.products);
      if (data.pagination) applyPagination(data.pagination);
    } catch (err: unknown) {
      setPageError(getErrorMessage(err, "Failed to load products."));
    } finally {
      setLoading(false);
    }
  }, [
    page,
    limit,
    debouncedSearch,
    categoryFilter,
    sortBy,
    sortOrder,
    applyPagination,
    setLoading,
  ]);

  useEffect(() => {
    let cancelled = false;
    fetchAdminProductsData(
      page,
      limit,
      debouncedSearch,
      categoryFilter,
      sortBy,
      sortOrder
    )
      .then((data) => {
        if (cancelled) return;
        if (Array.isArray(data.products)) setProducts(data.products);
        if (data.pagination) applyPagination(data.pagination);
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setPageError(getErrorMessage(err, "Failed to load products."));
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [
    page,
    limit,
    debouncedSearch,
    categoryFilter,
    sortBy,
    sortOrder,
    applyPagination,
    setLoading,
  ]);

  const openCreateDrawer = () => {
    setEditingProduct(null);
    setForm(EMPTY_FORM);
    setFieldErrors({});
    setFormError(null);
    setDrawerOpen(true);
  };

  const openEditDrawer = useCallback((product: AdminProductRow) => {
    setEditingProduct(product);
    setForm({
      title: product.title || "",
      category: product.category || "Hardware",
      price: String(product.price ?? ""),
      badge: product.badge || "",
      imageUrl: product.imageUrl || "",
      description: product.description || "",
      featuresText: Array.isArray(product.features)
        ? product.features.join("\n")
        : "",
      inStock: product.inStock !== undefined ? Boolean(product.inStock) : true,
    });
    setFieldErrors({});
    setFormError(null);
    setDrawerOpen(true);
  }, []);

  const closeDrawer = () => {
    if (saving) return;
    setDrawerOpen(false);
    setEditingProduct(null);
    setFieldErrors({});
    setFormError(null);
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const nextErrors: {
      title?: string;
      price?: string;
      imageUrl?: string;
      description?: string;
    } = {};

    if (form.title.trim().length < 2) {
      nextErrors.title = "Please enter a product title (at least 2 characters).";
    }

    const parsedPrice = Number(form.price);
    if (!form.price.trim() || !Number.isFinite(parsedPrice) || parsedPrice < 1) {
      nextErrors.price = "Please enter a valid price of at least ₹1.00.";
    }

    const trimmedUrl = form.imageUrl.trim();
    if (trimmedUrl && !/^https?:\/\/.+/i.test(trimmedUrl)) {
      nextErrors.imageUrl = "Image URL must start with http:// or https://.";
    }

    if (form.description.trim().length < 5) {
      nextErrors.description =
        "Please enter a product description (at least 5 characters).";
    }

    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      return;
    }

    setFieldErrors({});
    setSaving(true);

    const features = form.featuresText
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean);

    const payload = {
      title: form.title.trim(),
      category: form.category,
      price: parsedPrice,
      badge: form.badge.trim(),
      imageUrl: form.imageUrl.trim(),
      description: form.description.trim(),
      features,
      inStock: form.inStock,
    };

    try {
      const targetId = editingProduct?.id || editingProduct?._id;
      const endpoint = targetId ? `/api/products/${targetId}` : "/api/products";
      const method = targetId ? "PUT" : "POST";

      const res = await fetch(endpoint, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || "Failed to save product.");
      }

      setLoading(true);
      await loadProducts();
      setDrawerOpen(false);
      setEditingProduct(null);
    } catch (err: unknown) {
      setFormError(getErrorMessage(err, "Something went wrong while saving."));
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteRequest || deleteRequest.ids.length === 0) return;
    setDeleting(true);
    setPageError(null);

    try {
      const targetIds = deleteRequest.ids;
      const res = await fetch("/api/products/bulk-delete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids: targetIds }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || "Failed to delete product(s).");
      }

      const deletedSet = new Set(targetIds);
      setSelectedIds((prev) => prev.filter((id) => !deletedSet.has(id)));
      setDeleteRequest(null);
      setLoading(true);
      await loadProducts();
    } catch (err: unknown) {
      setPageError(getErrorMessage(err, "Failed to delete product(s)."));
      setDeleteRequest(null);
    } finally {
      setDeleting(false);
    }
  };

  const pageProductIds = useMemo(
    () =>
      products
        .map((p) => p.id || p._id || "")
        .filter((id): id is string => Boolean(id)),
    [products]
  );

  const allPageSelected =
    pageProductIds.length > 0 &&
    pageProductIds.every((id) => selectedIds.includes(id));

  const somePageSelected =
    !allPageSelected &&
    pageProductIds.some((id) => selectedIds.includes(id));

  const toggleSelectAllOnPage = useCallback(() => {
    if (allPageSelected) {
      const pageSet = new Set(pageProductIds);
      setSelectedIds((prev) => prev.filter((id) => !pageSet.has(id)));
      return;
    }

    setSelectedIds((prev) => {
      const next = new Set(prev);
      for (const id of pageProductIds) {
        next.add(id);
      }
      return Array.from(next);
    });
  }, [allPageSelected, pageProductIds]);

  const toggleSelectOne = useCallback((id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  }, []);

  const columns = useMemo<ColumnDef<AdminProductRow, unknown>[]>(
    () => [
      {
        id: "select",
        enableSorting: false,
        header: () => (
          <Checkbox
            ariaLabel="Select all products on page"
            checked={allPageSelected}
            indeterminate={somePageSelected}
            disabled={pageProductIds.length === 0}
            onChange={toggleSelectAllOnPage}
          />
        ),
        meta: {
          thClassName: "w-11 !pl-5 !pr-2",
          tdClassName: "w-11 !pl-5 !pr-2",
        } satisfies AdminColumnMeta,
        cell: ({ row }) => {
          const id = row.original.id || row.original._id || "";
          const checked = Boolean(id && selectedIds.includes(id));
          return (
            <Checkbox
              ariaLabel={`Select ${row.original.title}`}
              checked={checked}
              disabled={!id}
              onChange={() => id && toggleSelectOne(id)}
            />
          );
        },
      },
      {
        accessorKey: "title",
        id: "title",
        header: () => <span className="inline-block pl-[50px]">Product</span>,
        meta: {
          thClassName: "w-full !pl-7 !pr-6",
          tdClassName: "w-full !pl-7 !pr-6",
        } satisfies AdminColumnMeta,
        cell: ({ row }) => {
          const product = row.original;
          return (
            <div className="flex items-center gap-2.5 min-w-[240px]">
              <div className="w-10 h-10 rounded-xl bg-slate-50 border border-slate-200/70 flex items-center justify-center p-1 shrink-0 overflow-hidden">
                {product.imageUrl ? (
                  <img
                    src={product.imageUrl}
                    alt={product.title}
                    className="max-h-full max-w-full object-contain"
                  />
                ) : (
                  <span className="text-xs font-bold text-blue-600">
                    {product.title.charAt(0)}
                  </span>
                )}
              </div>
              <div className="min-w-0 flex-1 max-w-xl">
                <div className="font-semibold text-slate-900 truncate">
                  {product.title}
                </div>
                <p className="text-xs text-slate-400 truncate mt-0.5">
                  {product.description}
                </p>
              </div>
            </div>
          );
        },
      },
      {
        accessorKey: "category",
        id: "category",
        header: "Category",
        meta: {
          thClassName: "w-36 !px-5 whitespace-nowrap",
          tdClassName: "w-36 !px-5 whitespace-nowrap",
        } satisfies AdminColumnMeta,
        cell: ({ row }) => (
          <span className="px-2.5 py-0.5 rounded-lg bg-slate-100 text-slate-700 border border-slate-200/70 text-xs font-semibold uppercase tracking-wide">
            {row.original.category}
          </span>
        ),
      },
      {
        accessorKey: "price",
        id: "price",
        header: "Price",
        meta: {
          thClassName: "w-32 !px-5 whitespace-nowrap",
          tdClassName: "w-32 !px-5 whitespace-nowrap",
        } satisfies AdminColumnMeta,
        cell: ({ row }) => (
          <span className="font-bold text-slate-900 tabular-nums">
            {formatINR(Number(row.original.price))}
          </span>
        ),
      },
      {
        accessorKey: "inStock",
        id: "inStock",
        header: "Status",
        meta: {
          thClassName: "w-32 !px-5 whitespace-nowrap",
          tdClassName: "w-32 !px-5 whitespace-nowrap",
        } satisfies AdminColumnMeta,
        cell: ({ row }) => (
          <BooleanStatusBadge
            active={Boolean(row.original.inStock)}
            activeLabel="Active"
            inactiveLabel="Out of Stock"
          />
        ),
      },
      {
        accessorKey: "createdAt",
        id: "createdAt",
        header: "Added",
        meta: {
          thClassName: "w-36 !px-5 whitespace-nowrap",
          tdClassName: "w-36 !px-5 whitespace-nowrap",
        } satisfies AdminColumnMeta,
        cell: ({ row }) => (
          <span className="text-slate-500 whitespace-nowrap">
            {row.original.createdAt
              ? formatShortDate(row.original.createdAt, "en-US")
              : "—"}
          </span>
        ),
      },
      {
        id: "actions",
        header: "Actions",
        enableSorting: false,
        meta: {
          align: "right",
          thClassName: "w-20 !pl-4 !pr-5 whitespace-nowrap",
          tdClassName: "w-20 !pl-4 !pr-5 whitespace-nowrap",
        } satisfies AdminColumnMeta,
        cell: ({ row }) => {
          const product = row.original;
          return (
            <ActionMenu
              ariaLabel={`Actions for ${product.title}`}
              items={[
                {
                  label: "Edit Product",
                  onClick: () => openEditDrawer(product),
                  icon: <Edit2 className="w-3.5 h-3.5 text-slate-500" />,
                },
                {
                  label: "Delete Product",
                  onClick: () => {
                    const targetId = product.id || product._id;
                    if (!targetId) return;
                    setDeleteRequest({
                      ids: [targetId],
                      title: product.title,
                    });
                  },
                  icon: <Trash2 className="w-3.5 h-3.5" />,
                  variant: "danger",
                },
              ]}
            />
          );
        },
      },
    ],
    [
      allPageSelected,
      somePageSelected,
      pageProductIds.length,
      selectedIds,
      toggleSelectAllOnPage,
      toggleSelectOne,
      openEditDrawer,
    ]
  );

  const handleExportCsv = useCallback(async () => {
    const data = await fetchAdminProductsData(
      page,
      limit,
      debouncedSearch,
      categoryFilter,
      sortBy,
      sortOrder,
      true
    );
    const rows: AdminProductRow[] = Array.isArray(data.products)
      ? data.products
      : [];
    downloadCsvFile("products", rows, [
      { header: "Product ID", accessor: (row) => row.id || row._id || "" },
      { header: "Title", accessor: (row) => row.title },
      { header: "Category", accessor: (row) => row.category },
      {
        header: "Price (INR)",
        accessor: (row) => Number(row.price).toFixed(2),
      },
      {
        header: "Status",
        accessor: (row) => (row.inStock ? "Active" : "Out of Stock"),
      },
      { header: "Badge", accessor: (row) => row.badge || "" },
      { header: "Description", accessor: (row) => row.description },
      {
        header: "Added Date",
        accessor: (row) =>
          row.createdAt ? formatShortDate(row.createdAt, "en-US") : "",
      },
    ]);
  }, [page, limit, debouncedSearch, categoryFilter, sortBy, sortOrder]);

  return (
    <div className="space-y-6 w-full">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-[28px] font-bold text-slate-900 tracking-tight">
            Product Management
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Create, edit, and manage your live product catalog
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 self-start sm:self-auto">
          <button
            type="button"
            onClick={openCreateDrawer}
            className="px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold flex items-center gap-1.5 shadow-xs transition-colors shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Add New Product</span>
          </button>

          <ExportCsvButton
            onExport={handleExportCsv}
            disabled={loading || pagination.totalCount === 0}
            onError={(msg) => setPageError(msg)}
          />
        </div>
      </div>

      {pageError && (
        <FormAlert
          type="error"
          message={pageError}
          onDismiss={() => setPageError(null)}
        />
      )}

      {/* Products Data Table */}
      <AdminDataTable
        data={products}
        columns={columns}
        getRowId={(row) => row.id || row._id || row.title}
        loading={loading}
        skeletonRows={6}
        skeletonCols={7}
        manualSorting
        sorting={sorting}
        onSortingChange={onSortingChange}
        toolbar={
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-2.5">
              <SearchInput
                value={search}
                onChange={setSearch}
                placeholder="Search products..."
                ariaLabel="Search products"
              />

              <FilterSelect
                ariaLabel="Filter by category"
                value={categoryFilter}
                onChange={(next) => {
                  if (next !== categoryFilter) {
                    setLoading(true);
                    setPage(1);
                    setCategoryFilter(next);
                  }
                }}
                options={CATEGORY_TABS.map((cat) => ({
                  value: cat,
                  label: cat === "All" ? "All Categories" : cat,
                }))}
              />
            </div>

            {selectedIds.length > 0 && (
              <div className="flex items-center gap-2.5">
                <span className="text-sm font-medium text-slate-600">
                  {selectedIds.length} selected
                </span>
                <button
                  type="button"
                  onClick={() => setSelectedIds([])}
                  className="px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-sm font-medium text-slate-600 cursor-pointer transition-colors"
                >
                  Clear
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setDeleteRequest({
                      ids: selectedIds,
                      title:
                        selectedIds.length === 1
                          ? products.find(
                              (p) => (p.id || p._id) === selectedIds[0]
                            )?.title
                          : undefined,
                    })
                  }
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-sm font-semibold text-white cursor-pointer transition-colors shadow-xs"
                >
                  <Trash2 className="w-4 h-4" />
                  <span>Delete Selected</span>
                </button>
              </div>
            )}
          </div>
        }
        pagination={{
          page: pagination.page,
          limit: pagination.limit,
          totalCount: pagination.totalCount,
          totalPages: pagination.totalPages,
          itemLabel: "products",
          onPageChange,
          onLimitChange,
        }}
        emptyIcon={<Package className="w-5 h-5" />}
        emptyTitle="No products found"
        emptyDescription='No catalog items matched your search or category filter. Click "Add New Product" to create one.'
      />

      {/* Slide-Over Drawer for Create / Edit Product */}
      <SlideOverDrawer
        isOpen={drawerOpen}
        onClose={closeDrawer}
        title={editingProduct ? "Edit Product" : "Add New Product"}
        subtitle={
          editingProduct
            ? "Update product details in PostgreSQL catalog"
            : "Create a new product in PostgreSQL catalog"
        }
        icon={<Package className="w-4 h-4" />}
        maxWidth="lg"
        disabledClose={saving}
      >
        <form
          noValidate
          onSubmit={handleSaveProduct}
          className="p-6 space-y-4 text-xs"
        >
          {formError && <FormAlert message={formError} />}

          <FormField
            label="Product Title"
            requiredMark
            error={fieldErrors.title}
          >
            <input
              type="text"
              value={form.title}
              onChange={(e) => {
                setForm({ ...form, title: e.target.value });
                if (fieldErrors.title) {
                  setFieldErrors((prev) => ({ ...prev, title: undefined }));
                }
              }}
              placeholder="e.g. ApexKey Studio Mechanical Keyboard"
              className={getInputClassName(Boolean(fieldErrors.title))}
            />
          </FormField>

          <div className="grid grid-cols-2 gap-4">
            <FormField label="Category" requiredMark>
              <FilterSelect
                ariaLabel="Product category"
                value={form.category}
                fullWidth
                onChange={(next) => setForm({ ...form, category: next })}
                options={PRODUCT_CATEGORIES.map((cat) => ({
                  value: cat,
                  label: cat,
                }))}
              />
            </FormField>

            <FormField
              label="Price (INR ₹)"
              requiredMark
              error={fieldErrors.price}
            >
              <input
                type="number"
                step="0.01"
                value={form.price}
                onChange={(e) => {
                  setForm({ ...form, price: e.target.value });
                  if (fieldErrors.price) {
                    setFieldErrors((prev) => ({ ...prev, price: undefined }));
                  }
                }}
                placeholder="499.00"
                className={getInputClassName(Boolean(fieldErrors.price))}
              />
            </FormField>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <FormField label="Badge (Optional)">
              <input
                type="text"
                value={form.badge}
                onChange={(e) => setForm({ ...form, badge: e.target.value })}
                placeholder="e.g. Bestseller"
                className={getInputClassName(false)}
              />
            </FormField>

            <div className="flex items-end pb-2">
              <label className="flex items-center gap-2.5 cursor-pointer select-none">
                <Checkbox
                  ariaLabel="Available in Stock"
                  checked={form.inStock}
                  onChange={(checked) => setForm({ ...form, inStock: checked })}
                />
                <span className="font-semibold text-slate-800">
                  Available in Stock
                </span>
              </label>
            </div>
          </div>

          <FormField label="Image URL" error={fieldErrors.imageUrl}>
            <input
              type="text"
              value={form.imageUrl}
              onChange={(e) => {
                setForm({ ...form, imageUrl: e.target.value });
                if (fieldErrors.imageUrl) {
                  setFieldErrors((prev) => ({ ...prev, imageUrl: undefined }));
                }
              }}
              placeholder="https://images.unsplash.com/..."
              className={getInputClassName(Boolean(fieldErrors.imageUrl))}
            />
            {form.imageUrl && (
              <div className="mt-2 h-24 w-full rounded-xl border border-slate-200 bg-slate-50 flex items-center justify-center p-2">
                <img
                  src={form.imageUrl}
                  alt="Preview"
                  className="max-h-full max-w-full object-contain"
                />
              </div>
            )}
          </FormField>

          <FormField
            label="Description"
            requiredMark
            error={fieldErrors.description}
          >
            <textarea
              rows={3}
              value={form.description}
              onChange={(e) => {
                setForm({ ...form, description: e.target.value });
                if (fieldErrors.description) {
                  setFieldErrors((prev) => ({
                    ...prev,
                    description: undefined,
                  }));
                }
              }}
              placeholder="Product overview and technical specs..."
              className={getInputClassName(Boolean(fieldErrors.description))}
            />
          </FormField>

          <FormField label="Key Features (One per line)">
            <textarea
              rows={3}
              value={form.featuresText}
              onChange={(e) =>
                setForm({ ...form, featuresText: e.target.value })
              }
              placeholder={"Gasket mounted CNC aluminum\nTriple connectivity"}
              className={getInputClassName(false)}
            />
          </FormField>

          <div className="pt-4 border-t border-slate-200 flex items-center justify-end gap-3 text-sm">
            <button
              type="button"
              onClick={closeDrawer}
              disabled={saving}
              className="px-4 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-semibold cursor-pointer disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold flex items-center gap-2 cursor-pointer disabled:opacity-60"
            >
              {saving && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>{editingProduct ? "Save Changes" : "Create Product"}</span>
            </button>
          </div>
        </form>
      </SlideOverDrawer>

      {/* Delete Confirmation Modal */}
      <ConfirmDialog
        isOpen={Boolean(deleteRequest)}
        title={
          deleteRequest && deleteRequest.ids.length > 1
            ? `Delete ${deleteRequest.ids.length} Products?`
            : "Delete Product?"
        }
        description={
          deleteRequest && deleteRequest.ids.length > 1
            ? `This will permanently remove ${deleteRequest.ids.length} selected products from the catalog.`
            : `This will remove "${deleteRequest?.title || "this product"}" from the store.`
        }
        confirmLabel={
          deleteRequest && deleteRequest.ids.length > 1
            ? `Delete ${deleteRequest.ids.length}`
            : "Delete"
        }
        loading={deleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteRequest(null)}
      />
    </div>
  );
}

export default function AdminProductsPage() {
  return (
    <Suspense
      fallback={
        <div className="bg-white rounded-2xl border border-slate-200/90 p-5">
          <TableSkeleton rows={6} cols={7} />
        </div>
      }
    >
      <AdminProductsContent />
    </Suspense>
  );
}
