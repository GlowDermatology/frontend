"use server";

import { guardCustomerAction } from "@/data/customer-auth/session";
import type { ActionFailure, ActionResult } from "@/data/types";
import { isLocale, type Locale } from "@/lib/i18n/locales";

import { shopMessage, toShopFailure } from "./private";
import { MockWishlistError, readWishlistIds, removeFromWishlist, saveToWishlist } from "./wishlist";

/**
 * Saved-product actions (contract §2.16), for the hearts' external store
 * (`features/shop/wishlist/wishlist-store.ts`). Guarded by `guardCustomerAction`; the API calls
 * are naturally idempotent (`PUT`/`DELETE`), so they take no idempotency key. `wishlist_full`
 * (409) and `not_found` (404) keep their codes so the heart can say why it did not fill.
 */

function localeOf(value: unknown): Locale {
  return typeof value === "string" && isLocale(value) ? value : "uz";
}

function productIdOf(value: unknown): number | null {
  const number = Number(value);
  return Number.isInteger(number) && number > 0 && number < 2 ** 31 ? number : null;
}

function failureOf(error: unknown, locale: Locale): ActionFailure {
  if (error instanceof MockWishlistError) {
    return { ok: false, error: error.code, code: error.code };
  }
  return toShopFailure(error, locale);
}

export async function loadWishlistIds(input: {
  locale: string;
  csrf: string;
}): Promise<ActionResult<number[]>> {
  const locale = localeOf(input.locale);
  const guard = await guardCustomerAction(input.csrf);
  if (!guard.ok) return guard;
  try {
    return { ok: true, data: await readWishlistIds(locale) };
  } catch (error) {
    return failureOf(error, locale);
  }
}

export async function addWishlistItem(input: {
  locale: string;
  productId: number;
  csrf: string;
}): Promise<ActionResult<{ productId: number }>> {
  const locale = localeOf(input.locale);
  const guard = await guardCustomerAction(input.csrf);
  if (!guard.ok) return guard;
  const productId = productIdOf(input.productId);
  if (!productId) {
    return { ok: false, error: shopMessage(locale, "invalid"), code: "validation_error" };
  }
  try {
    await saveToWishlist(locale, productId);
    return { ok: true, data: { productId } };
  } catch (error) {
    return failureOf(error, locale);
  }
}

export async function removeWishlistItem(input: {
  locale: string;
  productId: number;
  csrf: string;
}): Promise<ActionResult<{ productId: number }>> {
  const locale = localeOf(input.locale);
  const guard = await guardCustomerAction(input.csrf);
  if (!guard.ok) return guard;
  const productId = productIdOf(input.productId);
  if (!productId) {
    return { ok: false, error: shopMessage(locale, "invalid"), code: "validation_error" };
  }
  try {
    await removeFromWishlist(locale, productId);
    return { ok: true, data: { productId } };
  } catch (error) {
    return failureOf(error, locale);
  }
}
