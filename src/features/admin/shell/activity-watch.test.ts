import { describe, expect, it, vi } from "vitest";

import type { Activity } from "@/domain/activity";

import { clearPending, getSnapshot, ingest, offerServerCount, subscribe } from "./activity-watch";
import { getSnapshot as issueSnapshot } from "./issue-watch";

const activity = (patch: Partial<Activity> = {}): Activity => ({
  ordersProcessing: 4,
  appointmentsPending: 2,
  deliveryIssuesOpen: 3,
  latestOrder: { id: 1, createdAt: "2026-11-15T10:00:00.000Z", total: 1000, customerName: "A" },
  latestAppointment: null,
  newOrders: 0,
  newAppointments: 0,
  generatedAt: "2026-11-15T10:00:05.000Z",
  ...patch,
});

/** One module-level store, so the steps below build on each other. */
describe("the activity store", () => {
  it("the first answer sets the counts and the issues badge, with nothing pending", () => {
    const listener = vi.fn();
    const off = subscribe(listener);
    ingest(activity(), true);
    expect(getSnapshot().counts).toEqual({ orders: 4, appointments: 2 });
    expect(getSnapshot().pending).toEqual({ orders: 0, appointments: 0 });
    expect(issueSnapshot().open).toBe(3);
    expect(listener).toHaveBeenCalled();
    off();
  });

  it("later answers grow the «N new» counters; clearing resets only that list", () => {
    ingest(activity({ newOrders: 2, newAppointments: 1, ordersProcessing: 6 }), true);
    expect(getSnapshot().pending).toEqual({ orders: 2, appointments: 1 });
    ingest(activity({ newOrders: 1 }), true);
    expect(getSnapshot().pending.orders).toBe(3);
    clearPending("orders");
    expect(getSnapshot().pending).toEqual({ orders: 0, appointments: 1 });
  });

  it("a count the server rendered replaces the live one until the next answer", () => {
    offerServerCount("orders", 9);
    expect(getSnapshot().counts.orders).toBe(9);
    offerServerCount("orders", null);
    expect(getSnapshot().counts.orders).toBe(9);
    ingest(activity({ ordersProcessing: 10 }), true);
    expect(getSnapshot().counts.orders).toBe(10);
  });
});
