"use client";

import React from "react";
import { Eye, Edit2, CheckCircle2 } from "lucide-react";
import SlideOverDrawer from "@/components/ui/SlideOverDrawer";
import ProductCard, { type ProductItem } from "@/components/ProductCard";

interface ProductPreviewDrawerProps {
  product: ProductItem | null;
  onClose: () => void;
  onEdit?: (product: ProductItem) => void;
}

/** Slide-over drawer showing the live storefront ProductCard appearance. */
export default function ProductPreviewDrawer({
  product,
  onClose,
  onEdit,
}: ProductPreviewDrawerProps) {
  return (
    <SlideOverDrawer
      isOpen={Boolean(product)}
      onClose={onClose}
      title="Storefront Card Preview"
      subtitle="Live website appearance for customers"
      icon={<Eye className="w-4 h-4" />}
      maxWidth="md"
      footer={
        product ? (
          <div className="flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-sm font-semibold text-slate-700 cursor-pointer transition-colors"
            >
              Close
            </button>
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
        <div className="p-6 space-y-5">
          <div className="p-5 rounded-2xl bg-slate-50/90 border border-slate-200/80">
            <ProductCard product={product} previewMode />
          </div>

          {Array.isArray(product.features) && product.features.length > 0 && (
            <div className="p-4 rounded-xl border border-slate-200/80 bg-white space-y-2.5">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Key Features
              </h3>
              <ul className="space-y-1.5 text-sm text-slate-700">
                {product.features.map((feature, idx) => (
                  <li key={idx} className="flex items-start gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                    <span>{feature}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </SlideOverDrawer>
  );
}

