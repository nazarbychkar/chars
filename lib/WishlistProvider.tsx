"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { trackAnalyticsEvent } from "@/lib/analyticsTrack";
import { getLocaleFromPath } from "@/lib/i18n/config";

export type WishlistItem = {
  id: number;
  name: string;
  imageUrl?: string;
  price?: number;
  price_eur?: number | null;
  price_usd?: number | null;
  discount_percentage?: number | null;
};

type WishlistContextType = {
  items: WishlistItem[];
  has: (id: number) => boolean;
  toggle: (item: WishlistItem) => void;
  remove: (id: number) => void;
  clear: () => void;
};

const WishlistContext = createContext<WishlistContextType | undefined>(
  undefined
);

const STORAGE_KEY = "wishlistItems";

export function WishlistProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<WishlistItem[]>([]);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as WishlistItem[];
        if (Array.isArray(parsed)) setItems(parsed);
      }
    } catch {
      // ignore
    } finally {
      setHydrated(true);
    }
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
    } catch {
      // ignore
    }
  }, [items, hydrated]);

  const has = useCallback(
    (id: number) => items.some((item) => item.id === id),
    [items]
  );

  const toggle = useCallback((item: WishlistItem) => {
    const locale =
      typeof window !== "undefined"
        ? getLocaleFromPath(window.location.pathname)
        : null;
    const exists = items.some((x) => x.id === item.id);

    if (exists) {
      setItems((prev) => prev.filter((x) => x.id !== item.id));
      trackAnalyticsEvent({
        event_type: "wishlist_remove",
        product_id: item.id,
        product_name: item.name,
        locale,
      });
      return;
    }

    setItems((prev) =>
      [{ ...item }, ...prev.filter((x) => x.id !== item.id)].slice(0, 100)
    );
    trackAnalyticsEvent({
      event_type: "wishlist_add",
      product_id: item.id,
      product_name: item.name,
      value: item.price ?? null,
      locale,
    });
  }, [items]);

  const remove = useCallback(
    (id: number) => {
      const found = items.find((x) => x.id === id);
      setItems((prev) => prev.filter((x) => x.id !== id));
      if (found) {
        trackAnalyticsEvent({
          event_type: "wishlist_remove",
          product_id: found.id,
          product_name: found.name,
          locale:
            typeof window !== "undefined"
              ? getLocaleFromPath(window.location.pathname)
              : null,
        });
      }
    },
    [items]
  );

  const clear = useCallback(() => setItems([]), []);

  return (
    <WishlistContext.Provider value={{ items, has, toggle, remove, clear }}>
      {children}
    </WishlistContext.Provider>
  );
}

export function useWishlist() {
  const ctx = useContext(WishlistContext);
  if (!ctx) {
    throw new Error("useWishlist must be used within a WishlistProvider");
  }
  return ctx;
}
