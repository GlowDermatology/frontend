import "server-only";

import {
  apiWishlist,
  apiWishlistAdd,
  apiWishlistIds,
  apiWishlistRemove,
} from "@/data/api/customer/wishlist";
import { mapProductPage } from "@/data/api/customer/mappers";
import { isApiError } from "@/data/api/errors";
import { dataSource } from "@/data/source";
import type { ShopPage, ShopProductCard } from "@/domain/shop";
import { serverEnv } from "@/lib/env.server";
import type { Locale } from "@/lib/i18n/locales";

/**
 * The saved products seam (contract §2.16). `api` calls the customer API; `mock` keeps one
 * in-memory set for the demo customer (the storefront has no fixtures, so the saved page itself
 * is api-only; the hearts and their store work in both modes). Throws `ApiError` in api mode;
 * the mock throws the same codes through `MockWishlistError`.
 */

/** The API's `WISHLIST_MAX_ITEMS`. */
export const WISHLIST_LIMIT = 200;

export class MockWishlistError extends Error {
  constructor(
    readonly code: "not_found" | "wishlist_full",
    readonly status: 404 | 409,
  ) {
    super(code);
    this.name = "MockWishlistError";
  }
}

const mockSaved = new Set<number>();

/** Saved product ids, newest first. */
export async function readWishlistIds(locale: Locale): Promise<number[]> {
  if ((await dataSource()) === "mock") return [...mockSaved].reverse();
  const { data } = await apiWishlistIds(locale);
  return data.ids;
}

export async function saveToWishlist(locale: Locale, productId: number): Promise<void> {
  if ((await dataSource()) === "mock") {
    if (productId > 100_000) throw new MockWishlistError("not_found", 404);
    if (!mockSaved.has(productId) && mockSaved.size >= WISHLIST_LIMIT) {
      throw new MockWishlistError("wishlist_full", 409);
    }
    mockSaved.add(productId);
    return;
  }
  await apiWishlistAdd(locale, productId);
}

export async function removeFromWishlist(locale: Locale, productId: number): Promise<void> {
  if ((await dataSource()) === "mock") {
    mockSaved.delete(productId);
    return;
  }
  await apiWishlistRemove(locale, productId);
}

/** One page of saved products (the catalog's own card, newest saved first). */
export async function readWishlistPage(
  locale: Locale,
  page: number,
): Promise<ShopPage<ShopProductCard>> {
  if ((await dataSource()) === "mock") {
    return { items: [], total: 0, page: 1, pageCount: 1, pageSize: 20 };
  }
  const { data } = await apiWishlist(locale, page);
  return mapProductPage(data, serverEnv.mediaHosts());
}

/** Whether an error is the API's (or the mock's) "wishlist is full". */
export function isWishlistFull(error: unknown): boolean {
  return (
    (isApiError(error) && error.status === 409 && error.code === "wishlist_full") ||
    (error instanceof MockWishlistError && error.code === "wishlist_full")
  );
}
