import { describe, expect, it } from "vitest";

import { RECENT_PRODUCTS_MAX, withRecentProduct, type RecentProduct } from "./recently-viewed";

const row = (id: number, at = id): RecentProduct => ({
  id,
  slug: `p-${id}`,
  name: `P${id}`,
  price: 1000,
  image: null,
  at,
});

describe("withRecentProduct", () => {
  it("puts the newest view first", () => {
    expect(withRecentProduct([row(1), row(2)], row(3)).map((item) => item.id)).toEqual([3, 1, 2]);
  });

  it("moves a product seen again to the front instead of duplicating it", () => {
    const next = withRecentProduct([row(1), row(2), row(3)], row(3, 99));
    expect(next.map((item) => item.id)).toEqual([3, 1, 2]);
    expect(next[0]?.at).toBe(99);
  });

  it("keeps at most twelve", () => {
    const rows = Array.from({ length: RECENT_PRODUCTS_MAX }, (_, index) => row(index + 1));
    const next = withRecentProduct(rows, row(100));
    expect(next).toHaveLength(RECENT_PRODUCTS_MAX);
    expect(next[0]?.id).toBe(100);
    expect(next.at(-1)?.id).toBe(RECENT_PRODUCTS_MAX - 1);
  });
});
