import { NextResponse, type NextRequest } from "next/server";

import { suggestCatalog } from "@/data/shop/catalog";
import { EMPTY_SUGGESTIONS } from "@/domain/shop";
import {
  SUGGEST_UNAVAILABLE_HEADER,
  SUGGEST_UNAVAILABLE_VALUE,
  suggestTermOf,
} from "@/features/shop/search/suggest-query";
import { isLocale } from "@/lib/i18n/locales";

/**
 * `GET /api/shop/suggest?q=…&locale=uz` — search-as-you-type for the storefront's search box.
 * The browser never calls Django: this route normalises the term (a term under 2 characters
 * answers the empty payload without calling the backend), asks the API on the visitor's behalf
 * (their IP is forwarded, so the API's own throttle counts them, not this server) and answers
 * JSON that shared caches may keep for 30 s.
 *
 * Never an error to the box: when the API fails the answer is 200 with the empty payload and
 * \`x-gd-suggest: unavailable\` (not cached), and the box shows one quiet row instead of
 * breaking the typing. A malformed \`locale\` falls back to Uzbek.
 */

const CACHEABLE = { "Cache-Control": "public, s-maxage=30, stale-while-revalidate=60" } as const;
const NO_STORE = { "Cache-Control": "no-store" } as const;

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const term = suggestTermOf(params.get("q"));
  if (!term) return NextResponse.json(EMPTY_SUGGESTIONS, { headers: CACHEABLE });
  const rawLocale = params.get("locale") ?? "uz";
  const locale = isLocale(rawLocale) ? rawLocale : "uz";
  try {
    return NextResponse.json(await suggestCatalog(locale, term), { headers: CACHEABLE });
  } catch (error) {
    console.error("[shop] suggestions unavailable", error);
    return NextResponse.json(EMPTY_SUGGESTIONS, {
      headers: { ...NO_STORE, [SUGGEST_UNAVAILABLE_HEADER]: SUGGEST_UNAVAILABLE_VALUE },
    });
  }
}
