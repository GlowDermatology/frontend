import { isActiveSearch, normalizeSearch, SEARCH_MAX_LENGTH } from "../routing/catalog-query";

/** Response header the route sets when the API could not answer (the box shows a quiet row). */
export const SUGGEST_UNAVAILABLE_HEADER = "x-gd-suggest";
export const SUGGEST_UNAVAILABLE_VALUE = "unavailable";
/** Same-origin path of the suggest route. */
export const SUGGEST_PATH = "/api/shop/suggest";

/**
 * The term the API is asked about: trimmed, whitespace collapsed, control characters removed, at
 * most 64 characters; `null` when it is shorter than 2 characters (no request is made at all).
 * One function for the route and the browser's cache key, so both agree on what "the same query" is.
 */
export function suggestTermOf(raw: string | null | undefined): string | null {
  const q = normalizeSearch(raw ?? "");
  return isActiveSearch(q) ? q : null;
}

export { SEARCH_MAX_LENGTH };
