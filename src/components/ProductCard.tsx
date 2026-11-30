"use client";

import React, { useMemo } from "react";
import { useCart } from "@/context/CartContext";
import { useAuth } from "@/context/AuthContext";
import { useToast } from "@/context/ToastContext";
import ImageCarousel from "@/components/ui/ImageCarousel";
import { isAdminPortalUser } from "@/lib/permissions";
import { extractProductGalleryImages } from "@/lib/product-images";
import { Plus, Minus, ShoppingBag } from "lucide-react";

export interface ProductItem {
  id: string;
  _id?: string;
  title: string;
  slug: string;
  description: string;
  features: string[];
  price: number;
  currency: string;
  badge?: string;
  category: string;
  imageUrl?: string;
  images?: string[];
  inStock: boolean;
}

export default function ProductCard({
  product,
  previewMode = false,
}: {
  product: ProductItem;
  previewMode?: boolean;
}) {
  const { cart, addToCart, updateQuantity } = useCart();
  const { user } = useAuth();
  const toast = useToast();
  const isAdmin = !previewMode && Boolean(user && isAdminPortalUser(user));
  const productId = product.id || product._id || product.slug;
  const galleryImages = useMemo(
    () => extractProductGalleryImages(product.images, product.imageUrl),
    [product.images, product.imageUrl]
  );
  const primaryImage = galleryImages[0] ?? product.imageUrl ?? "";

  const cartItem = cart.find(
    (item) => item.id === productId || (product.slug && item.slug === product.slug)
  );
  const quantity = previewMode ? 0 : cartItem ? cartItem.quantity : 0;

  const handleAddToCart = () => {
    if (previewMode) return;
    addToCart({
      id: productId,
      title: product.title,
      slug: product.slug,
      description: product.description,
      price: product.price,
      currency: product.currency || "INR",
      imageUrl: primaryImage,
    });
    toast.success(
      "Added to cart",
      `${product.title} added to your cart.`,
      "/checkout"
    );
  };

  const handleDecrease = () => {
    const targetId = cartItem?.id || productId;
    updateQuantity(targetId, -1);
  };

  const handleIncrease = () => {
    const targetId = cartItem?.id || productId;
    updateQuantity(targetId, 1);
  };

  return (
    <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-xs hover:shadow-md transition-all duration-300 flex flex-col justify-between group">
      {/* Product Image preview frame / carousel */}
      <div
        className={`relative h-48 w-full rounded-xl overflow-hidden mb-4 bg-slate-50 border border-slate-100 flex items-center justify-center group-hover:bg-blue-50/30 transition-colors ${
          galleryImages.length > 1 ? "p-0" : "p-3"
        }`}
      >
        <ImageCarousel
          images={galleryImages}
          alt={product.title}
          fallbackInitial={product.title.charAt(0)}
        />

        {/* Badge if available */}
        {product.badge && (
          <span className="absolute top-3 left-3 px-2.5 py-0.5 rounded-lg text-xs font-semibold bg-blue-50 text-blue-700 border border-blue-200 pointer-events-none">
            {product.badge}
          </span>
        )}
      </div>

      {/* Info Content */}
      <div className="flex-1 flex flex-col">
        <div className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-1">
          {product.category}
        </div>
        <h3 className="font-bold text-slate-900 text-base mb-1.5 line-clamp-1 group-hover:text-blue-600 transition-colors">
          {product.title}
        </h3>
        <p className="text-slate-500 text-sm line-clamp-2 leading-relaxed mb-4">
          {product.description}
        </p>

          {/* Price & Action row */}
          <div className="mt-auto pt-3.5 flex items-center justify-between border-t border-slate-100">
            <div>
              <div className="text-xs text-slate-400 font-medium">Price in INR</div>
              <div className="text-slate-900 font-extrabold text-lg">
                ₹{product.price.toLocaleString("en-IN", { minimumFractionDigits: 2 })}
              </div>
            </div>

            {isAdmin ? (
              <span className="px-2.5 py-1 rounded-lg text-xs font-semibold bg-slate-100 text-slate-500">
                {product.inStock ? "In Stock" : "Out of Stock"}
              </span>
            ) : !product.inStock ? (
              <span className="px-3 py-1.5 rounded-xl text-sm font-semibold bg-slate-100 text-slate-400">
                Out of Stock
              </span>
            ) : quantity > 0 ? (
              <div className="flex items-center rounded-xl bg-blue-50 border border-blue-200/90 p-0.5 shadow-2xs">
                <button
                  onClick={handleDecrease}
                  type="button"
                  aria-label={quantity === 1 ? "Remove from cart" : "Decrease quantity"}
                  title={quantity === 1 ? "Remove from cart" : "Decrease quantity"}
                  className="w-7 h-7 flex items-center justify-center rounded-lg bg-white text-slate-700 hover:text-blue-600 hover:bg-blue-50/70 border border-slate-200/80 transition-all active:scale-90 cursor-pointer shadow-2xs"
                >
                  <Minus className="w-3.5 h-3.5" />
                </button>
                <span className="min-w-[28px] text-center text-sm font-bold text-blue-700 select-none px-1">
                  {quantity}
                </span>
                <button
                  onClick={handleIncrease}
                  type="button"
                  aria-label="Increase quantity"
                  title="Increase quantity"
                  className="w-7 h-7 flex items-center justify-center rounded-lg bg-blue-600 text-white hover:bg-blue-700 transition-all active:scale-90 cursor-pointer shadow-2xs shadow-blue-500/20"
                >
                  <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
                </button>
              </div>
            ) : (
              <button
                onClick={handleAddToCart}
                type="button"
                tabIndex={previewMode ? -1 : undefined}
                aria-disabled={previewMode || undefined}
                className={`px-4 py-2 rounded-xl text-sm font-semibold flex items-center gap-1.5 transition-all bg-blue-600 text-white shadow-xs shadow-blue-500/20 ${
                  previewMode
                    ? "cursor-default"
                    : "active:scale-95 cursor-pointer hover:bg-blue-700 active:bg-blue-800"
                }`}
              >
                <ShoppingBag className="w-4 h-4" />
                <span>Add to Cart</span>
              </button>
            )}
          </div>
      </div>
    </div>
  );
}
