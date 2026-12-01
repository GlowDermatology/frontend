import { describe, expect, it } from "vitest";

import {
  EMPTY_CATALOG_QUERY,
  activeFilterCount,
  catalogApiQuery,
  catalogFacetsApiQuery,
  catalogSearchParams,
  isActiveSearch,
  isIndexableCatalogView,
  normalizeSearch,
  parseCatalogQuery,
  parseSlugList,
} from "./catalog-query";

describe("normalizeSearch", () => {
  it("keeps every spelling of the Uzbek o‘/g‘ mark as typed (the API folds them)", () => {
    for (const mark of ["'", "‘", "’", "ʻ", "ʼ", "`"]) {
      expect(normalizeSearch(`ko${mark}pik`)).toBe(`ko${mark}pik`);
    }
  });

  it("composes decomposed letters, collapses whitespace and strips control characters", () => {
    expect(normalizeSearch("  krem \n\t  spf\u0000 ")).toBe("krem spf");
    expect(normalizeSearch("é")).toBe("é");
    expect(normalizeSearch("a​b")).toBe("a b");
  });

  it("cuts at 64 characters without splitting a surrogate pair", () => {
    expect(normalizeSearch("x".repeat(100))).toHaveLength(64);
    const emoji = "😀".repeat(70);
    const cut = normalizeSearch(emoji);
    expect(Array.from(cut)).toHaveLength(64);
    expect(cut.endsWith("😀")).toBe(true);
  });

  it("answers an empty string for nothing", () => {
    expect(normalizeSearch(undefined)).toBe("");
    expect(normalizeSearch("   ")).toBe("");
  });
});

describe("parseCatalogQuery", () => {
  it("reads every parameter", () => {
    expect(
      parseCatalogQuery({
        q: "ko‘pik",
        category: "serums",
        sort: "-price",
        stock: "1",
        page: "3",
      }),
    ).toEqual({
      ...EMPTY_CATALOG_QUERY,
      q: "ko‘pik",
      category: "serums",
      sort: "-price",
      inStock: true,
      page: 3,
    });
  });

  it("drops malformed values instead of failing", () => {
    expect(
      parseCatalogQuery({
        category: "../etc",
        sort: "price; drop",
        stock: "yes",
        page: "-2",
      }),
    ).toEqual(EMPTY_CATALOG_QUERY);
    expect(parseCatalogQuery({ page: "99999" }).page).toBe(1);
    expect(parseCatalogQuery({ page: "9999" }).page).toBe(500);
    expect(parseCatalogQuery({ page: "0" }).page).toBe(1);
  });

  it("reads the attribute, price and size filters", () => {
    expect(
      parseCatalogQuery({
        brand: "la-roche,avene",
        skin: "oily",
        concern: "acne,pores",
        min: "50000",
        max: "250000",
        size: "40",
      }),
    ).toEqual({
      ...EMPTY_CATALOG_QUERY,
      brands: ["avene", "la-roche"],
      skinTypes: ["oily"],
      concerns: ["acne", "pores"],
      priceMin: 50000,
      priceMax: 250000,
      size: 40,
    });
  });

  it("cleans slug lists: lower-cased, deduplicated, sorted, malformed dropped, at most ten", () => {
    expect(parseSlugList("B, a,a,../x,,c d,B")).toEqual(["a", "b"]);
    const many = Array.from({ length: 15 }, (_, index) => `s${String(index).padStart(2, "0")}`);
    expect(parseSlugList(many.join(","))).toHaveLength(10);
    expect(parseSlugList(undefined)).toEqual([]);
    expect(parseSlugList(["x", "y"])).toEqual(["x"]);
  });

  it("falls back to the default page size for anything else", () => {
    for (const size of ["50", "0", "abc", "20.5", "", "100"]) {
      expect(parseCatalogQuery({ size }).size).toBe(20);
    }
    expect(parseCatalogQuery({ size: "60" }).size).toBe(60);
  });

  it("keeps only non-negative whole prices and drops an upper bound below the lower", () => {
    expect(parseCatalogQuery({ min: "-5", max: "1.5" })).toMatchObject({
      priceMin: null,
      priceMax: null,
    });
    expect(parseCatalogQuery({ min: "0" }).priceMin).toBe(0);
    expect(parseCatalogQuery({ min: "500", max: "100" })).toMatchObject({
      priceMin: 500,
      priceMax: null,
    });
    expect(parseCatalogQuery({ min: "100", max: "100" })).toMatchObject({
      priceMin: 100,
      priceMax: 100,
    });
    expect(parseCatalogQuery({ max: "99999999999" }).priceMax).toBeNull();
  });

  it("round-trips every filter through the URL parameters", () => {
    const query = {
      ...EMPTY_CATALOG_QUERY,
      q: "krem",
      category: "sun",
      brands: ["avene", "vichy"],
      skinTypes: ["dry"],
      concerns: ["acne"],
      priceMin: 10000,
      priceMax: 90000,
      sort: "price" as const,
      inStock: true,
      size: 60 as const,
      page: 2,
    };
    const params = catalogSearchParams(query);
    expect(params).toMatchObject({ brand: "avene,vichy", skin: "dry", min: "10000", size: "60" });
    const raw = Object.fromEntries(Object.entries(params).filter(([, v]) => v !== undefined));
    expect(parseCatalogQuery(raw)).toEqual(query);
  });

  it("takes the first of repeated parameters", () => {
    expect(parseCatalogQuery({ sort: ["name", "price"] }).sort).toBe("name");
  });
});

describe("catalogSearchParams / catalogApiQuery", () => {
  it("omits defaults so the plain catalog URL has no query", () => {
    expect(catalogSearchParams(EMPTY_CATALOG_QUERY)).toEqual({
      q: undefined,
      category: undefined,
      sort: undefined,
      stock: undefined,
      brand: undefined,
      skin: undefined,
      concern: undefined,
      min: undefined,
      max: undefined,
      size: undefined,
      page: undefined,
    });
  });

  it("maps to the API's parameter names and page size", () => {
    expect(
      catalogApiQuery({
        ...EMPTY_CATALOG_QUERY,
        q: "krem",
        category: "sun",
        sort: "price",
        inStock: true,
        page: 2,
      }),
    ).toEqual({
      search: "krem",
      category: "sun",
      ordering: "price",
      in_stock: true,
      page: 2,
      page_size: 20,
    });
  });

  it("maps the new filters and the page size to the API's names", () => {
    const query = {
      ...EMPTY_CATALOG_QUERY,
      brands: ["avene"],
      skinTypes: ["dry", "oily"],
      concerns: ["acne"],
      priceMin: 1000,
      priceMax: 5000,
      size: 40 as const,
    };
    expect(catalogApiQuery(query)).toMatchObject({
      brand: "avene",
      skin_type: "dry,oily",
      concern: "acne",
      price_min: 1000,
      price_max: 5000,
      page_size: 40,
    });
    expect(catalogFacetsApiQuery({ ...query, sort: "price", page: 3 })).toEqual({
      search: undefined,
      category: undefined,
      in_stock: undefined,
      brand: "avene",
      skin_type: "dry,oily",
      concern: "acne",
      price_min: 1000,
      price_max: 5000,
    });
  });

  it("counts attribute filters and the price range as one", () => {
    expect(activeFilterCount(EMPTY_CATALOG_QUERY)).toBe(0);
    expect(
      activeFilterCount({
        ...EMPTY_CATALOG_QUERY,
        brands: ["a", "b"],
        priceMax: 10,
        concerns: ["c"],
      }),
    ).toBe(4);
  });

  it("does not send a one-letter search (the API ignores it)", () => {
    expect(isActiveSearch("k")).toBe(false);
    expect(isActiveSearch("ko")).toBe(true);
    expect(catalogApiQuery({ ...EMPTY_CATALOG_QUERY, q: "k" }).search).toBeUndefined();
  });
});

describe("isIndexableCatalogView", () => {
  it("indexes the plain list and its pages only", () => {
    expect(isIndexableCatalogView(EMPTY_CATALOG_QUERY)).toBe(true);
    expect(isIndexableCatalogView({ ...EMPTY_CATALOG_QUERY, page: 4 })).toBe(true);
    expect(isIndexableCatalogView({ ...EMPTY_CATALOG_QUERY, q: "krem" })).toBe(false);
    expect(isIndexableCatalogView({ ...EMPTY_CATALOG_QUERY, sort: "name" })).toBe(false);
    expect(isIndexableCatalogView({ ...EMPTY_CATALOG_QUERY, inStock: true })).toBe(false);
    expect(isIndexableCatalogView({ ...EMPTY_CATALOG_QUERY, brands: ["avene"] })).toBe(false);
    expect(isIndexableCatalogView({ ...EMPTY_CATALOG_QUERY, priceMin: 0 })).toBe(false);
    expect(isIndexableCatalogView({ ...EMPTY_CATALOG_QUERY, size: 40 })).toBe(false);
  });
});
