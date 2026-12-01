import { describe, expect, it } from "vitest";

import { EMPTY_FACETS, type CatalogFacets } from "@/domain/shop";

import {
  CLEAR_FILTERS,
  applyFilterPatch,
  draftOf,
  filterChips,
  hasFacets,
  priceStep,
  resolvePriceDraft,
  sliderValues,
  toggleSlug,
  viewHref,
} from "./catalog-filters";
import { EMPTY_CATALOG_QUERY } from "./catalog-query";

const facets: CatalogFacets = {
  brands: [{ slug: "avene", name: "Avène", count: 4 }],
  skinTypes: [{ slug: "oily", name: "Yog‘li teri", count: 2 }],
  concerns: [],
  price: { min: 10_000, max: 300_000 },
};

describe("applyFilterPatch / viewHref", () => {
  it("applies a patch and returns to page 1", () => {
    const next = applyFilterPatch({ ...EMPTY_CATALOG_QUERY, page: 4 }, { brands: ["avene"] });
    expect(next.page).toBe(1);
    expect(next.brands).toEqual(["avene"]);
  });

  it("builds the catalog URL with every filter and keeps the language", () => {
    const query = { ...EMPTY_CATALOG_QUERY, brands: ["avene"], priceMin: 5000, size: 40 as const };
    expect(viewHref("uz", { kind: "catalog" }, query)).toBe(
      "/katalog?brand=avene&min=5000&size=40",
    );
    expect(viewHref("en", { kind: "catalog" }, query)).toBe(
      "/en/catalog?brand=avene&min=5000&size=40",
    );
  });

  it("leaves the category out of the query on a category page (it is the path)", () => {
    expect(
      viewHref(
        "uz",
        { kind: "category", slug: "sun" },
        { ...EMPTY_CATALOG_QUERY, category: "sun", brands: ["avene"] },
      ),
    ).toBe("/kategoriyalar/sun?brand=avene");
  });
});

describe("toggleSlug", () => {
  it("adds and removes, sorted, at most ten", () => {
    expect(toggleSlug(["b"], "a")).toEqual(["a", "b"]);
    expect(toggleSlug(["a", "b"], "a")).toEqual(["b"]);
    const ten = Array.from({ length: 10 }, (_, index) => `s${String(index).padStart(2, "0")}`);
    expect(toggleSlug(ten, "zz")).toHaveLength(10);
  });
});

describe("filterChips", () => {
  it("lists a chip per value in the panel's order, named from the facets", () => {
    const chips = filterChips(
      {
        ...EMPTY_CATALOG_QUERY,
        brands: ["avene"],
        skinTypes: ["oily", "ghost"],
        priceMax: 90_000,
      },
      facets,
    );
    expect(chips.map((chip) => [chip.group, chip.slug, chip.name])).toEqual([
      ["brands", "avene", "Avène"],
      ["skinTypes", "oily", "Yog‘li teri"],
      ["skinTypes", "ghost", "ghost"],
      ["price", null, ""],
    ]);
  });

  it("each chip's patch removes exactly that value", () => {
    const query = { ...EMPTY_CATALOG_QUERY, skinTypes: ["dry", "oily"], priceMin: 1 };
    const [dry, , price] = filterChips(query, EMPTY_FACETS);
    expect(applyFilterPatch(query, dry!.patch).skinTypes).toEqual(["oily"]);
    expect(applyFilterPatch(query, price!.patch)).toMatchObject({ priceMin: null, priceMax: null });
  });

  it("clear-all patch leaves search, category, stock and sort alone", () => {
    const query = {
      ...EMPTY_CATALOG_QUERY,
      q: "krem",
      category: "sun",
      inStock: true,
      sort: "price" as const,
      brands: ["avene"],
      priceMax: 5,
    };
    expect(applyFilterPatch(query, CLEAR_FILTERS)).toEqual({
      ...EMPTY_CATALOG_QUERY,
      q: "krem",
      category: "sun",
      inStock: true,
      sort: "price",
    });
  });
});

describe("resolvePriceDraft", () => {
  const bounds = { min: 10_000, max: 300_000 };

  it("reads digits, ignoring spaces and thousands separators", () => {
    expect(resolvePriceDraft({ min: "50 000", max: "250,000" }, bounds)).toEqual({
      ok: true,
      priceMin: 50_000,
      priceMax: 250_000,
    });
  });

  it("an empty bound, or one at the edge of the catalog's range, is no bound", () => {
    expect(resolvePriceDraft({ min: "", max: "" }, bounds)).toEqual({
      ok: true,
      priceMin: null,
      priceMax: null,
    });
    expect(resolvePriceDraft({ min: "10000", max: "300000" }, bounds)).toEqual({
      ok: true,
      priceMin: null,
      priceMax: null,
    });
    expect(resolvePriceDraft({ min: "0", max: "" }, null)).toEqual({
      ok: true,
      priceMin: 0,
      priceMax: null,
    });
  });

  it("refuses a minimum above the maximum and anything that is not a whole number", () => {
    expect(resolvePriceDraft({ min: "500", max: "100" }, bounds)).toEqual({
      ok: false,
      reason: "range",
    });
    expect(resolvePriceDraft({ min: "1.5", max: "" }, bounds)).toEqual({
      ok: false,
      reason: "number",
    });
    expect(resolvePriceDraft({ min: "-3", max: "" }, bounds)).toEqual({
      ok: false,
      reason: "number",
    });
    expect(resolvePriceDraft({ min: "abc", max: "" }, bounds)).toEqual({
      ok: false,
      reason: "number",
    });
  });
});

describe("slider helpers", () => {
  const bounds = { min: 10_000, max: 300_000 };

  it("draftOf round-trips the URL range", () => {
    expect(draftOf({ priceMin: null, priceMax: 9 })).toEqual({ min: "", max: "9" });
  });

  it("places the thumbs inside the bounds and in order", () => {
    expect(sliderValues({ min: "", max: "" }, bounds)).toEqual([10_000, 300_000]);
    expect(sliderValues({ min: "1", max: "9999999" }, bounds)).toEqual([10_000, 300_000]);
    expect(sliderValues({ min: "200000", max: "50000" }, bounds)).toEqual([50_000, 50_000]);
  });

  it("steps coarsely over a wide range and finely over a narrow one", () => {
    expect(priceStep({ min: 0, max: 1_000_000 })).toBe(5_000);
    expect(priceStep(bounds)).toBe(1_000);
    expect(priceStep({ min: 100, max: 5_000 })).toBe(1);
  });
});

describe("hasFacets", () => {
  it("is false for an answer with nothing to choose", () => {
    expect(hasFacets(EMPTY_FACETS)).toBe(false);
    expect(hasFacets(facets)).toBe(true);
  });
});
