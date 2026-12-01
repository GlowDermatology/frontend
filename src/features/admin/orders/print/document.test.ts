import { describe, expect, it } from "vitest";

import type { OrderItem } from "@/domain/order";

import { buildInvoice, buildPackingSlip, parsePrintDoc, printHref } from "./document";

const item = (over: Partial<OrderItem>): OrderItem => ({
  productId: "1",
  name: "Serum",
  art: null,
  billzId: "4607012301",
  quantity: 1,
  unitPrice: 100_000,
  promo: false,
  ...over,
});

const order = {
  items: [
    item({ name: "Serum", quantity: 2, unitPrice: 185_000 }),
    item({
      productId: "2",
      name: "Cream",
      billzId: "77",
      quantity: 1,
      unitPrice: 90_000,
      promo: true,
    }),
  ],
  fulfilment: "delivery" as const,
  deliveryFee: 25_000,
  cashbackUsed: 10_000,
  total: 475_000,
};

describe("parsePrintDoc / printHref", () => {
  it("reads packing, defaults to the invoice", () => {
    expect(parsePrintDoc("packing")).toBe("packing");
    expect(parsePrintDoc(["packing", "invoice"])).toBe("packing");
    expect(parsePrintDoc("invoice")).toBe("invoice");
    expect(parsePrintDoc("other")).toBe("invoice");
    expect(parsePrintDoc(undefined)).toBe("invoice");
  });

  it("builds the document URL", () => {
    expect(printHref(1042, "packing")).toBe("/admin/orders/1042/print?doc=packing");
  });
});

describe("buildInvoice", () => {
  it("prices every line and lists the total rows in order", () => {
    const invoice = buildInvoice(order);
    expect(invoice.lines.map((l) => l.lineTotal)).toEqual([370_000, 90_000]);
    expect(invoice.totals).toEqual([
      { kind: "items", amount: 460_000 },
      { kind: "promo", amount: 90_000 },
      { kind: "delivery", amount: 25_000 },
      { kind: "cashback", amount: -10_000 },
      { kind: "total", amount: 475_000 },
    ]);
    expect(invoice.reconciles).toBe(true);
  });

  it("omits promo and cashback rows when there are none, and delivery for a pickup", () => {
    const invoice = buildInvoice({
      items: [item({ quantity: 3, unitPrice: 50_000 })],
      fulfilment: "pickup",
      deliveryFee: 0,
      cashbackUsed: 0,
      total: 150_000,
    });
    expect(invoice.totals.map((row) => row.kind)).toEqual(["items", "total"]);
    expect(invoice.reconciles).toBe(true);
  });

  it("prints the server's total even when the rows do not add up", () => {
    const invoice = buildInvoice({ ...order, total: 1 });
    expect(invoice.totals.at(-1)).toEqual({ kind: "total", amount: 1 });
    expect(invoice.reconciles).toBe(false);
  });
});

describe("buildPackingSlip", () => {
  it("lists SKU and quantity per line and counts the pieces", () => {
    const slip = buildPackingSlip(order);
    expect(slip.lines).toEqual([
      { name: "Serum", sku: "4607012301", quantity: 2 },
      { name: "Cream", sku: "77", quantity: 1 },
    ]);
    expect(slip.units).toBe(3);
  });
});
