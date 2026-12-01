/**
 * The catalog's URL state, `?q=&category=&brand=&skin=&concern=&min=&max=&sort=&stock=1&size=40&page=2`. The
 * parameter names are the same in every language, so a link keeps its
 * filters after a language switch. Parsing is
 * strict and total: anything malformed is dropped, never an error, because
 * these values come from any link on the internet. Pure; unit-tested.
 */

export const CATALOG_SORTS = ["default", "price", "-price", "name"] as const;
export type CatalogSort = (typeof CATALOG_SORTS)[number];

/** The grid's page sizes (the API allows 20, 40, 50 and 60); 20 is the default. */
export const CATALOG_PAGE_SIZES = [20, 40, 60] as const;
export type CatalogPageSize = (typeof CATALOG_PAGE_SIZES)[number];
export const CATALOG_PAGE_SIZE: CatalogPageSize = 20;
/** At most this many values per attribute facet (the API's limit). */
export const MAX_FACET_VALUES = 10;
/** Largest price accepted in the URL, in so‘m. */
const MAX_PRICE = 999_999_999;
/** The API cuts a search at 64 characters (§2.3); so do we, before it reaches the URL or the cache key. */
export const SEARCH_MAX_LENGTH = 64;
/** Shorter queries are ignored by the API (§2.3). */
export const SEARCH_MIN_LENGTH = 2;
const MAX_PAGE = 500;
const SLUG = /^[a-z0-9][a-z0-9-]{0,99}$/;

export interface CatalogQuery {
  /** Normalised search text ("" = no search). */
  q: string;
  category: string | null;
  sort: CatalogSort;
  inStock: boolean;
  /** Brand slugs (sorted, unique, at most ten); OR within the facet. */
  brands: string[];
  skinTypes: string[];
  concerns: string[];
  /** Price range in so‘m; `null` = open end. `priceMin <= priceMax` when both are set. */
  priceMin: number | null;
  priceMax: number | null;
  size: CatalogPageSize;
  page: number;
}

export const EMPTY_CATALOG_QUERY: CatalogQuery = {
  q: "",
  category: null,
  sort: "default",
  inStock: false,
  brands: [],
  skinTypes: [],
  concerns: [],
  priceMin: null,
  priceMax: null,
  size: CATALOG_PAGE_SIZE,
  page: 1,
};

type SearchParamValue = string | string[] | undefined;
export type RawSearchParams = Record<string, SearchParamValue>;

function first(value: SearchParamValue): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

/**
 * Search text as typed, made safe for the URL and the API: Unicode NFC (so a
 * decomposed "o‘" from a phone keyboard matches), control characters
 * removed, whitespace collapsed, cut at 64 characters without splitting a
 * surrogate pair. The Uzbek o‘/g‘ mark is left as typed (`'`, `‘`, `’`, `ʻ`,
 * `ʼ`, `` ` ``): the API folds every spelling to one character (§2.3,
 * open question GC-1), and keeping the user's spelling keeps the input box
 * showing exactly what they typed.
 */
export function normalizeSearch(input: string | undefined): string {
  if (!input) return "";
  const cleaned = input
    .normalize("NFC")
    .replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200d\u2028\u2029\ufeff]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return Array.from(cleaned).slice(0, SEARCH_MAX_LENGTH).join("").trim();
}

/**
 * A comma-separated list of slugs: malformed entries dropped, lower-cased,
 * deduplicated, sorted (so one filter set has one URL), at most ten.
 */
export function parseSlugList(value: SearchParamValue): string[] {
  const raw = first(value);
  if (!raw) return [];
  const slugs = raw
    .split(",")
    .map((part) => part.trim().toLowerCase())
    .filter((part) => SLUG.test(part));
  return [...new Set(slugs)].sort().slice(0, MAX_FACET_VALUES);
}

function parsePrice(value: SearchParamValue): number | null {
  const raw = first(value);
  if (!raw || !/^\d{1,9}$/.test(raw)) return null;
  return Math.min(Number(raw), MAX_PRICE);
}

function parseSize(value: SearchParamValue): CatalogPageSize {
  const raw = first(value);
  const found = CATALOG_PAGE_SIZES.find((size) => String(size) === raw);
  return found ?? CATALOG_PAGE_SIZE;
}

export function parseCatalogQuery(params: RawSearchParams): CatalogQuery {
  const q = normalizeSearch(first(params.q));
  const rawCategory = first(params.category)?.trim().toLowerCase();
  const category = rawCategory && SLUG.test(rawCategory) ? rawCategory : null;
  const rawSort = first(params.sort);
  const sort = (CATALOG_SORTS as ReadonlyArray<string>).includes(rawSort ?? "")
    ? (rawSort as CatalogSort)
    : "default";
  const inStock = first(params.stock) === "1";
  const rawPage = first(params.page);
  const parsedPage = rawPage && /^\d{1,4}$/.test(rawPage) ? Number(rawPage) : 1;
  const page = Math.min(Math.max(parsedPage, 1), MAX_PAGE);
  const priceMin = parsePrice(params.min);
  let priceMax = parsePrice(params.max);
  // A range that ends below its start is a hand-edited link: the upper bound is dropped.
  if (priceMin !== null && priceMax !== null && priceMax < priceMin) priceMax = null;
  return {
    q,
    category,
    sort,
    inStock,
    brands: parseSlugList(params.brand),
    skinTypes: parseSlugList(params.skin),
    concerns: parseSlugList(params.concern),
    priceMin,
    priceMax,
    size: parseSize(params.size),
    page,
  };
}

/** How many attribute and price filters are applied (the "Filters (n)" badge; not search, category, stock or sort). */
export function activeFilterCount(query: CatalogQuery): number {
  return (
    query.brands.length +
    query.skinTypes.length +
    query.concerns.length +
    (query.priceMin !== null || query.priceMax !== null ? 1 : 0)
  );
}

/** Whether the search is long enough for the API to apply it. */
export function isActiveSearch(q: string): boolean {
  return Array.from(q).length >= SEARCH_MIN_LENGTH;
}

/** URL parameters of a query (defaults omitted, so the canonical catalog URL has none). */
export function catalogSearchParams(
  query: Partial<CatalogQuery>,
): Record<string, string | undefined> {
  return {
    q: query.q ? query.q : undefined,
    category: query.category ?? undefined,
    sort: query.sort && query.sort !== "default" ? query.sort : undefined,
    brand: query.brands?.length ? query.brands.join(",") : undefined,
    skin: query.skinTypes?.length ? query.skinTypes.join(",") : undefined,
    concern: query.concerns?.length ? query.concerns.join(",") : undefined,
    min: query.priceMin != null ? String(query.priceMin) : undefined,
    max: query.priceMax != null ? String(query.priceMax) : undefined,
    stock: query.inStock ? "1" : undefined,
    size: query.size && query.size !== CATALOG_PAGE_SIZE ? String(query.size) : undefined,
    page: query.page && query.page > 1 ? String(query.page) : undefined,
  };
}

/** Query parameters of `GET catalog/products/` (§2.3). */
export function catalogApiQuery(
  query: CatalogQuery,
): Record<string, string | number | boolean | undefined> {
  return {
    search: isActiveSearch(query.q) ? query.q : undefined,
    category: query.category ?? undefined,
    ordering: query.sort === "default" ? undefined : query.sort,
    in_stock: query.inStock ? true : undefined,
    ...catalogFilterApiQuery(query),
    page: query.page > 1 ? query.page : undefined,
    page_size: query.size,
  };
}

/** The attribute and price filters as API parameters (shared by products and facets). */
function catalogFilterApiQuery(
  query: Pick<CatalogQuery, "brands" | "skinTypes" | "concerns" | "priceMin" | "priceMax">,
): Record<string, string | number | undefined> {
  return {
    brand: query.brands.length ? query.brands.join(",") : undefined,
    skin_type: query.skinTypes.length ? query.skinTypes.join(",") : undefined,
    concern: query.concerns.length ? query.concerns.join(",") : undefined,
    price_min: query.priceMin ?? undefined,
    price_max: query.priceMax ?? undefined,
  };
}

/** Query parameters of `GET catalog/facets/`: the product filters without ordering or paging. */
export function catalogFacetsApiQuery(
  query: CatalogQuery,
): Record<string, string | number | boolean | undefined> {
  return {
    search: isActiveSearch(query.q) ? query.q : undefined,
    category: query.category ?? undefined,
    in_stock: query.inStock ? true : undefined,
    ...catalogFilterApiQuery(query),
  };
}

/**
 * Whether a catalog URL is worth indexing: the plain list and its pages are;
 * a search, a sort, the in-stock toggle, an attribute or price filter and a
 * non-default page size are views of the same products (noindex, follow), and
 * a category filter has its own canonical page.
 */
export function isIndexableCatalogView(query: CatalogQuery): boolean {
  return (
    !query.q &&
    query.sort === "default" &&
    !query.inStock &&
    activeFilterCount(query) === 0 &&
    query.size === CATALOG_PAGE_SIZE
  );
}
