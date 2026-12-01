import type { Route } from "next";

import type { CatalogFacets } from "@/domain/shop";
import type { Locale } from "@/lib/i18n/locales";

import { MAX_FACET_VALUES, catalogSearchParams, type CatalogQuery } from "./catalog-query";
import { shopHref, type ShopRoute } from "./routes";

/**
 * The catalog filter panel's rules, with no React in them: how a click changes the URL state, how
 * the price inputs and slider turn into a range, and which chips show. Pure; unit-tested.
 * All filter state lives in the URL; every change goes back to page 1.
 */

/** The fields a filter control may change. */
export type FilterPatch = Partial<
  Pick<
    CatalogQuery,
    | "brands"
    | "skinTypes"
    | "concerns"
    | "priceMin"
    | "priceMax"
    | "inStock"
    | "category"
    | "q"
    | "sort"
    | "size"
  >
>;

/** The query with `patch` applied and back on page 1. */
export function applyFilterPatch(query: CatalogQuery, patch: FilterPatch): CatalogQuery {
  return { ...query, ...patch, page: 1 };
}

/**
 * The URL of a view: the route's path plus the query's parameters. On a category page the
 * category is the path, so it is left out of the query string.
 */
export function viewHref(locale: Locale, route: ShopRoute, query: Partial<CatalogQuery>): Route {
  const params = catalogSearchParams(query);
  if (route.kind === "category") params.category = undefined;
  return shopHref(locale, route, params);
}

/** `slug` added to or removed from a facet's selection (sorted, at most ten). */
export function toggleSlug(list: ReadonlyArray<string>, slug: string): string[] {
  const next = list.includes(slug) ? list.filter((item) => item !== slug) : [...list, slug];
  return [...new Set(next)].sort().slice(0, MAX_FACET_VALUES);
}

export const FILTER_FACET_KEYS = ["brands", "skinTypes", "concerns"] as const;
export type FilterFacetKey = (typeof FILTER_FACET_KEYS)[number];

export interface FilterChip {
  /** Stable React key. */
  key: string;
  group: FilterFacetKey | "price";
  slug: string | null;
  /** The facet value's name (the price chip has none: the view formats the range). */
  name: string;
  /** What removing the chip changes. */
  patch: FilterPatch;
}

const FACET_OF: Record<FilterFacetKey, "brands" | "skinTypes" | "concerns"> = {
  brands: "brands",
  skinTypes: "skinTypes",
  concerns: "concerns",
};

/** The chips of the applied filters, in the panel's order; a value the facets do not name shows its slug. */
export function filterChips(query: CatalogQuery, facets: CatalogFacets): FilterChip[] {
  const chips: FilterChip[] = [];
  for (const group of FILTER_FACET_KEYS) {
    for (const slug of query[group]) {
      const name = facets[FACET_OF[group]].find((value) => value.slug === slug)?.name ?? slug;
      chips.push({
        key: `${group}:${slug}`,
        group,
        slug,
        name,
        patch: { [group]: query[group].filter((item) => item !== slug) },
      });
    }
  }
  if (query.priceMin !== null || query.priceMax !== null) {
    chips.push({
      key: "price",
      group: "price",
      slug: null,
      name: "",
      patch: { priceMin: null, priceMax: null },
    });
  }
  return chips;
}

/** A patch that clears every attribute and price filter (not search, category, stock or sort). */
export const CLEAR_FILTERS: FilterPatch = {
  brands: [],
  skinTypes: [],
  concerns: [],
  priceMin: null,
  priceMax: null,
};

export interface PriceDraft {
  /** Digits as typed; `""` = no bound. */
  min: string;
  max: string;
}

export type PriceResult =
  | { ok: true; priceMin: number | null; priceMax: number | null }
  | { ok: false; reason: "range" | "number" };

const DIGITS = /^\d{1,9}$/;

function readBound(text: string): number | null | "bad" {
  const clean = text.replace(/[\s ,]/g, "");
  if (clean === "") return null;
  return DIGITS.test(clean) ? Number(clean) : "bad";
}

/**
 * The price range a draft stands for. Empty or equal-to-the-edge bounds mean "no bound" (the
 * URL stays short and the range follows the catalog as it changes); something that is not a whole
 * number, or a minimum above the maximum, is refused with a reason (the panel shows it and does
 * not apply the range).
 */
export function resolvePriceDraft(
  draft: PriceDraft,
  bounds: { min: number; max: number } | null,
): PriceResult {
  const min = readBound(draft.min);
  const max = readBound(draft.max);
  if (min === "bad" || max === "bad") return { ok: false, reason: "number" };
  if (min !== null && max !== null && min > max) return { ok: false, reason: "range" };
  return {
    ok: true,
    priceMin: min !== null && bounds && min <= bounds.min ? null : min,
    priceMax: max !== null && bounds && max >= bounds.max ? null : max,
  };
}

/** The draft shown for a URL range. */
export function draftOf(query: Pick<CatalogQuery, "priceMin" | "priceMax">): PriceDraft {
  return {
    min: query.priceMin === null ? "" : String(query.priceMin),
    max: query.priceMax === null ? "" : String(query.priceMax),
  };
}

/** The slider's step: coarse for a wide range, 1 so‘m for a narrow one. */
export function priceStep(bounds: { min: number; max: number }): number {
  const span = bounds.max - bounds.min;
  if (span >= 500_000) return 5_000;
  if (span >= 20_000) return 1_000;
  return 1;
}

/** The slider's two values for a draft, kept inside the bounds and in order. */
export function sliderValues(
  draft: PriceDraft,
  bounds: { min: number; max: number },
): [number, number] {
  const clamp = (value: number) => Math.min(Math.max(value, bounds.min), bounds.max);
  const min = readBound(draft.min);
  const max = readBound(draft.max);
  const low = clamp(typeof min === "number" ? min : bounds.min);
  const high = clamp(typeof max === "number" ? max : bounds.max);
  return low <= high ? [low, high] : [high, high];
}

/** Whether the facets offer anything to choose from (an API without facets hides the panel). */
export function hasFacets(facets: CatalogFacets): boolean {
  return (
    facets.brands.length > 0 ||
    facets.skinTypes.length > 0 ||
    facets.concerns.length > 0 ||
    facets.price !== null
  );
}
