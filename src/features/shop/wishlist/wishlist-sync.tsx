"use client";

import { useEffect } from "react";

import type { Locale } from "@/lib/i18n/locales";

import { useShopSession } from "../account/session-context";
import { loadWishlist, resetWishlist } from "./wishlist-store";

/**
 * Keeps the saved-products store in step with the session (renders nothing): the id list is read
 * once after a signed-in visitor appears, and dropped when the session is gone, so one customer's
 * hearts never show for the next on a shared tab.
 */
export function WishlistSync({ locale }: { locale: Locale }) {
  const { signedInHint, summary } = useShopSession();
  const signedIn = signedInHint && summary?.signedIn !== false;
  useEffect(() => {
    if (signedIn) loadWishlist(locale);
    else resetWishlist();
  }, [signedIn, locale]);
  return null;
}
