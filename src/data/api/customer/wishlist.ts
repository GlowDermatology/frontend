import "server-only";

import type { Locale } from "@/lib/i18n/locales";

import { customerFetch } from "./client";
import type { ApiCustomerProductPage } from "./types";
import type { components } from "../schema";

/**
 * The customer's saved products (contract §2.16, **C** routes): the saved cards, the id set the
 * hearts read, and the idempotent `PUT` / `DELETE` of one product. Every function throws
 * `ApiError` (404 `not_found` for an unknown product, 409 `wishlist_full` at the limit).
 */

export type ApiWishlistIds = components["schemas"]["WishlistIds"];
export type ApiWishlistEntry = components["schemas"]["WishlistEntry"];

const BASE = "/api/v1/me/wishlist";

/** Page sizes the API accepts (`page_size` is 20 or 50, else 400). */
export const WISHLIST_PAGE_SIZE = 20;

export function apiWishlist(locale: Locale, page: number) {
  return customerFetch<ApiCustomerProductPage>(`${BASE}/`, {
    locale,
    auth: "session",
    query: { page, page_size: WISHLIST_PAGE_SIZE },
  });
}

export function apiWishlistIds(locale: Locale) {
  return customerFetch<ApiWishlistIds>(`${BASE}/ids/`, { locale, auth: "session" });
}

export function apiWishlistAdd(locale: Locale, productId: number) {
  return customerFetch<ApiWishlistEntry>(`${BASE}/${productId}/`, {
    method: "PUT",
    locale,
    auth: "session",
  });
}

export function apiWishlistRemove(locale: Locale, productId: number) {
  return customerFetch<void>(`${BASE}/${productId}/`, {
    method: "DELETE",
    locale,
    auth: "session",
  });
}
