import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import type { CatalogFacets } from "@/domain/shop";

import { en } from "../content/en";
import { uz } from "../content/uz";
import { EMPTY_CATALOG_QUERY, type CatalogQuery } from "../routing/catalog-query";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
}));

const { AppliedFilters, CatalogFilterSidebar } = await import("./catalog-filters");
const { SearchBox } = await import("./search-box");

const facets: CatalogFacets = {
  brands: Array.from({ length: 8 }, (_, index) => ({
    slug: `brand-${index}`,
    name: `Brand ${index}`,
    count: index + 1,
  })),
  skinTypes: [{ slug: "oily", name: "Yog‘li teri", count: 3 }],
  concerns: [],
  price: { min: 10_000, max: 300_000 },
};

const base = {
  locale: "uz" as const,
  route: { kind: "catalog" as const },
  facets,
  copy: uz.filters,
};

describe("CatalogFilterSidebar (server markup)", () => {
  it("lists the facet sections with counts, folds long lists and shows the price range", () => {
    const html = renderToStaticMarkup(
      createElement(CatalogFilterSidebar, { ...base, query: EMPTY_CATALOG_QUERY }),
    );
    expect(html).toContain(uz.filters.brand);
    expect(html).toContain(uz.filters.skinType);
    // The empty concern facet is not drawn at all.
    expect(html).not.toContain(`>${uz.filters.concern}<`);
    expect(html).toContain("Brand 5");
    expect(html).not.toContain("Brand 6");
    expect(html).toContain("Yana 2 ta");
    expect(html).toContain(uz.filters.priceMin);
    expect(html).toContain('role="slider"');
    // No filters applied: no «clear all».
    expect(html).not.toContain(uz.filters.clearAll);
  });

  it("keeps a selected value that would be folded away, checks it and offers «clear all»", () => {
    const query: CatalogQuery = { ...EMPTY_CATALOG_QUERY, brands: ["brand-7"] };
    const html = renderToStaticMarkup(createElement(CatalogFilterSidebar, { ...base, query }));
    expect(html).toContain("Brand 7");
    expect(html).toMatch(/data-state="checked"/);
    expect(html).toContain(uz.filters.clearAll);
  });

  it("renders in English too", () => {
    const html = renderToStaticMarkup(
      createElement(CatalogFilterSidebar, {
        ...base,
        copy: en.filters,
        query: EMPTY_CATALOG_QUERY,
      }),
    );
    expect(html).toContain("Skin type");
    expect(html).toContain("2 more");
  });
});

describe("AppliedFilters (server markup)", () => {
  it("renders nothing without filters", () => {
    expect(
      renderToStaticMarkup(createElement(AppliedFilters, { ...base, query: EMPTY_CATALOG_QUERY })),
    ).toBe("");
  });

  it("renders a removable chip per filter, a price chip and «clear all»", () => {
    const query: CatalogQuery = {
      ...EMPTY_CATALOG_QUERY,
      brands: ["brand-1"],
      skinTypes: ["oily"],
      priceMin: 20_000,
    };
    const html = renderToStaticMarkup(createElement(AppliedFilters, { ...base, query }));
    expect(html).toContain("Brand 1");
    expect(html).toContain("Yog‘li teri");
    expect(html).toMatch(/20\s000/);
    expect(html).toContain(uz.filters.clearAll);
    expect(html.match(/<li/g)).toHaveLength(3);
  });
});

describe("SearchBox (server markup)", () => {
  const props = {
    locale: "uz" as const,
    action: "/katalog" as const,
    label: "Mahsulot qidirish",
    placeholder: "Qidirish…",
    submitLabel: "Qidirish",
    copy: uz.search,
  };

  it("is a plain GET form with a combobox input limited to 64 characters", () => {
    const html = renderToStaticMarkup(createElement(SearchBox, { ...props, variant: "header" }));
    expect(html).toContain('role="search"');
    expect(html).toContain('action="/katalog"');
    expect(html).toContain('name="q"');
    expect(html).toContain('role="combobox"');
    expect(html).toContain('aria-expanded="false"');
    expect(html).toContain('maxLength="64"');
    // The dropdown is closed on the server: no listbox, no recent searches.
    expect(html).not.toContain('role="listbox"');
  });

  it("carries hidden inputs through the page variant's submit", () => {
    const html = renderToStaticMarkup(
      createElement(SearchBox, {
        ...props,
        variant: "page",
        initialQuery: "krem",
        carry: { brand: "avene", sort: undefined },
      }),
    );
    expect(html).toContain('value="krem"');
    expect(html).toContain('type="hidden" name="brand" value="avene"');
    expect(html).not.toContain('name="sort"');
    expect(html).toContain(">Qidirish</button>");
  });
});
