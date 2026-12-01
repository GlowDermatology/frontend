import { describe, expect, it } from "vitest";

import { EMPTY_SUGGESTIONS } from "@/domain/shop";

import { buildSearchModel, type SearchOption, fillCopy, nextActiveIndex } from "./search-model";
import type { SuggestState } from "./search-suggest-controller";

const ready: SuggestState = {
  status: "ready",
  term: "krem",
  suggestions: {
    products: [
      { id: 7, segment: "krem-spf", name: "Krem SPF", price: 90000, thumb: null, available: 0 },
    ],
    categories: [{ slug: "sun", name: "Quyosh" }],
    brands: [{ slug: "avene", name: "Avène" }],
  },
};

const hrefOf = (option: SearchOption | undefined) =>
  option && "href" in option ? option.href : undefined;

const idle: SuggestState = { status: "idle", term: "", suggestions: EMPTY_SUGGESTIONS };

describe("buildSearchModel", () => {
  it("lists products, categories, brands and a last see-all row for a searchable term", () => {
    const model = buildSearchModel({
      locale: "uz",
      term: "krem",
      searchable: true,
      state: ready,
      recentSearches: [],
      recentProducts: [],
    });
    expect(model.sections.map((section) => section.kind)).toEqual([
      "products",
      "categories",
      "brands",
      "all",
    ]);
    expect(model.flat.map(hrefOf)).toEqual([
      "/mahsulotlar/krem-spf",
      "/kategoriyalar/sun",
      "/katalog?brand=avene",
      "/katalog?q=krem",
    ]);
  });

  it("builds localised links", () => {
    const model = buildSearchModel({
      locale: "en",
      term: "krem",
      searchable: true,
      state: ready,
      recentSearches: [],
      recentProducts: [],
    });
    expect(hrefOf(model.flat.at(-1))).toBe("/en/catalog?q=krem");
  });

  it("shows only the see-all row while the answer is for another term", () => {
    const model = buildSearchModel({
      locale: "uz",
      term: "kremm",
      searchable: true,
      state: ready,
      recentSearches: [],
      recentProducts: [],
    });
    expect(model.flat.map((option) => option.kind)).toEqual(["all"]);
  });

  it("lists recent searches with a clear row, then recently viewed, for an empty input", () => {
    const model = buildSearchModel({
      locale: "uz",
      term: "",
      searchable: false,
      state: idle,
      recentSearches: ["krem", "spf"],
      recentProducts: [{ id: 3, slug: "serum", name: "Serum", price: 1, image: null, at: 1 }],
    });
    expect(model.flat.map((option) => option.kind)).toEqual([
      "recent",
      "recent",
      "clear-recent",
      "product",
    ]);
    expect(model.flat[0]).toMatchObject({ href: "/katalog?q=krem" });
  });

  it("is empty with nothing recent, and for a single character", () => {
    const base = { locale: "uz" as const, state: idle, recentSearches: [], recentProducts: [] };
    expect(buildSearchModel({ ...base, term: "", searchable: false }).flat).toEqual([]);
    expect(
      buildSearchModel({ ...base, term: "k", searchable: false, recentSearches: ["krem"] }).flat,
    ).toEqual([]);
  });
});

describe("nextActiveIndex", () => {
  it("starts at the ends and wraps", () => {
    expect(nextActiveIndex(-1, 3, "down")).toBe(0);
    expect(nextActiveIndex(-1, 3, "up")).toBe(2);
    expect(nextActiveIndex(2, 3, "down")).toBe(0);
    expect(nextActiveIndex(0, 3, "up")).toBe(2);
    expect(nextActiveIndex(1, 3, "down")).toBe(2);
    expect(nextActiveIndex(5, 3, "down")).toBe(0);
  });

  it("is none for an empty list", () => {
    expect(nextActiveIndex(0, 0, "down")).toBe(-1);
  });
});

describe("fillCopy", () => {
  it("fills known placeholders and leaves unknown ones", () => {
    expect(fillCopy("{n} of {total} for “{q}”", { n: 2, q: "krem" })).toBe(
      "2 of {total} for “krem”",
    );
  });
});
