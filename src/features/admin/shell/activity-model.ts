import type { Activity } from "@/domain/activity";

import { isLoginPage } from "../shared/export-download";
import type { PollOutcome } from "./poll-engine";

/**
 * The pure half of the activity feed: reading the route's answer, the `since` cursor, and the
 * decision what a poll answer means for the UI (toasts, the «N new» counters). No timers, no DOM.
 */

export const ACTIVITY_PATH = "/admin/activity";

const isString = (value: unknown): value is string => typeof value === "string";
const isCount = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value) && value >= 0;

/** The route's JSON, checked field by field (a stray answer never reaches the UI). */
export function parseActivity(body: unknown): Activity | null {
  if (typeof body !== "object" || body === null) return null;
  const r = body as Record<string, unknown>;
  if (
    !isCount(r.ordersProcessing) ||
    !isCount(r.appointmentsPending) ||
    !isCount(r.deliveryIssuesOpen) ||
    !isCount(r.newOrders) ||
    !isCount(r.newAppointments) ||
    !isString(r.generatedAt)
  ) {
    return null;
  }
  let latestOrder: Activity["latestOrder"] = null;
  if (typeof r.latestOrder === "object" && r.latestOrder !== null) {
    const o = r.latestOrder as Record<string, unknown>;
    if (typeof o.id === "number" && isString(o.createdAt) && isCount(o.total)) {
      latestOrder = {
        id: o.id,
        createdAt: o.createdAt,
        total: o.total,
        customerName: isString(o.customerName) ? o.customerName : "",
      };
    }
  }
  let latestAppointment: Activity["latestAppointment"] = null;
  if (typeof r.latestAppointment === "object" && r.latestAppointment !== null) {
    const a = r.latestAppointment as Record<string, unknown>;
    if (typeof a.id === "number" && isString(a.createdAt) && isString(a.start)) {
      latestAppointment = {
        id: a.id,
        createdAt: a.createdAt,
        start: a.start,
        specialistName: isString(a.specialistName) ? a.specialistName : "",
        customerName: isString(a.customerName) ? a.customerName : "",
      };
    }
  }
  return {
    ordersProcessing: Math.floor(r.ordersProcessing),
    appointmentsPending: Math.floor(r.appointmentsPending),
    deliveryIssuesOpen: Math.floor(r.deliveryIssuesOpen),
    latestOrder,
    latestAppointment,
    newOrders: Math.floor(r.newOrders),
    newAppointments: Math.floor(r.newAppointments),
    generatedAt: r.generatedAt,
  };
}

/** `GET /admin/activity?since=`: never cached; a 401 or the login page ends the poll. */
export async function fetchActivity(
  since: string | null,
  fetchImpl: typeof fetch = (input, init) => fetch(input, init),
): Promise<PollOutcome<Activity>> {
  const url = since ? `${ACTIVITY_PATH}?since=${encodeURIComponent(since)}` : ACTIVITY_PATH;
  let response: Response;
  try {
    response = await fetchImpl(url, {
      method: "GET",
      credentials: "same-origin",
      cache: "no-store",
      headers: { Accept: "application/json" },
    });
  } catch {
    return { kind: "failed" };
  }
  // 403: a specialist (the feed is admin-only): nothing to poll.
  if (response.status === 401 || response.status === 403 || (response.ok && isLoginPage(response)))
    return { kind: "expired" };
  if (!response.ok) return { kind: "failed" };
  try {
    const activity = parseActivity(await response.json());
    return activity ? { kind: "ok", value: activity } : { kind: "failed" };
  } catch {
    return { kind: "failed" };
  }
}

/**
 * The cursor for the next request: the newest `created_at` seen so far. The first answer sets it
 * (from the latest order / appointment, or the server clock when there are none yet); a later
 * answer only moves it forward.
 */
export function nextSince(previous: string | null, activity: Activity): string {
  const stamps = [activity.latestOrder?.createdAt, activity.latestAppointment?.createdAt]
    .filter((value): value is string => typeof value === "string")
    .filter((value) => !Number.isNaN(Date.parse(value)));
  if (previous === null && stamps.length === 0) return activity.generatedAt;
  const all = previous === null ? stamps : [previous, ...stamps];
  return all.reduce((newest, value) => (Date.parse(value) > Date.parse(newest) ? value : newest));
}

/** What one answer means for a tab. `since` is `null` until the first answer (the baseline). */
export interface ActivityState {
  since: string | null;
}

export const INITIAL_ACTIVITY_STATE: ActivityState = { since: null };

export type ActivityToastPlan =
  | { kind: "order"; id: number; total: number; customerName: string }
  | { kind: "orders"; count: number }
  | { kind: "appointment"; id: number; start: string; specialistName: string; customerName: string }
  | { kind: "appointments"; count: number };

export interface ActivityPlan {
  state: ActivityState;
  toasts: ActivityToastPlan[];
  /** Added to the «N new · Show» counters of the orders list and the appointments board. */
  pending: { orders: number; appointments: number };
}

/**
 * The first answer only establishes the baseline: no toast, no counters (the page already shows
 * what the server rendered). After it, `newOrders` / `newAppointments` become a toast each (the
 * latest one's details for a single item, a count for several) and grow the counters. A
 * specialist's workspace has no orders: `orders` false drops them.
 */
export function planActivity(
  state: ActivityState,
  activity: Activity,
  options: { orders: boolean } = { orders: true },
): ActivityPlan {
  const next: ActivityState = { since: nextSince(state.since, activity) };
  if (state.since === null)
    return { state: next, toasts: [], pending: { orders: 0, appointments: 0 } };
  const toasts: ActivityToastPlan[] = [];
  let orders = 0;
  if (options.orders && activity.newOrders > 0) {
    orders = activity.newOrders;
    if (activity.newOrders === 1 && activity.latestOrder) {
      toasts.push({
        kind: "order",
        id: activity.latestOrder.id,
        total: activity.latestOrder.total,
        customerName: activity.latestOrder.customerName,
      });
    } else toasts.push({ kind: "orders", count: activity.newOrders });
  }
  const appointments = activity.newAppointments;
  if (appointments > 0) {
    if (appointments === 1 && activity.latestAppointment) {
      toasts.push({
        kind: "appointment",
        id: activity.latestAppointment.id,
        start: activity.latestAppointment.start,
        specialistName: activity.latestAppointment.specialistName,
        customerName: activity.latestAppointment.customerName,
      });
    } else toasts.push({ kind: "appointments", count: appointments });
  }
  return { state: next, toasts, pending: { orders, appointments } };
}
