"use client";

import React, { useState } from "react";
import {
  Package,
  Edit2,
  Eye,
  CheckCircle2,
  Tag,
  Clock,
  Layers,
  Image as ImageIcon,
} from "lucide-react";
import SlideOverDrawer from "@/components/ui/SlideOverDrawer";
import { BooleanStatusBadge } from "@/components/ui/StatusBadge";
import type { ProductItem } from "@/components/ProductCard";
import { extractProductGalleryImages } from "@/lib/product-images";
import { formatDate, formatINR } from "@/lib/utils";

export type ProductDetailItem = ProductItem & {
  slug?: string;
  createdAt?: string;
  updatedAt?: string;
};

interface ProductDetailDrawerProps {
  product: ProductDetailItem | null;
  onClose: () => void;
  onPreview?: (product: ProductDetailItem) => void;
  onEdit?: (product: ProductDetailItem) => void;
}

/**
 * Slide-over drawer displaying full catalog product details (excluding internal DB IDs)
 * with a fixed bottom action footer and right-aligned actions.
 */
export default function ProductDetailDrawer({
  product,
  onClose,
  onPreview,
  onEdit,
}: ProductDetailDrawerProps) {
  const [activeImageIdx, setActiveImageIdx] = useState(0);

  const gallery = product
    ? extractProductGalleryImages(product.images, product.imageUrl)
    : [];
  const safeIdx = activeImageIdx < gallery.length ? activeImageIdx : 0;
  const activeImg = gallery[safeIdx];

  return (
    <SlideOverDrawer
      isOpen={Boolean(product)}
      onClose={() => {
        setActiveImageIdx(0);
        onClose();
      }}
      title="Product Details"
      subtitle={product?.title}
      icon={<Package className="w-4 h-4" />}
      maxWidth="lg"
      footer={
        product ? (
          <div className="flex items-center justify-end gap-2.5 flex-wrap">
            <button
              type="button"
              onClick={() => {
                setActiveImageIdx(0);
                onClose();
              }}
              className="px-4 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-sm font-semibold text-slate-700 cursor-pointer transition-colors"
            >
              Close
            </button>
            {onPreview && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onPreview(product);
                }}
                className="px-4 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-sm font-semibold text-slate-700 inline-flex items-center gap-1.5 cursor-pointer transition-colors"
              >
                <Eye className="w-3.5 h-3.5 text-slate-500" />
                <span>Preview Card</span>
              </button>
            )}
            {onEdit && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onEdit(product);
                }}
                className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-sm font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer shadow-xs transition-colors"
              >
                <Edit2 className="w-3.5 h-3.5" />
                <span>Edit Product</span>
              </button>
            )}
          </div>
        ) : undefined
      }
    >
      {product && (
        <div className="p-6 space-y-5 text-sm">
          {/* Header Summary Card */}
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80 space-y-3">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="px-2.5 py-0.5 rounded-lg bg-white border border-slate-200/80 text-xs font-semibold uppercase tracking-wide text-slate-700">
                    {product.category}
                  </span>
                  {product.badge && (
                    <span className="px-2.5 py-0.5 rounded-lg bg-blue-50 border border-blue-200/80 text-xs font-semibold text-blue-700">
                      {product.badge}
                    </span>
                  )}
                </div>
                <h3 className="text-base font-bold text-slate-900 leading-snug">
                  {product.title}
                </h3>
              </div>

              <BooleanStatusBadge
                active={Boolean(product.inStock)}
                activeLabel="Active"
                inactiveLabel="Out of Stock"
              />
            </div>

            <div className="pt-3 border-t border-slate-200/70 grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
              <div>
                <span className="text-slate-400 block">Price</span>
                <span className="text-base font-extrabold text-slate-900 tabular-nums">
                  {formatINR(Number(product.price))}
                </span>
              </div>
              <div>
                <span className="text-slate-400 block">Currency</span>
                <span className="font-semibold text-slate-700">
                  {product.currency || "INR"}
                </span>
              </div>
              <div>
                <span className="text-slate-400 block">Gallery Images</span>
                <span className="font-semibold text-slate-700 tabular-nums">
                  {gallery.length} {gallery.length === 1 ? "image" : "images"}
                </span>
              </div>
            </div>
          </div>

          {/* Product Images */}
          {gallery.length > 0 && (
            <div className="space-y-2.5">
              <div className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                <ImageIcon className="w-3.5 h-3.5" />
                <span>Product Media</span>
              </div>
              <div className="rounded-xl border border-slate-200/80 bg-slate-50/60 p-4 flex items-center justify-center h-52 overflow-hidden">
                {activeImg && (
                  <img
                    src={activeImg}
                    alt={product.title}
                    className="max-h-full max-w-full object-contain rounded-lg"
                  />
                )}
              </div>
              {gallery.length > 1 && (
                <div className="flex items-center gap-2 overflow-x-auto pb-1">
                  {gallery.map((src, idx) => (
                    <button
                      key={`${src}-${idx}`}
                      type="button"
                      onClick={() => setActiveImageIdx(idx)}
                      className={`w-14 h-14 rounded-xl border p-1 bg-white flex items-center justify-center shrink-0 cursor-pointer transition-all ${
                        idx === safeIdx
                          ? "border-blue-600 ring-2 ring-blue-500/20"
                          : "border-slate-200 hover:border-slate-300"
                      }`}
                    >
                      <img
                        src={src}
                        alt={`${product.title} ${idx + 1}`}
                        className="max-h-full max-w-full object-contain"
                      />
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Description */}
          <div className="p-4 rounded-xl border border-slate-200/80 bg-white space-y-1.5">
            <div className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
              <Layers className="w-3.5 h-3.5" />
              <span>Description</span>
            </div>
            <p className="text-slate-700 leading-relaxed whitespace-pre-wrap break-words">
              {product.description || "No description provided."}
            </p>
          </div>

          {/* Key Features */}
          <div className="p-4 rounded-xl border border-slate-200/80 bg-white space-y-2.5">
            <div className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
              <Tag className="w-3.5 h-3.5" />
              <span>Key Features</span>
            </div>
            {Array.isArray(product.features) && product.features.length > 0 ? (
              <ul className="space-y-1.5 text-slate-700">
                {product.features.map((feature, idx) => (
                  <li key={idx} className="flex items-start gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                    <span>{feature}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-xs text-slate-400">No features listed.</p>
            )}
          </div>

          {/* Metadata & Timestamps */}
          <div className="p-4 rounded-xl border border-slate-200/80 bg-white space-y-2.5 text-xs">
            <div className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5" />
              <span>Catalog Timeline</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              {product.slug && (
                <div className="sm:col-span-2">
                  <span className="text-slate-400 block">Catalog Slug</span>
                  <span className="font-mono text-slate-700 font-medium break-all">
                    {product.slug}
                  </span>
                </div>
              )}
              <div>
                <span className="text-slate-400 block">Added On</span>
                <span className="text-slate-800 font-semibold">
                  {product.createdAt ? formatDate(product.createdAt) : "—"}
                </span>
              </div>
              {product.updatedAt && (
                <div>
                  <span className="text-slate-400 block">Last Updated</span>
                  <span className="text-slate-800 font-semibold">
                    {formatDate(product.updatedAt)}
                  </span>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </SlideOverDrawer>
  );
}

