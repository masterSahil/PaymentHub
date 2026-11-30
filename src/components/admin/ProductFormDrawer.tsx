"use client";

import React, { useMemo, useRef, useState } from "react";
import {
  Package,
  Plus,
  Loader2,
  Trash2,
  Edit2,
  Upload,
  FileSpreadsheet,
  X,
  ImagePlus,
} from "lucide-react";
import SlideOverDrawer from "@/components/ui/SlideOverDrawer";
import Switch from "@/components/ui/Switch";
import FilterSelect from "@/components/ui/FilterSelect";
import { BooleanStatusBadge } from "@/components/ui/StatusBadge";
import {
  FormAlert,
  FormField,
  getInputClassName,
} from "@/components/ui/FormField";
import type { ProductItem } from "@/components/ProductCard";
import { PRODUCT_CATEGORIES } from "@/lib/constants";
import { downloadCsvFile, parseCsvText } from "@/lib/csv";
import { normalizeProductImages } from "@/lib/product-images";
import { formatINR, getErrorMessage } from "@/lib/utils";

export type AdminProductRow = ProductItem & { createdAt?: string };

interface ProductFormState {
  title: string;
  category: string;
  price: string;
  badge: string;
  images: string[];
  description: string;
  featuresText: string;
  inStock: boolean;
}

interface QueuedProductItem {
  queueId: string;
  title: string;
  category: string;
  price: number;
  badge: string;
  imageUrl: string;
  images: string[];
  description: string;
  features: string[];
  inStock: boolean;
}

interface ProductFieldErrors {
  title?: string;
  price?: string;
  images?: string;
  description?: string;
}

const EMPTY_FORM: ProductFormState = {
  title: "",
  category: "Hardware",
  price: "",
  badge: "",
  images: [""],
  description: "",
  featuresText: "",
  inStock: true,
};

const MAX_BULK_PRODUCTS = 100;
const MAX_PRODUCT_IMAGES = 8;

const SAMPLE_CSV_PRODUCTS = [
  {
    title: "ApexKey Studio Mechanical Keyboard",
    category: "Hardware",
    price: "4999.00",
    status: "Active",
    badge: "Bestseller",
    imageUrls: [
      "https://images.unsplash.com/photo-1587829741301-dc798b83add3?auto=format&fit=crop&w=800&q=80",
      "https://images.unsplash.com/photo-1595225476474-87563907a212?auto=format&fit=crop&w=800&q=80",
      "https://images.unsplash.com/photo-1618384887929-16ec33fab9ef?auto=format&fit=crop&w=800&q=80",
    ].join(" | "),
    description: "Gasket mounted CNC aluminum wireless mechanical keyboard with hot-swappable switches",
    features: "Gasket mounted CNC aluminum | Hot-swappable switches | Triple-mode wireless",
  },
  {
    title: "DevStream 4K Pro Webcam",
    category: "Hardware",
    price: "6499.00",
    status: "Active",
    badge: "New Release",
    imageUrls: [
      "https://images.unsplash.com/photo-1588702547919-26089e690ecc?auto=format&fit=crop&w=800&q=80",
      "https://images.unsplash.com/photo-1526374965328-7f61d4dc18c5?auto=format&fit=crop&w=800&q=80",
    ].join(" | "),
    description: "Sony STARVIS 2 powered 4K studio webcam with AI framing and dual studio mics",
    features: "Native 4K 60FPS HDR | AI subject tracking | Magnetic privacy shutter",
  },
  {
    title: "OmniHub Pro 14-in-1 Thunderbolt Dock",
    category: "Accessories",
    price: "3499.00",
    status: "Active",
    badge: "Essential",
    imageUrls: [
      "https://images.unsplash.com/photo-1544652478-6653e09f18a2?auto=format&fit=crop&w=800&q=80",
      "https://images.unsplash.com/photo-1593642632823-8f785ba67e45?auto=format&fit=crop&w=800&q=80",
    ].join(" | "),
    description: "Single-cable 40Gbps Thunderbolt 4 dock driving dual 4K displays with 100W charging",
    features: "Dual 4K @ 120Hz output | 100W Power Delivery | 2.5Gbps Ethernet",
  },
  {
    title: "ErgoDesk Carbon Electric Desk",
    category: "Furniture",
    price: "24999.00",
    status: "Active",
    badge: "Premium Gear",
    imageUrls: [
      "https://images.unsplash.com/photo-1595515106969-1ce29566ff1c?auto=format&fit=crop&w=800&q=80",
      "https://images.unsplash.com/photo-1518455027359-f3f8164ba6bd?auto=format&fit=crop&w=800&q=80",
    ].join(" | "),
    description: "Dual-motor standing desk with carbon-fiber desktop and 4 height memory presets",
    features: "120kg dual-motor lift | Anti-collision sensor | Integrated cable tray",
  },
  {
    title: "CloudDeploy Pro Team License",
    category: "Software",
    price: "2999.00",
    status: "Active",
    badge: "Developer Pick",
    imageUrls: [
      "https://images.unsplash.com/photo-1558494949-ef010cbdcc31?auto=format&fit=crop&w=800&q=80",
      "https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?auto=format&fit=crop&w=800&q=80",
    ].join(" | "),
    description: "Zero-downtime deployment platform with edge SSL provisioning and real-time logs",
    features: "Unlimited deployments | Multi-region edge network | Priority engineering SLA",
  },
];

function getInitialImages(product: AdminProductRow): string[] {
  const { images } = normalizeProductImages(product.images, product.imageUrl);
  return images.length > 0 ? images : [""];
}

function productToFormState(product: AdminProductRow): ProductFormState {
  return {
    title: product.title || "",
    category: product.category || "Hardware",
    price: String(product.price ?? ""),
    badge: product.badge || "",
    images: getInitialImages(product),
    description: product.description || "",
    featuresText: Array.isArray(product.features)
      ? product.features.join("\n")
      : "",
    inStock: product.inStock !== undefined ? Boolean(product.inStock) : true,
  };
}

function queuedItemToFormState(item: QueuedProductItem): ProductFormState {
  return {
    title: item.title,
    category: item.category,
    price: String(item.price),
    badge: item.badge,
    images: item.images.length > 0 ? item.images : [""],
    description: item.description,
    featuresText: item.features.join("\n"),
    inStock: item.inStock,
  };
}

function hasDraftInput(form: ProductFormState): boolean {
  return Boolean(
    form.title.trim() ||
      form.price.trim() ||
      form.badge.trim() ||
      form.images.some((url) => url.trim()) ||
      form.description.trim() ||
      form.featuresText.trim()
  );
}

function validateForm(form: ProductFormState): {
  errors: ProductFieldErrors;
  item?: Omit<QueuedProductItem, "queueId">;
} {
  const errors: ProductFieldErrors = {};

  if (form.title.trim().length < 2) {
    errors.title = "Please enter a product title (at least 2 characters).";
  }

  const parsedPrice = Number(form.price);
  if (!form.price.trim() || !Number.isFinite(parsedPrice) || parsedPrice < 1) {
    errors.price = "Please enter a valid price of at least ₹1.00.";
  }

  const { images, error: imageError } = normalizeProductImages(
    form.images,
    undefined
  );
  if (imageError) {
    errors.images = imageError;
  }

  if (form.description.trim().length < 5) {
    errors.description =
      "Please enter a product description (at least 5 characters).";
  }

  if (Object.keys(errors).length > 0) {
    return { errors };
  }

  const features = form.featuresText
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);

  return {
    errors: {},
    item: {
      title: form.title.trim(),
      category: form.category,
      price: Number(parsedPrice.toFixed(2)),
      badge: form.badge.trim(),
      imageUrl: images[0] ?? "",
      images,
      description: form.description.trim(),
      features,
      inStock: form.inStock,
    },
  };
}

function stripFormulaGuard(val: string): string {
  return val.replace(/^'(?=[=+\-@\t\r])/, "").trim();
}

function parseInStockCell(raw: string): boolean {
  const normalized = raw.trim().toLowerCase();
  if (!normalized) return true;
  if (
    normalized === "false" ||
    normalized === "0" ||
    normalized === "no" ||
    normalized === "out of stock" ||
    normalized === "inactive"
  ) {
    return false;
  }
  return true;
}

function normalizeCategory(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return "Hardware";
  const matched = PRODUCT_CATEGORIES.find(
    (c) => c.toLowerCase() === trimmed.toLowerCase()
  );
  return matched ?? trimmed;
}

function createQueueId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

interface ProductFormDrawerProps {
  isOpen: boolean;
  editingProduct: AdminProductRow | null;
  onClose: () => void;
  onSaved: (message: string) => Promise<void>;
}

/**
 * Create/Edit product slide-over drawer with a fixed bottom action footer,
 * toggle switch for stock availability, multi-image URL inputs, and bulk queue / CSV import.
 */
export default function ProductFormDrawer({
  isOpen,
  editingProduct,
  onClose,
  onSaved,
}: ProductFormDrawerProps) {
  const isEditMode = Boolean(editingProduct);
  const csvInputRef = useRef<HTMLInputElement | null>(null);

  const [form, setForm] = useState<ProductFormState>(() =>
    editingProduct ? productToFormState(editingProduct) : EMPTY_FORM
  );
  const [queuedProducts, setQueuedProducts] = useState<QueuedProductItem[]>([]);
  const [saving, setSaving] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<ProductFieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);

  const draftHasInput = useMemo(() => hasDraftInput(form), [form]);
  const totalToCreate = useMemo(() => {
    if (isEditMode) return 1;
    if (queuedProducts.length === 0) return 1;
    return queuedProducts.length + (draftHasInput ? 1 : 0);
  }, [isEditMode, queuedProducts.length, draftHasInput]);

  const previewImages = useMemo(
    () =>
      form.images
        .map((url) => url.trim())
        .filter((url) => /^https?:\/\/.+/i.test(url)),
    [form.images]
  );

  const handleClose = () => {
    if (saving) return;
    onClose();
  };

  const handleImageChange = (index: number, nextValue: string) => {
    setForm((prev) => {
      const nextImages = [...prev.images];
      nextImages[index] = nextValue;
      return { ...prev, images: nextImages };
    });
    if (fieldErrors.images) {
      setFieldErrors((prev) => ({ ...prev, images: undefined }));
    }
  };

  const handleAddImageField = () => {
    if (form.images.length >= MAX_PRODUCT_IMAGES) return;
    setForm((prev) => ({ ...prev, images: [...prev.images, ""] }));
  };

  const handleRemoveImageField = (index: number) => {
    setForm((prev) => {
      if (prev.images.length <= 1) {
        return { ...prev, images: [""] };
      }
      return {
        ...prev,
        images: prev.images.filter((_, idx) => idx !== index),
      };
    });
    if (fieldErrors.images) {
      setFieldErrors((prev) => ({ ...prev, images: undefined }));
    }
  };

  const handleAddToQueue = () => {
    setFormError(null);
    if (queuedProducts.length >= MAX_BULK_PRODUCTS) {
      setFormError(
        `Maximum ${MAX_BULK_PRODUCTS} products can be queued per batch.`
      );
      return;
    }

    const { errors, item } = validateForm(form);
    if (!item) {
      setFieldErrors(errors);
      return;
    }

    setFieldErrors({});
    setQueuedProducts((prev) => [
      ...prev,
      { ...item, queueId: createQueueId() },
    ]);
    setForm(EMPTY_FORM);
  };

  const handleEditQueuedItem = (target: QueuedProductItem) => {
    setFormError(null);
    if (hasDraftInput(form)) {
      const { errors, item } = validateForm(form);
      if (!item) {
        setFieldErrors(errors);
        setFormError(
          "Finish or clear the current form before editing a queued item."
        );
        return;
      }
      setQueuedProducts((prev) => [
        ...prev.filter((p) => p.queueId !== target.queueId),
        { ...item, queueId: createQueueId() },
      ]);
    } else {
      setQueuedProducts((prev) =>
        prev.filter((p) => p.queueId !== target.queueId)
      );
    }

    setFieldErrors({});
    setForm(queuedItemToFormState(target));
  };

  const handleRemoveQueuedItem = (queueId: string) => {
    setQueuedProducts((prev) => prev.filter((item) => item.queueId !== queueId));
  };

  const handleDownloadTemplate = () => {
    downloadCsvFile("products-template", SAMPLE_CSV_PRODUCTS, [
      { header: "Title", accessor: (r) => r.title },
      { header: "Category", accessor: (r) => r.category },
      { header: "Price (INR)", accessor: (r) => r.price },
      { header: "Status", accessor: (r) => r.status },
      { header: "Badge", accessor: (r) => r.badge },
      { header: "Image URLs", accessor: (r) => r.imageUrls },
      { header: "Description", accessor: (r) => r.description },
      { header: "Features", accessor: (r) => r.features },
    ]);
  };

  const handleCsvFileChange = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    if (file.size > 2 * 1024 * 1024) {
      setFormError("CSV file size must be 2 MB or less.");
      return;
    }

    setFormError(null);
    try {
      const content = await file.text();
      const rows = parseCsvText(content);
      if (rows.length < 2) {
        setFormError(
          "CSV file must include a header row and at least one product row."
        );
        return;
      }

      const headers = rows[0].map((h) =>
        stripFormulaGuard(h).toLowerCase().replace(/[^a-z0-9]/g, "")
      );

      const findCol = (...candidates: string[]) =>
        headers.findIndex((h) => candidates.includes(h));

      const titleIdx = findCol("title", "producttitle", "name");
      const categoryIdx = findCol("category");
      const priceIdx = findCol("price", "priceinr", "amount");
      const statusIdx = findCol("status", "instock", "available");
      const badgeIdx = findCol("badge");
      const imageIdx = findCol("imageurls", "imageurl", "images", "image");
      const descIdx = findCol("description", "desc");
      const featuresIdx = findCol("features", "keyfeatures");

      if (titleIdx === -1 || priceIdx === -1 || descIdx === -1) {
        setFormError(
          'CSV header must include "Title", "Price (INR)", and "Description" columns.'
        );
        return;
      }

      const parsedItems: QueuedProductItem[] = [];
      for (let r = 1; r < rows.length; r++) {
        const row = rows[r];
        const cell = (idx: number) =>
          idx >= 0 && idx < row.length ? stripFormulaGuard(row[idx] ?? "") : "";

        const title = cell(titleIdx);
        const description = cell(descIdx);
        const rawPrice = cell(priceIdx).replace(/[₹,\s]/g, "");
        const price = Number(rawPrice);
        const { images, error: imageError } = normalizeProductImages(
          cell(imageIdx),
          undefined
        );

        if (title.length < 2) {
          setFormError(`CSV row ${r + 1}: Title must be at least 2 characters.`);
          return;
        }
        if (!Number.isFinite(price) || price < 1) {
          setFormError(
            `CSV row ${r + 1} ("${title}"): Price must be at least ₹1.00.`
          );
          return;
        }
        if (description.length < 5) {
          setFormError(
            `CSV row ${r + 1} ("${title}"): Description must be at least 5 characters.`
          );
          return;
        }
        if (imageError) {
          setFormError(`CSV row ${r + 1} ("${title}"): ${imageError}`);
          return;
        }

        const rawFeatures = cell(featuresIdx);
        const features = rawFeatures
          ? rawFeatures
              .split(/\s*\|\s*|\n/)
              .map((f) => f.trim())
              .filter(Boolean)
          : [];

        parsedItems.push({
          queueId: createQueueId(),
          title,
          category: normalizeCategory(cell(categoryIdx)),
          price: Number(price.toFixed(2)),
          badge: cell(badgeIdx),
          imageUrl: images[0] ?? "",
          images,
          description,
          features,
          inStock: statusIdx >= 0 ? parseInStockCell(cell(statusIdx)) : true,
        });
      }

      if (queuedProducts.length + parsedItems.length > MAX_BULK_PRODUCTS) {
        setFormError(
          `Batch limit is ${MAX_BULK_PRODUCTS} products (currently ${queuedProducts.length} queued, CSV has ${parsedItems.length}).`
        );
        return;
      }

      setQueuedProducts((prev) => [...prev, ...parsedItems]);
    } catch (err: unknown) {
      setFormError(getErrorMessage(err, "Failed to read CSV file."));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (isEditMode && editingProduct) {
      const { errors, item } = validateForm(form);
      if (!item) {
        setFieldErrors(errors);
        return;
      }

      setFieldErrors({});
      setSaving(true);
      try {
        const targetId = editingProduct.id || editingProduct._id;
        const res = await fetch(`/api/products/${targetId}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(item),
        });
        const data = await res.json();
        if (!res.ok || !data.success) {
          throw new Error(data.error || "Failed to update product.");
        }
        await onSaved(`Updated "${item.title}".`);
      } catch (err: unknown) {
        setFormError(getErrorMessage(err, "Something went wrong while saving."));
      } finally {
        setSaving(false);
      }
      return;
    }

    // Create Mode: single product OR queued batch (+ optional active draft)
    const batch: Array<Omit<QueuedProductItem, "queueId">> = queuedProducts.map(
      ({ queueId: _omit, ...rest }) => {
        void _omit;
        return rest;
      }
    );

    if (queuedProducts.length === 0 || draftHasInput) {
      const { errors, item } = validateForm(form);
      if (!item) {
        setFieldErrors(errors);
        return;
      }
      batch.push(item);
    }

    if (batch.length === 0) {
      setFormError("Please fill in at least one product before saving.");
      return;
    }

    if (batch.length > MAX_BULK_PRODUCTS) {
      setFormError(
        `Maximum ${MAX_BULK_PRODUCTS} products can be created per upload.`
      );
      return;
    }

    setFieldErrors({});
    setSaving(true);
    try {
      const payload = batch.length === 1 ? batch[0] : { products: batch };
      const res = await fetch("/api/products", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || "Failed to create product(s).");
      }

      const createdCount = Number(data.count ?? batch.length);
      await onSaved(
        createdCount === 1
          ? `Created "${batch[0].title}".`
          : `${createdCount} products added to catalog.`
      );
    } catch (err: unknown) {
      setFormError(getErrorMessage(err, "Something went wrong while saving."));
    } finally {
      setSaving(false);
    }
  };

  const primaryLabel = isEditMode
    ? "Save Changes"
    : totalToCreate === 1
    ? "Create Product"
    : `Create ${totalToCreate} Products`;

  return (
    <SlideOverDrawer
      isOpen={isOpen}
      onClose={handleClose}
      title={isEditMode ? "Edit Product" : "Add New Product"}
      subtitle={
        isEditMode
          ? "Update product details in PostgreSQL catalog"
          : "Create single or bulk catalog products"
      }
      icon={<Package className="w-4 h-4" />}
      maxWidth="lg"
      disabledClose={saving}
      footer={
        <div className="flex items-center justify-between gap-3">
          <div className="text-xs font-medium text-slate-500">
            {!isEditMode && queuedProducts.length > 0 && (
              <span>
                {queuedProducts.length} queued
                {draftHasInput ? " + 1 in form" : ""}
              </span>
            )}
          </div>

          <div className="flex items-center gap-3 text-sm ml-auto">
            <button
              type="button"
              onClick={handleClose}
              disabled={saving}
              className="px-4 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-semibold cursor-pointer disabled:opacity-50 transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="product-drawer-form"
              disabled={saving}
              className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold flex items-center gap-2 cursor-pointer disabled:opacity-60 shadow-xs transition-colors"
            >
              {saving && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>{primaryLabel}</span>
            </button>
          </div>
        </div>
      }
    >
      <form
        id="product-drawer-form"
        noValidate
        onSubmit={handleSubmit}
        className="p-6 space-y-4 text-xs"
      >
        {!isEditMode && (
          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex items-center gap-2 text-xs text-slate-600 font-medium">
              <FileSpreadsheet className="w-4 h-4 text-blue-600 shrink-0" />
              <span>Bulk upload via CSV or queue multiple below</span>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={saving}
                onClick={handleDownloadTemplate}
                className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-600 transition-colors cursor-pointer disabled:opacity-50"
              >
                Sample CSV
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => csvInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-blue-200 bg-blue-50 hover:bg-blue-100 text-xs font-semibold text-blue-700 transition-colors cursor-pointer disabled:opacity-50"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Import CSV</span>
              </button>
              <input
                ref={csvInputRef}
                type="file"
                accept=".csv,text/csv"
                onChange={handleCsvFileChange}
                className="hidden"
              />
            </div>
          </div>
        )}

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

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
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

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <FormField label="Badge (Optional)">
            <input
              type="text"
              value={form.badge}
              onChange={(e) => setForm({ ...form, badge: e.target.value })}
              placeholder="e.g. Bestseller"
              className={getInputClassName(false)}
            />
          </FormField>

          <FormField label="Stock Availability">
            <div className="px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50/60 flex items-center justify-between gap-3">
              <span
                className={`text-sm font-medium ${
                  form.inStock ? "text-slate-800" : "text-slate-500"
                }`}
              >
                {form.inStock ? "Available in Stock" : "Out of Stock"}
              </span>
              <Switch
                ariaLabel="Available in Stock"
                checked={form.inStock}
                onChange={(checked) => setForm({ ...form, inStock: checked })}
              />
            </div>
          </FormField>
        </div>

        {/* Multi-Image URLs */}
        <FormField
          label={`Product Images (${previewImages.length}/${MAX_PRODUCT_IMAGES})`}
          error={fieldErrors.images}
          hint="Add 1 or more image URLs. Storefront cards automatically display a slider when 2+ images are added."
        >
          <div className="space-y-2">
            {form.images.map((url, idx) => (
              <div key={idx} className="flex items-center gap-2">
                <input
                  type="text"
                  value={url}
                  onChange={(e) => handleImageChange(idx, e.target.value)}
                  placeholder={
                    idx === 0
                      ? "Primary image URL (https://images.unsplash.com/...)"
                      : `Gallery image ${idx + 1} URL (https://...)`
                  }
                  className={getInputClassName(Boolean(fieldErrors.images))}
                />
                {(form.images.length > 1 || url.trim().length > 0) && (
                  <button
                    type="button"
                    onClick={() => handleRemoveImageField(idx)}
                    aria-label={`Remove image ${idx + 1}`}
                    title="Remove image"
                    className="p-2.5 rounded-xl border border-slate-200 bg-white hover:bg-rose-50 hover:border-rose-200 text-slate-400 hover:text-rose-600 transition-colors cursor-pointer shrink-0"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>
            ))}

            {form.images.length < MAX_PRODUCT_IMAGES && (
              <button
                type="button"
                onClick={handleAddImageField}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-slate-50/80 hover:bg-slate-100 text-xs font-semibold text-slate-700 transition-colors cursor-pointer"
              >
                <ImagePlus className="w-3.5 h-3.5 text-blue-600" />
                <span>Add Another Image</span>
              </button>
            )}

            {previewImages.length > 0 && (
              <div className="pt-1 flex items-center gap-2 overflow-x-auto pb-1">
                {previewImages.map((src, idx) => (
                  <div
                    key={`${src}-${idx}`}
                    className="relative w-16 h-16 rounded-xl border border-slate-200 bg-slate-50 flex items-center justify-center p-1.5 shrink-0 overflow-hidden"
                  >
                    <img
                      src={src}
                      alt={`Preview ${idx + 1}`}
                      className="max-h-full max-w-full object-contain"
                    />
                    {idx === 0 && (
                      <span className="absolute bottom-1 left-1 px-1 py-0.2 rounded bg-blue-600 text-[9px] font-bold text-white leading-tight">
                        Main
                      </span>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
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

        {!isEditMode && (
          <div className="pt-1">
            <button
              type="button"
              disabled={saving}
              onClick={handleAddToQueue}
              className="w-full py-2.5 px-4 rounded-xl border border-dashed border-blue-300 bg-blue-50/40 hover:bg-blue-50 text-blue-700 font-semibold text-sm flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
            >
              <Plus className="w-4 h-4" />
              <span>Add to Batch &amp; Add Another</span>
            </button>
          </div>
        )}

        {!isEditMode && queuedProducts.length > 0 && (
          <div className="pt-3 border-t border-slate-200 space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Queued Products ({queuedProducts.length})
              </h3>
              <button
                type="button"
                disabled={saving}
                onClick={() => setQueuedProducts([])}
                className="text-xs font-semibold text-rose-600 hover:text-rose-700 cursor-pointer disabled:opacity-50"
              >
                Clear All
              </button>
            </div>

            <div className="space-y-2">
              {queuedProducts.map((item, idx) => (
                <div
                  key={item.queueId}
                  className="p-3 rounded-xl border border-slate-200/90 bg-slate-50/70 flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-9 h-9 rounded-lg bg-white border border-slate-200/80 text-blue-700 font-bold text-xs flex items-center justify-center shrink-0 overflow-hidden p-1">
                      {item.images[0] ? (
                        <img
                          src={item.images[0]}
                          alt={item.title}
                          className="max-h-full max-w-full object-contain"
                        />
                      ) : (
                        <span className="tabular-nums">{idx + 1}</span>
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-sm font-semibold text-slate-900 truncate max-w-[190px]">
                          {item.title}
                        </span>
                        <span className="px-2 py-0.5 rounded-md bg-white border border-slate-200 text-[11px] font-semibold text-slate-600 uppercase">
                          {item.category}
                        </span>
                        <BooleanStatusBadge
                          active={item.inStock}
                          activeLabel="Active"
                          inactiveLabel="Out of Stock"
                        />
                      </div>
                      <div className="text-xs text-slate-500 mt-0.5 flex items-center gap-2">
                        <span className="font-bold text-slate-800 tabular-nums">
                          {formatINR(item.price)}
                        </span>
                        {item.images.length > 1 && (
                          <span className="text-[11px] font-semibold text-blue-600">
                            {item.images.length} images
                          </span>
                        )}
                        <span className="truncate max-w-[170px] text-slate-400">
                          {item.description}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => handleEditQueuedItem(item)}
                      title="Edit queued product"
                      aria-label={`Edit ${item.title}`}
                      className="p-1.5 rounded-lg text-slate-500 hover:text-blue-600 hover:bg-white border border-transparent hover:border-slate-200 transition-colors cursor-pointer disabled:opacity-50"
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => handleRemoveQueuedItem(item.queueId)}
                      title="Remove from batch"
                      aria-label={`Remove ${item.title}`}
                      className="p-1.5 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-white border border-transparent hover:border-slate-200 transition-colors cursor-pointer disabled:opacity-50"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </form>
    </SlideOverDrawer>
  );
}
