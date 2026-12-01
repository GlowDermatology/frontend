"use client";

import { createLocalStore, useLocalStore } from "@/lib/storage/local-store";

/**
 * Recently viewed products (seam for package F4, which writes to it from the product page). The
 * store lives under `gd_recent_products`; the search box reads it to fill its empty state.
 * Newest first, at most `RECENT_PRODUCTS_MAX`. Until something writes, it is empty.
 */
export interface RecentProduct {
  id: number;
  /** URL segment of the product page. */
  slug: string;
  name: string;
  price: number;
  /** Optimisable thumbnail URL, or `null`. */
  image: string | null;
  /** Epoch milliseconds of the view. */
  at: number;
}

export const RECENT_PRODUCTS_KEY = "gd_recent_products";
export const RECENT_PRODUCTS_MAX = 12;

function isRecentProduct(value: unknown): value is RecentProduct {
  if (typeof value !== "object" || value === null) return false;
  const row = value as Record<string, unknown>;
  return (
    typeof row.id === "number" &&
    typeof row.slug === "string" &&
    row.slug.length > 0 &&
    typeof row.name === "string" &&
    typeof row.price === "number" &&
    (row.image === null || typeof row.image === "string") &&
    typeof row.at === "number"
  );
}

/** Keeps the readable rows, newest first, one per product, at most `RECENT_PRODUCTS_MAX`. */
export function cleanRecentProducts(value: unknown): RecentProduct[] | null {
  if (!Array.isArray(value)) return null;
  const seen = new Set<number>();
  const rows: RecentProduct[] = [];
  for (const row of value.filter(isRecentProduct).sort((a, b) => b.at - a.at)) {
    if (seen.has(row.id)) continue;
    seen.add(row.id);
    rows.push(row);
  }
  return rows.slice(0, RECENT_PRODUCTS_MAX);
}

const EMPTY: RecentProduct[] = [];

export const recentProductsStore = createLocalStore<RecentProduct[]>(RECENT_PRODUCTS_KEY, {
  version: 1,
  validate: cleanRecentProducts,
  fallback: EMPTY,
});

/** The recently viewed products (empty on the server and until F4 records views). */
export function useRecentlyViewed(): RecentProduct[] {
  return useLocalStore(recentProductsStore);
}

/** The list after viewing `entry`: it goes first, an earlier row of the same product is dropped, at most `RECENT_PRODUCTS_MAX` stay. */
export function withRecentProduct(
  rows: ReadonlyArray<RecentProduct>,
  entry: RecentProduct,
): RecentProduct[] {
  return [entry, ...rows.filter((row) => row.id !== entry.id)].slice(0, RECENT_PRODUCTS_MAX);
}

/** Records a product page view (newest first, deduplicated by product). */
export function recordRecentProduct(entry: Omit<RecentProduct, "at">, now = Date.now()): void {
  recentProductsStore.set((rows) => withRecentProduct(rows, { ...entry, at: now }));
}

/** Empties the list (the "Clear" button). */
export function clearRecentProducts(): void {
  recentProductsStore.clear();
}
