import { describe, expect, it, vi } from "vitest";

import type { Activity } from "@/domain/activity";

import {
  ACTIVITY_PATH,
  fetchActivity,
  INITIAL_ACTIVITY_STATE,
  nextSince,
  parseActivity,
  planActivity,
} from "./activity-model";
import { activityToast, type ActivityTexts } from "./activity-toast";

const activity = (patch: Partial<Activity> = {}): Activity => ({
  ordersProcessing: 4,
  appointmentsPending: 2,
  deliveryIssuesOpen: 1,
  latestOrder: {
    id: 10249,
    createdAt: "2026-11-15T10:00:00.000Z",
    total: 450_000,
    customerName: "Dilnoza",
  },
  latestAppointment: {
    id: 77,
    createdAt: "2026-11-15T09:00:00.000Z",
    start: "2026-11-17T10:30:00+05:00",
    specialistName: "Dr. Jasur",
    customerName: "Aziz",
  },
  newOrders: 0,
  newAppointments: 0,
  generatedAt: "2026-11-15T10:00:05.000Z",
  ...patch,
});

describe("parseActivity", () => {
  it("reads a full answer", () => {
    expect(parseActivity(activity())).toEqual(activity());
  });

  it("takes null latest items and drops malformed ones", () => {
    expect(
      parseActivity({ ...activity(), latestOrder: null, latestAppointment: { id: "x" } }),
    ).toMatchObject({ latestOrder: null, latestAppointment: null });
  });

  it("rejects an answer with missing or negative counts", () => {
    expect(parseActivity(null)).toBeNull();
    expect(parseActivity({ ...activity(), newOrders: -1 })).toBeNull();
    expect(parseActivity({ ...activity(), generatedAt: 5 })).toBeNull();
    expect(parseActivity({})).toBeNull();
  });
});

describe("nextSince", () => {
  it("starts at the newest created_at, or the server clock when nothing exists yet", () => {
    expect(nextSince(null, activity())).toBe("2026-11-15T10:00:00.000Z");
    expect(nextSince(null, activity({ latestOrder: null, latestAppointment: null }))).toBe(
      "2026-11-15T10:00:05.000Z",
    );
  });

  it("only moves forward", () => {
    expect(nextSince("2026-11-15T12:00:00.000Z", activity())).toBe("2026-11-15T12:00:00.000Z");
    expect(nextSince("2026-11-15T08:00:00.000Z", activity())).toBe("2026-11-15T10:00:00.000Z");
  });
});

describe("planActivity", () => {
  it("the first answer is the baseline: no toast, no counters, even with new items", () => {
    const plan = planActivity(
      INITIAL_ACTIVITY_STATE,
      activity({ newOrders: 3, newAppointments: 1 }),
    );
    expect(plan.toasts).toEqual([]);
    expect(plan.pending).toEqual({ orders: 0, appointments: 0 });
    expect(plan.state.since).toBe("2026-11-15T10:00:00.000Z");
  });

  it("toasts one new order with its details and grows the counter", () => {
    const first = planActivity(INITIAL_ACTIVITY_STATE, activity());
    const plan = planActivity(first.state, activity({ newOrders: 1 }));
    expect(plan.toasts).toEqual([
      { kind: "order", id: 10249, total: 450_000, customerName: "Dilnoza" },
    ]);
    expect(plan.pending).toEqual({ orders: 1, appointments: 0 });
  });

  it("summarises several orders and appointments, one toast per kind", () => {
    const first = planActivity(INITIAL_ACTIVITY_STATE, activity());
    const plan = planActivity(first.state, activity({ newOrders: 3, newAppointments: 2 }));
    expect(plan.toasts).toEqual([
      { kind: "orders", count: 3 },
      { kind: "appointments", count: 2 },
    ]);
    expect(plan.pending).toEqual({ orders: 3, appointments: 2 });
  });

  it("says nothing when nothing is new", () => {
    const first = planActivity(INITIAL_ACTIVITY_STATE, activity());
    const plan = planActivity(first.state, activity());
    expect(plan.toasts).toEqual([]);
    expect(plan.state).toEqual(first.state);
  });

  it("falls back to a count when the latest item is missing", () => {
    const first = planActivity(INITIAL_ACTIVITY_STATE, activity());
    const plan = planActivity(first.state, activity({ newOrders: 1, latestOrder: null }));
    expect(plan.toasts).toEqual([{ kind: "orders", count: 1 }]);
  });

  it("ignores orders in the specialist workspace", () => {
    const first = planActivity(INITIAL_ACTIVITY_STATE, activity(), { orders: false });
    const plan = planActivity(first.state, activity({ newOrders: 2, newAppointments: 1 }), {
      orders: false,
    });
    expect(plan.toasts.map((toast) => toast.kind)).toEqual(["appointment"]);
    expect(plan.pending.orders).toBe(0);
  });
});

const texts: ActivityTexts = {
  order: (id, total) => `New order #${id} · ${total}`,
  orders: (count) => `${count} new orders`,
  orderDescription: (customer) => customer,
  appointment: "New appointment request",
  appointments: (count) => `${count} new appointment requests`,
  appointmentDescription: (customer, specialist) => `${customer} · ${specialist}`,
  open: "Open",
};
const money = (value: number) => `${value} so‘m`;

describe("activityToast", () => {
  it("opens a single order's page", () => {
    const toast = activityToast(
      { kind: "order", id: 10249, total: 450_000, customerName: "Dilnoza" },
      texts,
      money,
      "admin",
    );
    expect(toast.title).toBe("New order #10249 · 450000 so‘m");
    expect(toast.description).toBe("Dilnoza");
    expect(toast.action).toEqual({ label: "Open", href: "/admin/orders/10249" });
  });

  it("opens the orders list for several", () => {
    const toast = activityToast({ kind: "orders", count: 3 }, texts, money, "admin");
    expect(toast.title).toBe("3 new orders");
    expect(toast.action?.href).toBe("/admin/orders");
  });

  it("opens the board on the visit's day, in the workspace's own board", () => {
    const plan = {
      kind: "appointment" as const,
      id: 77,
      start: "2026-11-17T10:30:00+05:00",
      specialistName: "Dr. Jasur",
      customerName: "Aziz",
    };
    expect(activityToast(plan, texts, money, "admin").action?.href).toBe(
      "/admin/appointments?date=2026-11-17",
    );
    expect(activityToast(plan, texts, money, "specialist").action?.href).toBe(
      "/admin/my-appointments?date=2026-11-17",
    );
    expect(
      activityToast({ kind: "appointments", count: 2 }, texts, money, "admin").action?.href,
    ).toBe("/admin/appointments");
  });
});

describe("fetchActivity", () => {
  const json = (body: unknown, init: ResponseInit = {}) =>
    new Response(JSON.stringify(body), {
      headers: { "content-type": "application/json" },
      ...init,
    });

  it("sends the cursor and reads the answer, uncached", async () => {
    const fetchImpl = vi.fn<typeof fetch>(async () => json(activity()));
    const outcome = await fetchActivity("2026-11-15T10:00:00.000Z", fetchImpl);
    expect(outcome).toEqual({ kind: "ok", value: activity() });
    expect(fetchImpl).toHaveBeenCalledWith(
      `${ACTIVITY_PATH}?since=2026-11-15T10%3A00%3A00.000Z`,
      expect.objectContaining({ credentials: "same-origin", cache: "no-store" }),
    );
  });

  it("asks without a cursor the first time", async () => {
    const fetchImpl = vi.fn<typeof fetch>(async () => json(activity()));
    await fetchActivity(null, fetchImpl);
    expect(fetchImpl.mock.calls[0]?.[0]).toBe(ACTIVITY_PATH);
  });

  it("stops on a 401 or the login page; fails on 502, network errors and strays", async () => {
    expect(await fetchActivity(null, (async () => json({}, { status: 401 })) as never)).toEqual({
      kind: "expired",
    });
    expect(await fetchActivity(null, (async () => json({}, { status: 403 })) as never)).toEqual({
      kind: "expired",
    });
    const login = new Response("<html></html>", { headers: { "content-type": "text/html" } });
    expect(await fetchActivity(null, (async () => login) as never)).toEqual({ kind: "expired" });
    expect(await fetchActivity(null, (async () => json({}, { status: 502 })) as never)).toEqual({
      kind: "failed",
    });
    expect(
      await fetchActivity(null, (async () => {
        throw new TypeError("offline");
      }) as never),
    ).toEqual({ kind: "failed" });
    expect(await fetchActivity(null, (async () => json({ nope: 1 })) as never)).toEqual({
      kind: "failed",
    });
  });
});
