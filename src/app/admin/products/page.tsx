"use client";

import React, { useEffect, useState } from "react";
import { Search, Plus, Edit2, Trash2, Loader2, Package, AlertTriangle } from "lucide-react";
import { ProductGridSkeleton } from "@/components/Skeletons";
import SlideOverDrawer from "@/components/ui/SlideOverDrawer";
import { FormAlert, FormField, getInputClassName } from "@/components/ui/FormField";
import type { ProductItem } from "@/components/ProductCard";
import { getErrorMessage } from "@/lib/utils";

export const dynamic = "force-dynamic";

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

const CATEGORIES = ["Hardware", "Software", "Furniture", "Accessories"];

export default function AdminProductsPage() {
  const [products, setProducts] = useState<ProductItem[]>([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);

  // Drawer state (null = closed, "create" = new product, object = edit product)
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<ProductItem | null>(null);
  const [form, setForm] = useState<ProductFormState>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<{
    title?: string;
    price?: string;
    imageUrl?: string;
    description?: string;
  }>({});
  const [formError, setFormError] = useState<string | null>(null);

  // Delete confirmation modal state
  const [deletingProduct, setDeletingProduct] = useState<ProductItem | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [pageError, setPageError] = useState<string | null>(null);

  const loadProducts = async () => {
    try {
      const res = await fetch("/api/products");
      const data = await res.json();
      if (Array.isArray(data.products)) {
        setProducts(data.products);
      }
    } catch (err) {
      console.error("[Admin Products Fetch Error]", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    fetch("/api/products")
      .then((res) => res.json())
      .then((data) => {
        if (active && Array.isArray(data.products)) {
          setProducts(data.products);
        }
      })
      .catch((err) => console.error("[Admin Products Fetch Error]", err))
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const openCreateDrawer = () => {
    setEditingProduct(null);
    setForm(EMPTY_FORM);
    setFormError(null);
    setDrawerOpen(true);
  };

  const openEditDrawer = (product: ProductItem) => {
    setEditingProduct(product);
    setForm({
      title: product.title || "",
      category: product.category || "Hardware",
      price: String(product.price ?? ""),
      badge: product.badge || "",
      imageUrl: product.imageUrl || "",
      description: product.description || "",
      featuresText: Array.isArray(product.features) ? product.features.join("\n") : "",
      inStock: product.inStock !== undefined ? Boolean(product.inStock) : true,
    });
    setFieldErrors({});
    setFormError(null);
    setDrawerOpen(true);
  };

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
      nextErrors.description = "Please enter a product description (at least 5 characters).";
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
    if (!deletingProduct) return;
    setDeleting(true);
    setPageError(null);

    try {
      const targetId = deletingProduct.id || deletingProduct._id;
      const res = await fetch(`/api/products/${targetId}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || "Failed to delete product.");
      }

      setProducts((prev) => prev.filter((p) => (p.id || p._id) !== targetId));
      setDeletingProduct(null);
    } catch (err: unknown) {
      setPageError(getErrorMessage(err, "Failed to delete product."));
      setDeletingProduct(null);
    } finally {
      setDeleting(false);
    }
  };

  const filteredProducts = products.filter(
    (p) =>
      p.title?.toLowerCase().includes(search.toLowerCase()) ||
      p.category?.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="space-y-6 max-w-7xl">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-black text-slate-900 tracking-tight">
            Product Management
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Create, edit, and manage your live product catalog
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className="relative w-64">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search products..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 bg-white text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 shadow-2xs"
            />
          </div>

          <button
            type="button"
            onClick={openCreateDrawer}
            className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold flex items-center gap-1.5 shadow-xs transition-colors shrink-0 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add New Product</span>
          </button>
        </div>
      </div>

      {pageError && (
        <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs">
          {pageError}
        </div>
      )}

      {/* Grid of Product Cards */}
      {loading ? (
        <ProductGridSkeleton count={6} />
      ) : filteredProducts.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center text-xs text-slate-400">
          No products found. Click &quot;Add New Product&quot; to create one.
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredProducts.map((product) => (
            <div
              key={product.id || product._id}
              className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-2xs flex flex-col justify-between space-y-4 hover:shadow-xs transition-shadow"
            >
              <div className="h-40 w-full rounded-xl bg-slate-50 border border-slate-100 flex items-center justify-center p-3 relative">
                {product.imageUrl ? (
                  <img
                    src={product.imageUrl}
                    alt={product.title}
                    className="max-h-full max-w-full object-contain"
                  />
                ) : (
                  <div className="w-12 h-12 rounded-xl bg-blue-50 text-blue-600 font-bold text-lg flex items-center justify-center">
                    {product.title.charAt(0)}
                  </div>
                )}
                {product.badge && (
                  <span className="absolute top-2.5 left-2.5 px-2 py-0.5 rounded-md text-[10px] font-bold bg-blue-50 text-blue-700 border border-blue-200">
                    {product.badge}
                  </span>
                )}
              </div>

              <div className="space-y-1">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                  {product.category}
                </div>
                <h3 className="font-bold text-slate-900 text-sm line-clamp-1">
                  {product.title}
                </h3>
                <p className="text-slate-500 text-xs line-clamp-2">
                  {product.description}
                </p>
              </div>

              <div className="font-extrabold text-slate-900 text-sm">
                ₹{Number(product.price).toLocaleString("en-IN", { minimumFractionDigits: 2 })}
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-between">
                <span
                  className={`px-2 py-0.5 rounded text-[10px] font-bold border ${
                    product.inStock
                      ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                      : "bg-rose-50 text-rose-700 border-rose-200"
                  }`}
                >
                  {product.inStock ? "Active" : "Out of Stock"}
                </span>

                <div className="flex items-center gap-1.5 text-slate-400">
                  <button
                    type="button"
                    onClick={() => openEditDrawer(product)}
                    className="p-1.5 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors cursor-pointer"
                    title="Edit product"
                  >
                    <Edit2 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeletingProduct(product)}
                    className="p-1.5 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
                    title="Delete product"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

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
              <select
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
                className={getInputClassName(false)}
              >
                {CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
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
                <input
                  type="checkbox"
                  checked={form.inStock}
                  onChange={(e) =>
                    setForm({ ...form, inStock: e.target.checked })
                  }
                  className="w-4 h-4 rounded accent-blue-600"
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

          <div className="pt-4 border-t border-slate-200 flex items-center justify-end gap-3">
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
              className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold flex items-center gap-2 cursor-pointer disabled:opacity-60"
            >
              {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>{editingProduct ? "Save Changes" : "Create Product"}</span>
            </button>
          </div>
        </form>
      </SlideOverDrawer>

      {/* Delete Confirmation Modal */}
      {deletingProduct && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs">
          <div className="w-full max-w-sm rounded-2xl bg-white border border-slate-200 p-6 shadow-2xl space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900">Delete Product?</h3>
                <p className="text-xs text-slate-500">
                  This will remove &quot;{deletingProduct.title}&quot; from the store.
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setDeletingProduct(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={handleConfirmDelete}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-xs font-bold text-white flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                {deleting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Delete</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
