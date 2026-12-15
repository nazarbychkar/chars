"use client";

import React, {
  createContext,
  useContext,
  useEffect,
  useState,
  ReactNode,
} from "react";
import { trackFbq } from "@/lib/fbq";
import { trackAnalyticsEvent } from "@/lib/analyticsTrack";
import { getLocaleFromPath } from "@/lib/i18n/config";
import {
  isSiteCurrency,
  resolveItemPrice,
  type SiteCurrency,
} from "@/lib/currency";

interface BasketItem {
  id: number;
  name: string;
  /** Price in UAH (from product.price) */
  price: number;
  /** Price in EUR (from product.price_eur), so cart/checkout can show selected currency */
  price_eur?: number | null;
  /** Price in USD (from product.price_usd) */
  price_usd?: number | null;
  currency?: SiteCurrency;
  size: string;
  quantity: number;
  imageUrl: string;
  color?: string;
  discount_percentage?: number | null;
  stock?: number; // Available stock for this size
  /** Weight of one unit in this size, grams */
  weight_grams?: number | null;
}

export type BasketCurrency = SiteCurrency;

interface BasketContextType {
  items: BasketItem[];
  /** User-selected currency; null = use locale default (UK→UAH, EN/DE→EUR) */
  currency: BasketCurrency | null;
  setCurrency: (c: BasketCurrency) => void;
  addItem: (item: BasketItem, onError?: (message: string) => void) => boolean;
  removeItem: (id: number, size: string) => void;
  updateQuantity: (id: number, size: string, quantity: number, onError?: (message: string) => void) => boolean;
  clearBasket: () => void;
}

const BasketContext = createContext<BasketContextType | undefined>(undefined);

const LOCAL_STORAGE_KEY = "basketItems";
const CURRENCY_STORAGE_KEY = "basketCurrency";

export function BasketProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<BasketItem[]>([]);
  const [currency, setCurrencyState] = useState<BasketCurrency | null>(null);

  // Load basket and currency from localStorage after hydration
  useEffect(() => {
    try {
      const saved = localStorage.getItem(LOCAL_STORAGE_KEY);
      if (saved) {
        setItems(JSON.parse(saved));
      }
      const savedCurrency = localStorage.getItem(CURRENCY_STORAGE_KEY);
      if (isSiteCurrency(savedCurrency)) {
        setCurrencyState(savedCurrency);
      } else if (typeof window !== "undefined") {
        // First visit: choose default currency based on locale in URL
        const path = window.location.pathname || "/";
        // Treat /en, /en/... or /de, /de/... as EUR; everything else as UAH
        const lowerPath = path.toLowerCase();
        const defaultCurrency: BasketCurrency =
          lowerPath === "/en" ||
          lowerPath.startsWith("/en/") ||
          lowerPath === "/de" ||
          lowerPath.startsWith("/de/")
            ? "EUR"
            : "UAH";
        setCurrencyState(defaultCurrency);
        try {
          localStorage.setItem(CURRENCY_STORAGE_KEY, defaultCurrency);
        } catch {
          // ignore write errors
        }
      }
    } catch {
      // Handle localStorage read errors
    }
  }, []);

  const setCurrency = (c: BasketCurrency) => {
    setCurrencyState(c);
    try {
      localStorage.setItem(CURRENCY_STORAGE_KEY, c);
    } catch {}
  };

  // Save basket items to localStorage whenever items change
  useEffect(() => {
    try {
      localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(items));
    } catch {
      // Handle localStorage write errors if needed
    }
  }, [items]);

  function addItem(newItem: BasketItem, onError?: (message: string) => void): boolean {
    let shouldAdd = true;
    let errorMessage = "";

    setItems((prevItems) => {
      const existingIndex = prevItems.findIndex(
        (i) =>
          i.id === newItem.id &&
          i.size === newItem.size &&
          i.color === newItem.color
      );

      if (existingIndex !== -1) {
        const existingItem = prevItems[existingIndex];
        const newQuantity = existingItem.quantity + newItem.quantity;

        if (existingItem.stock !== undefined && newQuantity > existingItem.stock) {
          const available = existingItem.stock - existingItem.quantity;
          errorMessage = available <= 0
            ? `На жаль, ви вже додали максимум доступної кількості цього товару. В наявності: ${existingItem.stock} шт.`
            : `На жаль, доступно лише ще ${available} шт. цього товару. В наявності: ${existingItem.stock} шт.`;
          shouldAdd = false;
          return prevItems;
        }

        const updated = [...prevItems];
        updated[existingIndex].quantity = newQuantity;
        return updated;
      }

      if (newItem.stock !== undefined && newItem.quantity > newItem.stock) {
        errorMessage = `На жаль, доступно лише ${newItem.stock} шт. цього товару.`;
        shouldAdd = false;
        return prevItems;
      }

      return [...prevItems, newItem];
    });

    if (!shouldAdd && onError && errorMessage) {
      setTimeout(() => onError(errorMessage), 0);
      return false;
    }

    if (shouldAdd) {
      const curr: SiteCurrency =
        currency && isSiteCurrency(currency) ? currency : "UAH";
      const unit = resolveItemPrice(
        curr,
        newItem.price,
        newItem.price_eur,
        newItem.price_usd
      );
      const value = Math.round(unit * newItem.quantity * 100) / 100;
      const locale =
        typeof window !== "undefined"
          ? getLocaleFromPath(window.location.pathname)
          : null;

      trackFbq("AddToCart", {
        content_ids: [String(newItem.id)],
        content_name: newItem.name,
        content_type: "product",
        value,
        currency: curr,
        num_items: newItem.quantity,
      });
      trackAnalyticsEvent({
        event_type: "add_to_cart",
        product_id: newItem.id,
        product_name: newItem.name,
        quantity: newItem.quantity,
        value,
        currency: curr,
        locale,
        meta: {
          size: newItem.size,
          color: newItem.color || null,
        },
      });
    }

    return shouldAdd;
  }

  function removeItem(id: number, size: string) {
    const removed = items.find((item) => item.id === id && item.size === size);
    setItems((prev) =>
      prev.filter((item) => item.id !== id || item.size !== size)
    );
    if (removed) {
      const curr: SiteCurrency =
        currency && isSiteCurrency(currency) ? currency : "UAH";
      const unit = resolveItemPrice(
        curr,
        removed.price,
        removed.price_eur,
        removed.price_usd
      );
      trackAnalyticsEvent({
        event_type: "remove_from_cart",
        product_id: removed.id,
        product_name: removed.name,
        quantity: removed.quantity,
        value: Math.round(unit * removed.quantity * 100) / 100,
        currency: curr,
        locale:
          typeof window !== "undefined"
            ? getLocaleFromPath(window.location.pathname)
            : null,
        meta: { size: removed.size, color: removed.color || null },
      });
    }
  }

  function updateQuantity(id: number, size: string, quantity: number, onError?: (message: string) => void): boolean {
    let shouldUpdate = true;
    let errorMessage = "";

    setItems((prev) => {
      return prev.map((item) => {
        if (item.id === id && item.size === size) {
          // Check stock availability
          if (item.stock !== undefined && quantity > item.stock) {
            errorMessage = `Максимальна кількість в наявності: ${item.stock} шт.`;
            shouldUpdate = false;
            return item;
          }
          return { ...item, quantity: Math.max(quantity, 1) };
        }
        return item;
      });
    });

    // Call error callback if needed (after setState, but immediately)
    if (!shouldUpdate && onError && errorMessage) {
      // Use setTimeout to ensure state update is processed first
      setTimeout(() => onError(errorMessage), 0);
    }
    
    return shouldUpdate;
  }

  function clearBasket() {
    setItems([]);
  }

  return (
    <BasketContext.Provider
      value={{ items, currency, setCurrency, addItem, removeItem, updateQuantity, clearBasket }}
    >
      {children}
    </BasketContext.Provider>
  );
}

export function useBasket() {
  const context = useContext(BasketContext);
  if (!context) {
    throw new Error("useBasket must be used within a BasketProvider");
  }
  return context;
}
