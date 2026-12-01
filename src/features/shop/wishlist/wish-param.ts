/**
 * The `?wish=<id>` a signed-out visitor carries through sign-in: the heart they tapped is
 * replayed when they come back (pure; unit-tested). Mirrors the product page's `?add=`.
 */

export const WISH_PARAM = "wish";

/** This page's path and query with `?wish=<id>` set (any earlier `wish` replaced). */
export function wishReturnPath(pathname: string, search: string, productId: number): string {
  const params = new URLSearchParams(search);
  params.set(WISH_PARAM, String(productId));
  return `${pathname}?${params.toString()}`;
}

/** The product id of a `?wish=` in `search`, or `null` (absent, not a positive whole number). */
export function readWishParam(search: string): number | null {
  const raw = new URLSearchParams(search).get(WISH_PARAM);
  if (raw === null || !/^[1-9]\d{0,9}$/.test(raw)) return null;
  return Number(raw);
}
