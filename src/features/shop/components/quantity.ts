/**
 * Quantity rules of the product page's picker and the `?qty=` it carries through sign-in
 * (pure; unit-tested). The most a line can hold is the API's per-line cap (`maxQuantity`).
 */

/** The largest line the customer API accepts (`addCartItem` clamps to it too). */
export const QUANTITY_HARD_MAX = 99;

/** `value` as a whole number in `1..max` (a `max` below 1 still leaves 1). */
export function clampQuantity(value: number, max: number): number {
  const ceiling = Math.max(1, Math.min(QUANTITY_HARD_MAX, Math.floor(max)));
  if (!Number.isFinite(value)) return 1;
  return Math.min(ceiling, Math.max(1, Math.floor(value)));
}

/** The `?qty=` of a sign-in return: a whole number clamped to `1..max`, else 1. */
export function parseQtyParam(raw: string | null | undefined, max: number): number {
  if (raw === null || raw === undefined || !/^\d{1,4}$/.test(raw)) return 1;
  return clampQuantity(Number(raw), max);
}

/**
 * The page a signed-out visitor returns to after sign-in: this product page with `?add=<id>` and,
 * for more than one, `&qty=<n>`; the island replays the add from them.
 */
export function addReturnPath(productPath: string, productId: number, quantity: number): string {
  const joiner = productPath.includes("?") ? "&" : "?";
  const qty = quantity > 1 ? `&qty=${quantity}` : "";
  return `${productPath}${joiner}add=${productId}${qty}`;
}
