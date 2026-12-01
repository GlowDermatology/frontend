import { describe, expect, it } from "vitest";

import { parseProductQuery, productListHref, withKnownCategory } from "./query";

/** The products board's URL state and the unknown-category rule. */

const categories = [{ slug: "serums" }, { slug: "toners" }];

describe("withKnownCategory", () => {
  it("drops a slug that is not a current category (a stale bookmark), keeps known ones and none", () => {
    const stale = parseProductQuery({ category: "deleted-cat", q: "serum" });
    expect(stale.category).toBe("deleted-cat");
    expect(withKnownCategory(stale, categories)).toMatchObject({ category: undefined, q: "serum" });
    const known = parseProductQuery({ category: "toners" });
    expect(withKnownCategory(known, categories)).toBe(known);
    const none = parseProductQuery({ category: "none" });
    expect(withKnownCategory(none, categories).category).toBe("none");
  });

  it("feeds the export link without the stale slug", () => {
    const query = withKnownCategory(parseProductQuery({ category: "gone", out: "1" }), categories);
    expect(productListHref({ ...query, page: undefined }, "/admin/products/export")).toBe(
      "/admin/products/export?stock=out",
    );
  });
});

describe("stock filter and page size", () => {
  it("reads stock=low|out and the legacy out=1 as stock=out", () => {
    expect(parseProductQuery({ stock: "low" }).stock).toBe("low");
    expect(parseProductQuery({ stock: "out" }).stock).toBe("out");
    expect(parseProductQuery({ out: "1" }).stock).toBe("out");
    expect(parseProductQuery({ stock: "low", out: "1" }).stock).toBe("low");
    expect(parseProductQuery({ stock: "many" }).stock).toBeUndefined();
    expect(parseProductQuery({}).stock).toBeUndefined();
  });

  it("accepts the sizes 8, 20, 50, 100 and falls back to 8", () => {
    expect(parseProductQuery({}).pageSize).toBe(8);
    for (const size of [8, 20, 50, 100]) {
      expect(parseProductQuery({ size: String(size) }).pageSize).toBe(size);
    }
    expect(parseProductQuery({ size: "30" }).pageSize).toBe(8);
    expect(parseProductQuery({ size: "abc" }).pageSize).toBe(8);
  });

  it("writes stock and a non-default size into the URL, never the legacy out", () => {
    expect(productListHref({ stock: "low", pageSize: 50, page: 2 })).toBe(
      "/admin/products?stock=low&page=2&size=50",
    );
    expect(productListHref({ pageSize: 8 })).toBe("/admin/products");
    expect(productListHref(parseProductQuery({ out: "1" }))).toBe("/admin/products?stock=out");
  });
});
