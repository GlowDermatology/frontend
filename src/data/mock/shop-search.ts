import type { CatalogFacets, CatalogSuggestions, FacetValue } from "@/domain/shop";
import type { Locale } from "@/lib/i18n/locales";
import { searchKey } from "@/lib/search";
import type { CatalogQuery } from "@/features/shop/routing/catalog-query";

import { PRODUCTS } from "./catalog";
import { CATEGORIES } from "./categories";

/**
 * Mock storefront search: the demo catalog, given brands, skin types and concerns, answers the two
 * search reads (`suggest`, `facets`) the way `catalog/suggest/` and `catalog/facets/` do. The
 * storefront pages themselves need the API (no fixtures), but the data seams work in both modes.
 */

type Names = Record<Locale, string>;

const BRANDS: Record<string, Names> = {
  avene: { uz: "Avène", ru: "Avène", en: "Avène" },
  "la-roche": { uz: "La Roche-Posay", ru: "La Roche-Posay", en: "La Roche-Posay" },
  vichy: { uz: "Vichy", ru: "Vichy", en: "Vichy" },
  cerave: { uz: "CeraVe", ru: "CeraVe", en: "CeraVe" },
};

const SKIN_TYPES: Record<string, Names> = {
  dry: { uz: "Quruq teri", ru: "Сухая кожа", en: "Dry skin" },
  oily: { uz: "Yog‘li teri", ru: "Жирная кожа", en: "Oily skin" },
  combination: {
    uz: "Kombinatsiyalangan teri",
    ru: "Комбинированная кожа",
    en: "Combination skin",
  },
  sensitive: { uz: "Sezgir teri", ru: "Чувствительная кожа", en: "Sensitive skin" },
};

const CONCERNS: Record<string, Names> = {
  acne: { uz: "Husnbuzar", ru: "Акне", en: "Acne" },
  pigmentation: { uz: "Pigmentatsiya", ru: "Пигментация", en: "Pigmentation" },
  "anti-age": { uz: "Yoshga qarshi", ru: "Антивозрастной уход", en: "Anti-ageing" },
  hydration: { uz: "Namlantirish", ru: "Увлажнение", en: "Hydration" },
};

interface MockShopProduct {
  id: number;
  slug: string;
  name: Names;
  price: number;
  available: number;
  category: string | null;
  brand: string;
  skinTypes: string[];
  concerns: string[];
}

function pick<T>(list: ReadonlyArray<T>, index: number): T {
  return list[index % list.length] as T;
}

const BRAND_SLUGS = Object.keys(BRANDS);
const SKIN_SLUGS = Object.keys(SKIN_TYPES);
const CONCERN_SLUGS = Object.keys(CONCERNS);

/** Active products only, attributes spread deterministically so every filter has something to show. */
const SHOP_PRODUCTS: ReadonlyArray<MockShopProduct> = PRODUCTS.filter(
  (product) => product.status === "active",
).map((product, index) => {
  const uz = product.texts.uz.name || product.billzName;
  return {
    id: index + 1,
    slug: product.slug,
    name: {
      uz,
      ru: product.texts.ru.name || uz,
      en: product.texts.en.name || uz,
    },
    price: product.price,
    available: product.stock,
    category: product.category,
    brand: pick(BRAND_SLUGS, index),
    skinTypes: [pick(SKIN_SLUGS, index), ...(index % 3 === 0 ? [pick(SKIN_SLUGS, index + 1)] : [])],
    concerns: [
      pick(CONCERN_SLUGS, index * 2),
      ...(index % 4 === 0 ? [pick(CONCERN_SLUGS, index + 1)] : []),
    ],
  };
});

const MIN_TERM = 2;

/** Whether the product satisfies every filter except the ones named in `skip` (OR within a facet, AND across). */
function matches(
  product: MockShopProduct,
  query: CatalogQuery,
  locale: Locale,
  skip: ReadonlySet<"brand" | "skin" | "concern" | "price">,
): boolean {
  if (query.q && searchKey(query.q).length >= MIN_TERM) {
    if (!searchKey(product.name[locale]).includes(searchKey(query.q))) return false;
  }
  if (query.category && product.category !== query.category) return false;
  if (query.inStock && product.available <= 0) return false;
  if (!skip.has("brand") && query.brands.length && !query.brands.includes(product.brand)) {
    return false;
  }
  if (
    !skip.has("skin") &&
    query.skinTypes.length &&
    !product.skinTypes.some((slug) => query.skinTypes.includes(slug))
  ) {
    return false;
  }
  if (
    !skip.has("concern") &&
    query.concerns.length &&
    !product.concerns.some((slug) => query.concerns.includes(slug))
  ) {
    return false;
  }
  if (!skip.has("price")) {
    if (query.priceMin !== null && product.price < query.priceMin) return false;
    if (query.priceMax !== null && product.price > query.priceMax) return false;
  }
  return true;
}

function facet(
  vocabulary: Record<string, Names>,
  products: ReadonlyArray<MockShopProduct>,
  slugsOf: (product: MockShopProduct) => ReadonlyArray<string>,
  selected: ReadonlyArray<string>,
  locale: Locale,
): FacetValue[] {
  return Object.entries(vocabulary)
    .map(([slug, names]) => ({
      slug,
      name: names[locale],
      count: products.filter((product) => slugsOf(product).includes(slug)).length,
    }))
    .filter((value) => value.count > 0 || selected.includes(value.slug));
}

/** `catalog/facets/` over the demo catalog: each facet counted with every other filter applied. */
export function mockFacets(locale: Locale, query: CatalogQuery): CatalogFacets {
  const without = (key: "brand" | "skin" | "concern" | "price") =>
    SHOP_PRODUCTS.filter((product) => matches(product, query, locale, new Set([key])));
  const priced = without("price");
  return {
    brands: facet(BRANDS, without("brand"), (p) => [p.brand], query.brands, locale),
    skinTypes: facet(SKIN_TYPES, without("skin"), (p) => p.skinTypes, query.skinTypes, locale),
    concerns: facet(CONCERNS, without("concern"), (p) => p.concerns, query.concerns, locale),
    price: priced.length
      ? {
          min: Math.min(...priced.map((product) => product.price)),
          max: Math.max(...priced.map((product) => product.price)),
        }
      : null,
  };
}

/** `catalog/suggest/`: names containing the term, prefix matches first; up to 6 products, 3 categories, 3 brands. */
export function mockSuggest(locale: Locale, q: string): CatalogSuggestions {
  const term = searchKey(q);
  if (term.length < MIN_TERM) return { products: [], categories: [], brands: [] };
  const rank = (name: string): number | null => {
    const key = searchKey(name);
    if (key.startsWith(term)) return 0;
    return key.includes(term) ? 1 : null;
  };
  const best = <T>(rows: ReadonlyArray<T>, nameOf: (row: T) => string, max: number): T[] =>
    rows
      .flatMap((row) => {
        const score = rank(nameOf(row));
        return score === null ? [] : [{ row, score }];
      })
      .sort((a, b) => a.score - b.score)
      .slice(0, max)
      .map(({ row }) => row);
  return {
    products: best(SHOP_PRODUCTS, (product) => product.name[locale], 6).map((product) => ({
      id: product.id,
      segment: product.slug,
      name: product.name[locale],
      price: product.price,
      thumb: null,
      available: product.available,
    })),
    categories: best(CATEGORIES, (category) => category.name[locale], 3).map((category) => ({
      slug: category.slug,
      name: category.name[locale],
    })),
    brands: best(Object.entries(BRANDS), ([, names]) => names[locale], 3).map(([slug, names]) => ({
      slug,
      name: names[locale],
    })),
  };
}
