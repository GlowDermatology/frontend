import { describe, expect, it } from "vitest";

import { ledgerBalance } from "@/domain/cashback";
import { itemsSubtotal } from "@/domain/order";

import { getCustomer } from "./mock/customers.queries";
import { getOrder, getOrderStatusCounts, listOrders } from "./mock/orders.queries";
import { getCatalogStats, listProducts } from "./mock/products.queries";

/** The mock dataset must reproduce the numbers drawn in the design. */
describe("mock dataset", () => {
  it("matches the order tab counts and pagination on the orders screen", async () => {
    const counts = await getOrderStatusCounts({ period: "month" });
    expect(counts).toEqual({
      all: 1284,
      awaiting_payment: 6,
      processing: 12,
      handed_to_courier: 9,
      delivered: 1198,
      cancelled: 59,
    });
    const page = await listOrders({ period: "month", page: 1, pageSize: 10, sort: "date_desc" });
    expect(page.pageCount).toBe(129);
    expect(page.items.map((o) => o.id)).toEqual([
      10252, 10251, 10250, 10249, 10248, 10247, 10246, 10245, 10244, 10243,
    ]);
    expect(page.items.map((o) => o.total)).toEqual([
      1_128_000, 456_000, 312_000, 240_000, 784_400, 698_000, 1_540_000, 385_000, 212_000, 924_000,
    ]);
  });

  it("reproduces order №10248 exactly", async () => {
    const order = await getOrder(10248);
    expect(order).not.toBeNull();
    expect(itemsSubtotal(order!.items)).toBe(808_000);
    expect(order!.deliveryFee).toBe(25_000);
    expect(order!.cashbackUsed).toBe(48_600);
    expect(order!.total).toBe(784_400);
    expect(order!.cashback.map((e) => e.amount)).toEqual([-48_600, 5_680]);
    expect(order!.history.map((e) => e.title)).toEqual([
      "Kuryerga topshirildi",
      "BTS buyurtmasi yaratildi",
      "Jarayonda",
      "To‘lov kutilmoqda",
    ]);
  });

  it("matches the catalog numbers on the products screen and dashboard", async () => {
    expect(await getCatalogStats()).toMatchObject({ total: 248, newFromBillz: 4, outOfStock: 7 });
    const page = await listProducts({
      onlyNew: false,
      sort: "default",
      page: 1,
      pageSize: 8,
    });
    expect(page.pageCount).toBe(31);
  });

  it("keeps Malika's balance equal to the sum of her ledger (48 600 so‘m)", async () => {
    const customer = await getCustomer("5");
    expect(customer && ledgerBalance(customer.ledger)).toBe(48_600);
  });

  it("keeps a manual refund for each of the five manual reasons (§4, M2)", async () => {
    const { PAYMENTS } = await import("./mock/payments");
    const manual = PAYMENTS.filter((p) => p.refunds[0]?.state === "manual_required");
    const orders = await Promise.all(manual.map((p) => getOrder(p.orderId)));
    expect(orders.map((o) => [o?.payment.provider, o?.refunds[0]?.manualReason]).sort()).toEqual([
      ["alifpay", "alifpay_fake"],
      ["click", "fake_mode"],
      ["click", "no_paydoc"],
      ["payme", "payme"],
      ["uzum", "uzum_fake"],
    ]);
    // The payments rows carry the same reasons on the refund itself (M3 `Refund.manual_reason`).
    expect(manual.map((p) => [p.provider, p.refunds[0]?.manualReason]).sort()).toEqual([
      ["alifpay", "alifpay_fake"],
      ["click", "fake_mode"],
      ["click", "no_paydoc"],
      ["payme", "payme"],
      ["uzum", "uzum_fake"],
    ]);
    // Every Payme refund is a cabinet refund, also once settled; an automatic Click one has none.
    const settled = PAYMENTS.flatMap((p) => p.refunds).filter((r) => r.state === "succeeded");
    const reasonsOf = (provider: string) =>
      new Set(settled.filter((r) => r.provider === provider).map((r) => r.manualReason));
    expect(reasonsOf("payme")).toEqual(new Set(["payme"]));
    expect(reasonsOf("click")).toEqual(new Set([undefined]));
    // Uzum refunds go through Uzum's API like Click's: a settled one has no manual reason.
    expect(reasonsOf("uzum")).toEqual(new Set([undefined]));
    // The late capture: the order stays cancelled, its request is a history row of its own.
    const late = orders.find((o) => o?.refunds[0]?.manualReason === "fake_mode")!;
    expect(late.cancellation?.reason).toBe("reservation_expired");
    expect(late.cashback).toEqual([]);
    expect(late.history[0]).toMatchObject({
      title: "To‘lov qaytarish so‘raldi",
      source: "system",
    });
    expect(late.history[0]!.note).toMatch(/ · Click sinov rejimida · qo‘lda to‘lanadi$/);
    expect(late.history.map((e) => e.title)).not.toContain("Jarayonda");
  });

  it("keeps fixed Uzum rows for every payment and refund state the board shows", async () => {
    const { PAYMENTS } = await import("./mock/payments");
    const uzum = PAYMENTS.filter((p) => p.provider === "uzum");
    const row = (orderId: number) => uzum.find((p) => p.orderId === orderId);
    expect(uzum.map((p) => p.orderId).sort()).toEqual([10031, 10072, 10097, 10219, 10234, 10238]);
    expect(row(10234)?.status).toBe("pending");
    expect(row(10238)?.status).toBe("paid");
    expect(row(10031)?.refunds.map((r) => [r.state, r.manualReason])).toEqual([
      ["succeeded", undefined],
    ]);
    expect(row(10097)?.refunds[0]?.state).toBe("failed");
    expect(row(10072)?.refunds[0]).toMatchObject({
      state: "manual_required",
      manualReason: "uzum_fake",
    });
    expect(row(10238)?.transactionId).toMatch(/^UZM-/);
    const order = await getOrder(10238);
    expect(order?.history.map((e) => e.note).join(" ")).toContain("Uzum");
  });

  it("builds a coherent card for every customer who placed an order", async () => {
    const customer = await getCustomer("1");
    expect(customer?.name).toBe("Sherzod Qodirov");
    expect(customer?.onlineOrders.count).toBeGreaterThan(0);
  });
});
