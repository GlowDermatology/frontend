import { describe, expect, it } from "vitest";

import { mapAnalyticsSummary } from "@/data/api/mappers/analytics";
import { mapAppointmentKpis, mapDashboard } from "@/data/api/mappers/dashboard";
import type { ApiAnalyticsSummary, ApiDashboard } from "@/data/api/types";
import {
  bookingFunnelSteps,
  conversionPercent,
  funnelSteps,
  salesFunnelSteps,
} from "@/domain/analytics";
import { createFormatter } from "@/lib/format";

import {
  areaPath,
  bandCenter,
  bucketDay,
  linearScale,
  monotonePath,
  niceMax,
  ordersBucketHref,
  ordersStatusHref,
  productHref,
  seriesPoints,
} from "./chart-math";
import {
  computeDelta,
  computePointsDelta,
  deltaTone,
  noShowRate,
  previousWindowDays,
} from "./delta";
import { deltaView, versusLabel } from "./delta-view";
import { dashboardInsightsCopy } from "./insights-copy";

describe("computeDelta", () => {
  it("is the change against the previous value, one decimal", () => {
    expect(computeDelta(120, 100)).toEqual({ direction: "up", value: 20, unit: "percent" });
    expect(computeDelta(80, 100)).toEqual({ direction: "down", value: 20, unit: "percent" });
    expect(computeDelta(101, 300)).toEqual({ direction: "down", value: 66.3, unit: "percent" });
  });

  it("has no base when the previous value is 0 (including both 0)", () => {
    expect(computeDelta(5, 0).direction).toBe("none");
    expect(computeDelta(0, 0)).toEqual({ direction: "none", value: null, unit: "percent" });
  });

  it("is flat when nothing changed or the change rounds to 0.0", () => {
    expect(computeDelta(100, 100).direction).toBe("flat");
    expect(computeDelta(1_000_001, 1_000_000).direction).toBe("flat");
  });

  it("handles a drop to zero and negative amounts (a refund-heavy period)", () => {
    expect(computeDelta(0, 50)).toEqual({ direction: "down", value: 100, unit: "percent" });
    // −50 against 100: 150 % down.
    expect(computeDelta(-50, 100)).toEqual({ direction: "down", value: 150, unit: "percent" });
    // Recovering from a negative base is up, measured against its magnitude.
    expect(computeDelta(50, -100)).toEqual({ direction: "up", value: 150, unit: "percent" });
    expect(computeDelta(Number.NaN, 10).direction).toBe("none");
  });

  it("compares two rates in percentage points", () => {
    expect(computePointsDelta(6.5, 5)).toEqual({ direction: "up", value: 1.5, unit: "points" });
    expect(computePointsDelta(2, 5)).toEqual({ direction: "down", value: 3, unit: "points" });
    expect(computePointsDelta(null, 5).direction).toBe("none");
    expect(computePointsDelta(4, null).direction).toBe("none");
  });

  it("computes the no-show rate from booked, null with nothing booked", () => {
    expect(noShowRate(3, 40)).toBe(7.5);
    expect(noShowRate(0, 12)).toBe(0);
    expect(noShowRate(2, 0)).toBeNull();
  });

  it("reads the change as good or bad, flipped where lower is better", () => {
    expect(deltaTone(computeDelta(12, 10))).toBe("good");
    expect(deltaTone(computeDelta(8, 10))).toBe("bad");
    expect(deltaTone(computeDelta(12, 10), true)).toBe("bad");
    expect(deltaTone(computeDelta(8, 10), true)).toBe("good");
    expect(deltaTone(computeDelta(10, 10))).toBe("neutral");
    expect(deltaTone(computeDelta(10, 0))).toBe("neutral");
  });
});

describe("the comparison window", () => {
  it("is as long as the shown one", () => {
    expect(previousWindowDays("today", "2026-10-24", "2026-10-24")).toBe(1);
    expect(previousWindowDays("week", "2026-10-18", "2026-10-24")).toBe(7);
    expect(previousWindowDays("month", "2026-09-25", "2026-10-24")).toBe(30);
    expect(previousWindowDays("custom", "2026-10-01", "2026-10-14")).toBe(14);
  });

  it("is worded in every language", () => {
    expect(versusLabel(1, dashboardInsightsCopy.en.delta)).toBe("vs yesterday");
    expect(versusLabel(7, dashboardInsightsCopy.en.delta)).toBe("vs previous 7 days");
    expect(versusLabel(7, dashboardInsightsCopy.uz.delta)).toBe("oldingi 7 kunga nisbatan");
    expect(versusLabel(1, dashboardInsightsCopy.ru.delta)).toBe("к вчерашнему дню");
  });

  it("builds the chip: glyph direction, text and the whole sentence", () => {
    const en = dashboardInsightsCopy.en.delta;
    const fmt = createFormatter("en");
    const up = deltaView(computeDelta(125, 100), "vs previous 7 days", en, fmt);
    expect(up).toEqual({
      direction: "up",
      tone: "good",
      text: "25%",
      label: "up 25% vs previous 7 days",
    });
    const lowerBetter = deltaView(computeDelta(125, 100), "vs yesterday", en, fmt, true);
    expect(lowerBetter.tone).toBe("bad");
    const none = deltaView(computeDelta(3, 0), "vs yesterday", en, fmt);
    expect(none).toMatchObject({ direction: "none", tone: "neutral", text: "—" });
    const points = deltaView(computePointsDelta(6.5, 5), "vs yesterday", en, fmt, true);
    expect(points.text).toBe("1.5 pp");
    expect(points.tone).toBe("bad");
  });
});

describe("chart geometry", () => {
  it("rounds an axis maximum up to a nice value", () => {
    expect(niceMax(0)).toBe(1);
    expect(niceMax(13)).toBe(15);
    expect(niceMax(1_460_000)).toBe(1_500_000);
    expect(niceMax(100)).toBe(100);
  });

  it("scales linearly and survives a flat domain", () => {
    const y = linearScale([0, 100], [200, 0]);
    expect(y(0)).toBe(200);
    expect(y(50)).toBe(100);
    expect(y(100)).toBe(0);
    expect(linearScale([5, 5], [10, 20])(5)).toBe(10);
    expect(bandCenter(0, 4, 400)).toBe(50);
    expect(bandCenter(3, 4, 400)).toBe(350);
    expect(bandCenter(0, 0, 400)).toBe(0);
    expect(seriesPoints([0, 10], 10, 100, 50)).toEqual([
      { x: 25, y: 50 },
      { x: 75, y: 0 },
    ]);
  });

  it("draws a monotone curve that never overshoots the data", () => {
    const points = [
      { x: 0, y: 100 },
      { x: 50, y: 20 },
      { x: 100, y: 20 },
      { x: 150, y: 80 },
    ];
    const path = monotonePath(points);
    expect(path.startsWith("M0,100C")).toBe(true);
    expect(path.endsWith("150,80")).toBe(true);
    // Every control point's y stays inside the span of its segment (no overshoot).
    const controls = [...path.matchAll(/C([\d.,-]+)/g)].map((m) => m[1]!.split(",").map(Number));
    expect(controls).toHaveLength(3);
    controls.forEach(([, y1, , y2], i) => {
      const lo = Math.min(points[i]!.y, points[i + 1]!.y);
      const hi = Math.max(points[i]!.y, points[i + 1]!.y);
      expect(y1).toBeGreaterThanOrEqual(lo - 1e-9);
      expect(y1).toBeLessThanOrEqual(hi + 1e-9);
      expect(y2).toBeGreaterThanOrEqual(lo - 1e-9);
      expect(y2).toBeLessThanOrEqual(hi + 1e-9);
    });
    // A flat run stays flat: the control points of 50 → 100 sit on y = 20.
    expect(controls[1]!.slice(0, 4).filter((_, k) => k % 2 === 1)).toEqual([20, 20]);
  });

  it("handles the degenerate series", () => {
    expect(monotonePath([])).toBe("");
    expect(monotonePath([{ x: 1, y: 2 }])).toBe("M1,2");
    expect(
      monotonePath([
        { x: 0, y: 0 },
        { x: 10, y: 5 },
      ]),
    ).toBe("M0,0L10,5");
    expect(areaPath([], 100)).toBe("");
    expect(
      areaPath(
        [
          { x: 0, y: 10 },
          { x: 10, y: 5 },
        ],
        100,
      ),
    ).toBe("M0,10L10,5L10,100L0,100Z");
  });
});

describe("drill-down links", () => {
  it("opens the day of an hour bucket and of a day bucket", () => {
    expect(bucketDay("2026-10-24T09:00:00+05:00")).toBe("2026-10-24");
    expect(ordersBucketHref("2026-10-24T09:00:00+05:00")).toBe(
      "/admin/orders?date_from=2026-10-24&date_to=2026-10-24",
    );
    expect(ordersBucketHref("2026-10-18T00:00:00+05:00")).toBe(
      "/admin/orders?date_from=2026-10-18&date_to=2026-10-18",
    );
  });

  it("opens a status over the window, and nothing for an unknown status", () => {
    expect(ordersStatusHref("processing", "2026-10-18", "2026-10-24")).toBe(
      "/admin/orders?status=processing&date_from=2026-10-18&date_to=2026-10-24",
    );
    expect(ordersStatusHref("delivered")).toBe("/admin/orders?status=delivered");
    expect(ordersStatusHref("teleported")).toBeNull();
    expect(productHref(42)).toBe("/admin/products/42");
  });
});

describe("funnel conversion", () => {
  it("rounds to one decimal and refuses a zero whole", () => {
    expect(conversionPercent(37, 310)).toBe(11.9);
    expect(conversionPercent(5, 0)).toBeNull();
    expect(conversionPercent(0, 10)).toBe(0);
  });

  it("gives each step its share of the first and of the step before", () => {
    const steps = salesFunnelSteps({
      productView: 200,
      addToCart: 50,
      checkoutStart: 25,
      purchase: 5,
    });
    expect(steps.map((s) => s.key)).toEqual([
      "productView",
      "addToCart",
      "checkoutStart",
      "purchase",
    ]);
    expect(steps.map((s) => s.ofFirst)).toEqual([100, 25, 12.5, 2.5]);
    expect(steps.map((s) => s.ofPrevious)).toEqual([null, 25, 50, 20]);
  });

  it("copes with empty steps", () => {
    expect(
      funnelSteps([
        { key: "a", count: 0 },
        { key: "b", count: 0 },
      ]),
    ).toEqual([
      { key: "a", count: 0, ofFirst: null, ofPrevious: null },
      { key: "b", count: 0, ofFirst: null, ofPrevious: null },
    ]);
    expect(bookingFunnelSteps({ bookingStart: 10, bookingConfirmed: 4 })[1]).toMatchObject({
      ofFirst: 40,
      ofPrevious: 40,
    });
  });
});

const apiDashboard = {
  range: "today",
  from: "2026-10-24",
  to: "2026-10-24",
  bucket: "hour",
  buckets: [
    { start: "2026-10-24T08:00:00+05:00", revenue: 0, orders: 0 },
    { start: "2026-10-24T09:00:00+05:00", revenue: 120_000, orders: 2 },
    { start: "2026-10-24T10:00:00+05:00", revenue: 0, orders: 0 },
  ],
  appointment_buckets: [
    { start: "2026-10-24T08:00:00+05:00", count: 0 },
    { start: "2026-10-24T09:00:00+05:00", count: 3 },
    { start: "2026-10-24T10:00:00+05:00", count: 1 },
  ],
  previous_period_orders: 4,
  previous: { orders: 4, revenue: 90_000, new_customers: 2 },
  appointments: { booked: 4, completed: 2, cancelled: 1, no_show: 1, revenue: 360_000 },
  previous_appointments: { booked: 5, completed: 3, cancelled: 0, no_show: 0, revenue: 540_000 },
  top_products: [{ id: 7, name: "Cream", quantity: 3, revenue: 300_000 }],
  orders_by_status: { awaiting_payment: 1, processing: 0, delivered: 2 },
  stats: {
    orders: 2,
    revenue: 120_000,
    new_customers: 3,
    total_customers: 10,
    deleted_customers: 0,
    out_of_stock: 0,
  },
  attention: {
    bts_failed: 0,
    pending_appointments: 0,
    next_appointment_at: null,
    new_from_billz: 0,
    refunds_needing_action: 0,
    bts_polling_failing: false,
    cashback_policy_missing: false,
    yandex_failing: false,
  },
  fulfilment: {
    paid_to_prepare: 0,
    to_hand_to_courier: 0,
    in_delivery: 0,
    returning: 0,
    completed_today: 0,
    needs_action: 0,
    urgent: 0,
  },
  generated_at: "2026-10-24T12:00:00+05:00",
} satisfies ApiDashboard;

describe("mapDashboard (backend B5)", () => {
  const data = mapDashboard(apiDashboard);

  it("carries the previous window, the appointment counters and the lists", () => {
    expect(data.previous).toEqual({ orders: 4, revenue: 90_000, newCustomers: 2 });
    expect(data.appointments).toEqual({
      booked: 4,
      completed: 2,
      cancelled: 1,
      noShow: 1,
      revenue: 360_000,
    });
    expect(data.previousAppointments.booked).toBe(5);
    expect(data.topProducts).toEqual([{ id: 7, name: "Cream", quantity: 3, revenue: 300_000 }]);
    expect(data.ordersByStatus).toEqual([
      { status: "awaiting_payment", count: 1 },
      { status: "processing", count: 0 },
      { status: "delivered", count: 2 },
    ]);
  });

  it("keeps each bucket's appointments and start through the 09:00–21:00 window", () => {
    // 08:00 is outside the day window and empty: it drops out together with its appointments.
    expect(data.series.map((p) => [p.start, p.orders, p.appointments])).toEqual([
      ["2026-10-24T09:00:00+05:00", 2, 3],
      ["2026-10-24T10:00:00+05:00", 0, 1],
    ]);
  });

  it("falls back to zeros against an API without the B5 fields", () => {
    const legacy = {
      ...apiDashboard,
      previous: undefined,
      appointments: undefined,
      previous_appointments: undefined,
      appointment_buckets: undefined,
      top_products: undefined,
      orders_by_status: undefined,
    } as unknown as ApiDashboard;
    const mapped = mapDashboard(legacy);
    expect(mapped.previous).toEqual({ orders: 4, revenue: 0, newCustomers: 0 });
    expect(mapped.appointments.booked).toBe(0);
    expect(mapped.topProducts).toEqual([]);
    expect(mapped.ordersByStatus).toEqual([]);
    expect(mapped.series.every((p) => p.appointments === 0)).toBe(true);
    expect(mapAppointmentKpis(null).revenue).toBe(0);
  });
});

describe("mapAnalyticsSummary", () => {
  it("maps the funnels, the searches and the products", () => {
    const api: ApiAnalyticsSummary = {
      range: "week",
      from: "2026-10-18",
      to: "2026-10-24",
      sessions: 420,
      funnel: { product_view: 310, add_to_cart: 96, checkout_start: 58, purchase: 37 },
      booking_funnel: { booking_start: 44, booking_confirmed: 29 },
      top_searches: [{ query: "retinol", count: 47 }],
      top_products: [{ product_id: 9, name: "Serum", views: 120 }],
    };
    expect(mapAnalyticsSummary(api)).toEqual({
      from: "2026-10-18",
      to: "2026-10-24",
      sessions: 420,
      funnel: { productView: 310, addToCart: 96, checkoutStart: 58, purchase: 37 },
      bookingFunnel: { bookingStart: 44, bookingConfirmed: 29 },
      topSearches: [{ query: "retinol", count: 47 }],
      topProducts: [{ productId: 9, name: "Serum", views: 120 }],
    });
  });
});
