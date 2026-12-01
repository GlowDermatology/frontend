"use client";

import { useSyncExternalStore } from "react";

import { SHOP_REFRESH_PATH } from "@/data/customer-auth/proxy-decision";
import { addWishlistItem, loadWishlistIds, removeWishlistItem } from "@/data/shop/wishlist.actions";
import { refreshSessionAt } from "@/lib/actions/action-client";
import { track } from "@/lib/analytics/track";
import type { Locale } from "@/lib/i18n/locales";

import { browserShopEnv, readShopCsrf, runShopAction } from "../shared/action-client";
import {
  EMPTY_WISHLIST,
  createWishlistController,
  isSaved,
  type ToggleOutcome,
  type WishlistState,
} from "./wishlist-state";

/**
 * The visitor's saved products, shared by every heart, the header badge and the saved page: one
 * external store per browser tab, filled once after sign-in (`<WishlistSync>`), flipped
 * optimistically by `toggleWishlist`. The language only matters for the API's error messages, so
 * the store keeps the last one a heart used.
 */

let locale: Locale = "uz";

async function loadIds() {
  const attempt = () => loadWishlistIds({ locale, csrf: readShopCsrf() });
  let result = await attempt();
  if (!result.ok && result.code === "session_expired") {
    // One quiet refresh and retry (no redirect: nobody asked for this read).
    if (await refreshSessionAt(SHOP_REFRESH_PATH, browserShopEnv())) result = await attempt();
  }
  return result.ok ? result.data : null;
}

const controller = createWishlistController({
  load: loadIds,
  change: async (id, saved) => {
    const result = await runShopAction(locale, (csrf) =>
      saved
        ? addWishlistItem({ locale, productId: id, csrf })
        : removeWishlistItem({ locale, productId: id, csrf }),
    );
    return result.ok ? { ok: true } : { ok: false, code: result.code };
  },
});

export const wishlistStore = {
  subscribe: controller.subscribe,
  getSnapshot: controller.getSnapshot,
  getServerSnapshot: () => EMPTY_WISHLIST,
};

export function useWishlist(): WishlistState {
  return useSyncExternalStore(
    wishlistStore.subscribe,
    wishlistStore.getSnapshot,
    wishlistStore.getServerSnapshot,
  );
}

export function loadWishlist(forLocale: Locale): void {
  locale = forLocale;
  controller.ensureLoaded();
}

export function resetWishlist(): void {
  controller.reset();
}

/** Flips one product (or sets it, with `to`); the outcome says what to announce. */
export async function setWishlisted(
  productId: number,
  to: boolean | "toggle",
  forLocale: Locale,
): Promise<ToggleOutcome> {
  locale = forLocale;
  const wanted = to === "toggle" ? !isSaved(controller.getSnapshot(), productId) : to;
  const outcome = await controller.set(productId, wanted);
  if (outcome.ok && outcome.changed) {
    track(wanted ? "wishlist_add" : "wishlist_remove", { product_id: productId });
  }
  return outcome;
}
