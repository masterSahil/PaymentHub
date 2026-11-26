"use client";

import React from "react";
import { useCart } from "@/context/CartContext";
import { useAuth } from "@/context/AuthContext";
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
  inStock: boolean;
}

export default function ProductCard({ product }: { product: ProductItem }) {
  const { cart, addToCart, updateQuantity } = useCart();
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";
  const productId = product.id || product._id || product.slug;

  const cartItem = cart.find(
    (item) => item.id === productId || (product.slug && item.slug === product.slug)
  );
  const quantity = cartItem ? cartItem.quantity : 0;

  const handleAddToCart = () => {
    addToCart({
      id: productId,
      title: product.title,
      slug: product.slug,
      description: product.description,
      price: product.price,
      currency: product.currency || "INR",
      imageUrl: product.imageUrl,
    });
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
      {/* Product Image preview frame */}
      <div className="relative h-48 w-full rounded-xl overflow-hidden mb-4 bg-slate-50 border border-slate-100 flex items-center justify-center p-3 group-hover:bg-blue-50/30 transition-colors">
        {product.imageUrl ? (
          <img
            src={product.imageUrl}
            alt={product.title}
            className="w-full h-full object-contain group-hover:scale-105 transition-transform duration-300"
          />
        ) : (
          <div className="w-16 h-16 rounded-2xl bg-blue-100 text-blue-600 flex items-center justify-center font-black text-2xl">
            {product.title.charAt(0)}
          </div>
        )}

        {/* Badge if available */}
        {product.badge && (
          <span className="absolute top-3 left-3 px-2 py-0.5 rounded-md text-[10px] font-bold bg-blue-50 text-blue-700 border border-blue-200">
            {product.badge}
          </span>
        )}
      </div>

      {/* Info Content */}
      <div className="flex-1 flex flex-col">
        <div className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider mb-1">
          {product.category}
        </div>
        <h3 className="font-bold text-slate-900 text-sm mb-1.5 line-clamp-1 group-hover:text-blue-600 transition-colors">
          {product.title}
        </h3>
        <p className="text-slate-500 text-xs line-clamp-2 leading-relaxed mb-4">
          {product.description}
        </p>

          {/* Price & Action row */}
          <div className="mt-auto pt-3.5 flex items-center justify-between border-t border-slate-100">
            <div>
              <div className="text-[10px] text-slate-400 font-medium">Price in INR</div>
              <div className="text-slate-900 font-black text-base">
                ₹{product.price.toLocaleString("en-IN", { minimumFractionDigits: 2 })}
              </div>
            </div>

            {isAdmin ? (
              <span className="px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-slate-100 text-slate-500">
                {product.inStock ? "In Stock" : "Out of Stock"}
              </span>
            ) : !product.inStock ? (
              <span className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-slate-100 text-slate-400">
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
                <span className="min-w-[28px] text-center text-xs font-black text-blue-700 select-none px-1">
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
                className="px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all active:scale-95 cursor-pointer bg-blue-600 hover:bg-blue-700 active:bg-blue-800 text-white shadow-xs shadow-blue-500/20"
              >
                <ShoppingBag className="w-3.5 h-3.5" />
                <span>Add to Cart</span>
              </button>
            )}
          </div>
      </div>
    </div>
  );
}
