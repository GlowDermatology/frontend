/**
 * Bulk actions on admin lists (orders: status; products: publish / hide / category / promo).
 * One request carries up to `BULK_MAX` ids; each row is applied in its own transaction on the
 * server, so a refusal fails that row only. The answer lists every row in request order.
 */

export const BULK_MAX = 50;

export interface BulkItemResult {
  id: number;
  ok: boolean;
  /** The refusal's error code; absent when `ok`. */
  code?: string;
  /** The refusal's message in the request language; absent when `ok`. */
  message?: string;
}

export interface BulkResult {
  results: BulkItemResult[];
  succeeded: number;
  failed: number;
}

export const PRODUCT_BULK_ACTIONS = [
  "publish",
  "hide",
  "set_category",
  "set_promo",
  "clear_promo",
] as const;
export type ProductBulkAction = (typeof PRODUCT_BULK_ACTIONS)[number];

/** What an action needs besides the ids. */
export interface ProductBulkInput {
  action: ProductBulkAction;
  /** A category slug: required for `set_category`. */
  category?: string;
}
