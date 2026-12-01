import { afterEach, describe, expect, it } from "vitest";

import { createLocalStore, type StorageLike } from "@/lib/storage/local-store";

import {
  RECENT_SEARCHES_MAX,
  addRecentSearch,
  cleanRecentSearches,
  removeRecentSearch,
} from "./recent-searches";
import { cleanRecentProducts, RECENT_PRODUCTS_MAX } from "./recently-viewed";

describe("addRecentSearch", () => {
  it("puts the newest first", () => {
    expect(addRecentSearch(["krem"], "serum")).toEqual(["serum", "krem"]);
  });

  it("dedupes ignoring case and keeps the newest spelling", () => {
    expect(addRecentSearch(["Krem", "spf"], "kREM")).toEqual(["kREM", "spf"]);
  });

  it("normalises the text and ignores queries the API would ignore", () => {
    expect(addRecentSearch([], "  krem   spf \n")).toEqual(["krem spf"]);
    expect(addRecentSearch(["a1"], "k")).toEqual(["a1"]);
    expect(addRecentSearch(["a1"], "   ")).toEqual(["a1"]);
  });

  it("keeps at most eight", () => {
    let list: string[] = [];
    for (let index = 0; index < 12; index += 1) list = addRecentSearch(list, `query ${index}`);
    expect(list).toHaveLength(RECENT_SEARCHES_MAX);
    expect(list[0]).toBe("query 11");
    expect(list.at(-1)).toBe("query 4");
  });
});

describe("removeRecentSearch", () => {
  it("removes one query, case-insensitively", () => {
    expect(removeRecentSearch(["Krem", "spf"], "krem")).toEqual(["spf"]);
  });
});

describe("cleanRecentSearches", () => {
  it("drops anything that is not a usable search and caps the list", () => {
    expect(cleanRecentSearches("x")).toBeNull();
    expect(cleanRecentSearches(["krem", 5, "KREM", "k", " spf  50 "])).toEqual(["krem", "spf 50"]);
    const many = Array.from({ length: 20 }, (_, index) => `query ${index}`);
    expect(cleanRecentSearches(many)).toHaveLength(RECENT_SEARCHES_MAX);
  });
});

describe("the recent searches store", () => {
  const data = new Map<string, string>();
  const storage: StorageLike = {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => void data.set(key, value),
    removeItem: (key) => void data.delete(key),
  };
  afterEach(() => data.clear());

  const make = () =>
    createLocalStore<string[]>("gd_recent_searches", {
      version: 1,
      validate: cleanRecentSearches,
      fallback: [],
      storage,
    });

  it("persists, removes one and clears", () => {
    const store = make();
    store.set((current) => addRecentSearch(current, "krem"));
    store.set((current) => addRecentSearch(current, "serum"));
    expect(store.get()).toEqual(["serum", "krem"]);
    store.set((current) => removeRecentSearch(current, "serum"));
    expect(make().get()).toEqual(["krem"]);
    store.clear();
    expect(make().get()).toEqual([]);
  });

  it("reads corrupt storage as empty", () => {
    data.set("gd_recent_searches", "{nope");
    expect(make().get()).toEqual([]);
  });
});

describe("cleanRecentProducts (the recently viewed seam)", () => {
  const row = (id: number, at: number) => ({
    id,
    slug: `p-${id}`,
    name: `P ${id}`,
    price: 1000,
    image: null,
    at,
  });

  it("keeps readable rows, newest first, one per product", () => {
    expect(cleanRecentProducts([row(1, 10), row(2, 30), row(1, 20), { id: "x" }])).toEqual([
      row(2, 30),
      row(1, 20),
    ]);
    expect(cleanRecentProducts("x")).toBeNull();
  });

  it("is capped", () => {
    const rows = Array.from({ length: 30 }, (_, index) => row(index, index));
    expect(cleanRecentProducts(rows)).toHaveLength(RECENT_PRODUCTS_MAX);
  });
});
