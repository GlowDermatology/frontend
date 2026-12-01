import { describe, expect, it, vi } from "vitest";

import { mapBulkResult } from "./api/mappers/bulk";
import type { ApiBulkResult } from "./api/types";
import { PRODUCTS } from "./mock/catalog";
import { ORDER_SEEDS } from "./mock/orders";
import { bulkChangeOrderStatus } from "./mock/orders.actions";
import { getOrder } from "./mock/orders.queries";
import { bulkProducts } from "./mock/products.actions";

vi.mock("./mock/delay", () => ({ delay: async () => undefined }));

/** Bulk actions in mock mode: each row follows the single action's rule; a refusal fails that row only. */

async function orderWhere(
  predicate: (order: NonNullable<Awaited<ReturnType<typeof getOrder>>>) => boolean,
): Promise<number> {
  for (const seed of ORDER_SEEDS) {
    const order = await getOrder(seed.id);
    if (order && predicate(order)) return order.id;
  }
  throw new Error("no such order in the fixtures");
}

describe("mock bulkChangeOrderStatus", () => {
  it("changes the orders the transition rule allows and refuses the rest, one row each", async () => {
    const allowed = await orderWhere((o) => o.availableActions.transitions.includes("delivered"));
    const yandex = await orderWhere(
      (o) => o.delivery?.provider === "yandex" && o.availableActions.transitions.length === 0,
    );
    const result = await bulkChangeOrderStatus([allowed, yandex, 999_999], "delivered");
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.results.map((row) => [row.id, row.ok, row.code])).toEqual([
      [allowed, true, undefined],
      [yandex, false, "invalid_transition"],
      [999_999, false, "not_found"],
    ]);
    expect(result.data).toMatchObject({ succeeded: 1, failed: 2 });
    expect(result.data.results[1]?.message).toBeTruthy();
  });

  it("refuses the manual courier hand-off on a Yandex order", async () => {
    const yandex = await orderWhere(
      (o) => o.delivery?.provider === "yandex" && o.status === "processing",
    );
    const result = await bulkChangeOrderStatus([yandex], "handed_to_courier");
    expect(result.ok && result.data.failed).toBe(1);
  });
});

describe("mock bulkProducts", () => {
  const withCategory = PRODUCTS.find(
    (p) => p.category !== null && p.images.length + (p.art ? 1 : 0) > 0,
  )!;
  const noCategory = PRODUCTS.find((p) => p.category === null);

  it("hides and clears promos without conditions", async () => {
    const ids = [Number(withCategory.id)];
    for (const action of ["hide", "set_promo", "clear_promo"] as const) {
      const result = await bulkProducts(ids, { action });
      expect(result.ok && result.data).toMatchObject({ succeeded: 1, failed: 0 });
    }
  });

  it("publishes a product with a category and a photo, refuses one without a category", async () => {
    expect(noCategory, "the fixtures have a product without a category").toBeDefined();
    const result = await bulkProducts([Number(withCategory.id), Number(noCategory!.id), 999_999], {
      action: "publish",
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.results.map((row) => [row.ok, row.code])).toEqual([
      [true, undefined],
      [false, "validation_error"],
      [false, "not_found"],
    ]);
  });

  it("set_category needs a known category, answered for the whole request", async () => {
    const result = await bulkProducts([Number(withCategory.id)], {
      action: "set_category",
      category: "no-such-category",
    });
    expect(result.ok).toBe(false);
    const ok = await bulkProducts([Number(withCategory.id)], {
      action: "set_category",
      category: withCategory.category!,
    });
    expect(ok.ok && ok.data.succeeded).toBe(1);
  });
});

describe("mapBulkResult", () => {
  it("keeps the rows in order and derives the counts from them", () => {
    const api: ApiBulkResult = {
      results: [
        { id: 3, ok: true },
        { id: 1, ok: false, code: "invalid_transition", message: "nope" },
      ],
      succeeded: 5,
      failed: 5,
    };
    expect(mapBulkResult(api)).toEqual({
      results: [
        { id: 3, ok: true },
        { id: 1, ok: false, code: "invalid_transition", message: "nope" },
      ],
      succeeded: 1,
      failed: 1,
    });
  });
});
