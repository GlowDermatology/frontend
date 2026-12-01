import type { Route } from "next";

import type { CatalogSuggestions } from "@/domain/shop";
import type { Locale } from "@/lib/i18n/locales";

import type { RecentProduct } from "../recent/recently-viewed";
import { shopHref, shopPath } from "../routing/routes";
import type { SuggestState } from "./search-suggest-controller";

/**
 * What the search box's dropdown lists, as plain data: sections of options, each with its link,
 * and the flat order the arrow keys walk. Pure, so the keyboard rules are unit-tested.
 */

export type SearchSectionKind = "products" | "categories" | "brands" | "all" | "recent" | "viewed";

export type SearchOption =
  | {
      kind: "product";
      id: string;
      href: Route;
      label: string;
      price: number;
      thumb: string | null;
      /** Units available; 0 = sold out. `null` when unknown (recently viewed). */
      available: number | null;
      productId: number;
    }
  | { kind: "category"; id: string; href: Route; label: string; slug: string }
  | { kind: "brand"; id: string; href: Route; label: string; slug: string }
  | { kind: "all"; id: string; href: Route; term: string }
  | { kind: "recent"; id: string; href: Route; term: string }
  | { kind: "clear-recent"; id: string };

export interface SearchSection {
  kind: SearchSectionKind;
  options: ReadonlyArray<SearchOption>;
}

export interface SearchModel {
  sections: ReadonlyArray<SearchSection>;
  /** Every option in display order. */
  flat: ReadonlyArray<SearchOption>;
}

const MAX_VIEWED_SHOWN = 4;

function build(sections: ReadonlyArray<SearchSection>): SearchModel {
  const kept = sections.filter((section) => section.options.length > 0);
  return { sections: kept, flat: kept.flatMap((section) => section.options) };
}

/**
 * The options for the box. With a searchable term: the suggestions of that term (products,
 * categories, brands) and a last "see all results" row. With an empty input: the recent searches
 * (and a "clear history" row) and the recently viewed products. One character: nothing.
 * Suggestions that answer an older term are not shown for the current one.
 */
export function buildSearchModel(input: {
  locale: Locale;
  /** The input's normalised term; `""` when empty. */
  term: string;
  /** Whether the term is long enough to search (2+ characters). */
  searchable: boolean;
  state: SuggestState;
  recentSearches: ReadonlyArray<string>;
  recentProducts: ReadonlyArray<RecentProduct>;
}): SearchModel {
  const { locale, term, searchable, state } = input;
  const catalog = (query: Record<string, string>): Route =>
    shopHref(locale, { kind: "catalog" }, query);

  if (searchable) {
    const current: CatalogSuggestions =
      state.term === term ? state.suggestions : { products: [], categories: [], brands: [] };
    return build([
      {
        kind: "products",
        options: current.products.map((product) => ({
          kind: "product" as const,
          id: `p-${product.id}`,
          href: shopPath(locale, { kind: "product", slug: product.segment }),
          label: product.name,
          price: product.price,
          thumb: product.thumb,
          available: product.available,
          productId: product.id,
        })),
      },
      {
        kind: "categories",
        options: current.categories.map((category) => ({
          kind: "category" as const,
          id: `c-${category.slug}`,
          href: shopPath(locale, { kind: "category", slug: category.slug }),
          label: category.name,
          slug: category.slug,
        })),
      },
      {
        kind: "brands",
        options: current.brands.map((brand) => ({
          kind: "brand" as const,
          id: `b-${brand.slug}`,
          href: catalog({ brand: brand.slug }),
          label: brand.name,
          slug: brand.slug,
        })),
      },
      {
        kind: "all",
        options: [{ kind: "all", id: "all", href: catalog({ q: term }), term }],
      },
    ]);
  }

  if (term !== "") return build([]);

  return build([
    {
      kind: "recent",
      options: [
        ...input.recentSearches.map((query, index) => ({
          kind: "recent" as const,
          id: `r-${index}`,
          href: catalog({ q: query }),
          term: query,
        })),
        ...(input.recentSearches.length > 0
          ? [{ kind: "clear-recent" as const, id: "clear-recent" }]
          : []),
      ],
    },
    {
      kind: "viewed",
      options: input.recentProducts.slice(0, MAX_VIEWED_SHOWN).map((product) => ({
        kind: "product" as const,
        id: `v-${product.id}`,
        href: shopPath(locale, { kind: "product", slug: product.slug }),
        label: product.name,
        price: product.price,
        thumb: product.image,
        available: null,
        productId: product.id,
      })),
    },
  ]);
}

/** The next active option for an arrow key: starts from "none", wraps at both ends. `-1` = none. */
export function nextActiveIndex(current: number, count: number, direction: "up" | "down"): number {
  if (count <= 0) return -1;
  if (current < 0 || current >= count) return direction === "down" ? 0 : count - 1;
  if (direction === "down") return (current + 1) % count;
  return (current - 1 + count) % count;
}

/** Fills `{name}` placeholders in a copy string. */
export function fillCopy(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (match, key: string) =>
    key in values ? String(values[key]) : match,
  );
}
