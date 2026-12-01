import type { Route } from "next";

import type { ProductListQuery } from "@/data/products";
import { ATTRIBUTE_SLUG_PATTERN } from "@/domain/attribute";
import { CATEGORY_SLUG_PATTERN } from "@/domain/category";
import {
  DEFAULT_PRODUCT_PAGE_SIZE,
  PRODUCT_PAGE_SIZES,
  STOCK_FILTERS,
  type ProductStatus,
} from "@/domain/product";

import {
  firstParam,
  oneOf,
  positiveInt,
  toQueryString,
  type SearchParams,
  parseSearchParam,
} from "../shared/url-state";

export const PRODUCTS_PAGE_SIZE = DEFAULT_PRODUCT_PAGE_SIZE;
export const PRODUCTS_PAGE_SIZES = PRODUCT_PAGE_SIZES;

const STATUSES: ReadonlyArray<ProductStatus> = ["active", "hidden"];
const PROMOS = ["yes", "no"] as const;
const SORTS = ["default", "name_asc", "name_desc"] as const;

/** A category slug (`^[a-z0-9-]{2,40}$`) or `none`; anything else is ignored. */
export function parseCategoryParam(value: string | undefined): string | undefined {
  if (!value) return undefined;
  return value === "none" || CATEGORY_SLUG_PATTERN.test(value) ? value : undefined;
}

/**
 * Drops a category slug that is not among `categories` (a bookmarked filter
 * for a deleted or renamed category): the API answers 400 `invalid_choice`
 * for it, so both modes show the unfiltered board instead. `none` is kept.
 */
export function withKnownCategory<Q extends { category?: string }>(
  query: Q,
  categories: ReadonlyArray<{ slug: string }>,
): Q {
  if (!query.category || query.category === "none") return query;
  if (categories.some((category) => category.slug === query.category)) return query;
  return { ...query, category: undefined };
}

/**
 * `?q=&category=&status=&promo=&stock=low|out&new=1&sort=&page=&size=`. The legacy `out=1` (the
 * dashboard's old link) reads as `stock=out`; a malformed value is dropped.
 */
/** A brand slug (`^[a-z0-9-]{2,40}$`) or `none`; anything else is ignored. */
export function parseBrandParam(value: string | undefined): string | undefined {
  if (!value) return undefined;
  return value === "none" || ATTRIBUTE_SLUG_PATTERN.test(value) ? value : undefined;
}

/**
 * Drops a brand slug that is not among `brands` (a bookmarked filter for a deleted brand): the
 * API answers 400 `invalid_choice` for it, so both modes show the unfiltered list instead.
 * `none` is kept.
 */
export function withKnownBrand<Q extends { brand?: string }>(
  query: Q,
  brands: ReadonlyArray<{ slug: string }>,
): Q {
  if (!query.brand || query.brand === "none") return query;
  if (brands.some((brand) => brand.slug === query.brand)) return query;
  return { ...query, brand: undefined };
}

export function parseProductQuery(params: SearchParams): ProductListQuery {
  const size = positiveInt(firstParam(params, "size"), PRODUCTS_PAGE_SIZE);
  const stock =
    oneOf(firstParam(params, "stock"), STOCK_FILTERS) ??
    (firstParam(params, "out") === "1" ? "out" : undefined);
  return {
    q: parseSearchParam(firstParam(params, "q")),
    category: parseCategoryParam(firstParam(params, "category")),
    brand: parseBrandParam(firstParam(params, "brand")),
    status: oneOf(firstParam(params, "status"), STATUSES),
    promo: oneOf(firstParam(params, "promo"), PROMOS),
    stock,
    onlyNew: firstParam(params, "new") === "1",
    sort: oneOf(firstParam(params, "sort"), SORTS) ?? "default",
    page: positiveInt(firstParam(params, "page"), 1),
    pageSize: (PRODUCTS_PAGE_SIZES as ReadonlyArray<number>).includes(size)
      ? size
      : PRODUCTS_PAGE_SIZE,
  };
}

/** URL for a query, omitting defaults so links stay short. */
export function productListHref(query: Partial<ProductListQuery>, base = "/admin/products"): Route {
  return `${base}${toQueryString({
    q: query.q,
    category: query.category,
    brand: query.brand,
    status: query.status,
    promo: query.promo,
    stock: query.stock,
    new: query.onlyNew,
    sort: query.sort && query.sort !== "default" ? query.sort : undefined,
    page: query.page && query.page > 1 ? query.page : undefined,
    size: query.pageSize && query.pageSize !== PRODUCTS_PAGE_SIZE ? query.pageSize : undefined,
  })}` as Route;
}

export function hasActiveProductFilters(query: ProductListQuery): boolean {
  return Boolean(
    query.q ||
    query.category ||
    query.brand ||
    query.status ||
    query.promo ||
    query.stock ||
    query.onlyNew,
  );
}
