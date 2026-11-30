"use client";

import React, { createContext, useContext, useSyncExternalStore } from "react";

export interface CartItem {
  id: string;
  title: string;
  slug?: string;
  description?: string;
  price: number;
  currency: string;
  imageUrl?: string;
  quantity: number;
}

interface CartContextType {
  cart: CartItem[];
  addToCart: (item: Omit<CartItem, "quantity"> & { quantity?: number }) => void;
  removeFromCart: (id: string) => void;
  updateQuantity: (id: string, deltaOrValue: number, isAbsolute?: boolean) => void;
  clearCart: () => void;
  totalItems: number;
  subtotal: number;
  vatAmount: number;
  totalAmount: number;
}

const CART_STORAGE_KEY = "paymenthub_cart";
const EMPTY_CART: CartItem[] = [];
const cartListeners = new Set<() => void>();
let cachedRawCart: string | null = null;
let cachedParsedCart: CartItem[] = EMPTY_CART;

function readCartSnapshot(): CartItem[] {
  if (typeof window === "undefined") return EMPTY_CART;
  try {
    const raw = localStorage.getItem(CART_STORAGE_KEY);
    if (raw === cachedRawCart) {
      return cachedParsedCart;
    }
    cachedRawCart = raw;
    if (!raw) {
      cachedParsedCart = EMPTY_CART;
      return cachedParsedCart;
    }
    const parsed: unknown = JSON.parse(raw);
    cachedParsedCart = Array.isArray(parsed) ? (parsed as CartItem[]) : EMPTY_CART;
    return cachedParsedCart;
  } catch (e) {
    console.error("Failed to load cart from localStorage", e);
    return EMPTY_CART;
  }
}

function writeCartSnapshot(nextCart: CartItem[]) {
  const serialized = JSON.stringify(nextCart);
  cachedRawCart = serialized;
  cachedParsedCart = nextCart;
  try {
    localStorage.setItem(CART_STORAGE_KEY, serialized);
  } catch (e) {
    console.error("Failed to save cart to localStorage", e);
  }
  cartListeners.forEach((listener) => listener());
}

function subscribeToCart(listener: () => void): () => void {
  cartListeners.add(listener);
  const handleStorage = (e: StorageEvent) => {
    if (e.key === CART_STORAGE_KEY || e.key === null) {
      listener();
    }
  };
  if (typeof window !== "undefined") {
    window.addEventListener("storage", handleStorage);
  }
  return () => {
    cartListeners.delete(listener);
    if (typeof window !== "undefined") {
      window.removeEventListener("storage", handleStorage);
    }
  };
}

const CartContext = createContext<CartContextType | undefined>(undefined);

export function CartProvider({ children }: { children: React.ReactNode }) {
  const cart = useSyncExternalStore(
    subscribeToCart,
    readCartSnapshot,
    () => EMPTY_CART
  );

  const addToCart = (product: Omit<CartItem, "quantity"> & { quantity?: number }) => {
    const prev = readCartSnapshot();
    const existingIndex = prev.findIndex((item) => item.id === product.id);
    const qtyToAdd = product.quantity || 1;
    if (existingIndex > -1) {
      const next = [...prev];
      next[existingIndex] = {
        ...next[existingIndex],
        quantity: next[existingIndex].quantity + qtyToAdd,
      };
      writeCartSnapshot(next);
      return;
    }
    writeCartSnapshot([...prev, { ...product, quantity: qtyToAdd }]);
  };

  const removeFromCart = (id: string) => {
    writeCartSnapshot(readCartSnapshot().filter((item) => item.id !== id));
  };

  const updateQuantity = (id: string, deltaOrValue: number, isAbsolute = false) => {
    const next = readCartSnapshot()
      .map((item) => {
        if (item.id === id) {
          const newQty = isAbsolute ? deltaOrValue : item.quantity + deltaOrValue;
          return { ...item, quantity: newQty };
        }
        return item;
      })
      .filter((item) => item.quantity > 0);
    writeCartSnapshot(next);
  };

  const clearCart = () => {
    cachedRawCart = null;
    cachedParsedCart = EMPTY_CART;
    try {
      localStorage.removeItem(CART_STORAGE_KEY);
    } catch (e) {
      console.error("Failed to clear cart from localStorage", e);
    }
    cartListeners.forEach((listener) => listener());
  };

  const totalItems = cart.reduce((acc, item) => acc + item.quantity, 0);
  const subtotal = Number(cart.reduce((acc, item) => acc + item.price * item.quantity, 0).toFixed(2));
  const vatAmount = Number((subtotal * 0.18).toFixed(2));
  const totalAmount = Number((subtotal + vatAmount).toFixed(2));

  return (
    <CartContext.Provider
      value={{
        cart,
        addToCart,
        removeFromCart,
        updateQuantity,
        clearCart,
        totalItems,
        subtotal,
        vatAmount,
        totalAmount,
      }}
    >
      {children}
    </CartContext.Provider>
  );
}

export function useCart() {
  const context = useContext(CartContext);
  if (!context) {
    throw new Error("useCart must be used within a CartProvider");
  }
  return context;
}

