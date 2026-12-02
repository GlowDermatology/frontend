import type { Activity } from "@/domain/activity";

/**
 * A deterministic stand-in for `admin/activity/` so the live shell can be demoed without a backend:
 * every 5th minute of the wall clock "an order arrives", every 7th (offset 3) "a booking request".
 * `since` is honoured like the API does (strictly newer events, at most 24 hours back).
 */

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
const ORDER_EVERY = 5;
const APPOINTMENT_EVERY = 7;
const APPOINTMENT_OFFSET = 3;

const CUSTOMERS = ["Dilnoza Karimova", "Aziz Rahimov", "Malika Yusupova", "Sherzod Tursunov"];
const SPECIALISTS = ["Dr. Nilufar Abdullayeva", "Dr. Jasur Mirzayev", "Dr. Madina Saidova"];

const slotOf = (ms: number) => Math.floor(ms / MINUTE);
const isOrderSlot = (slot: number) => slot % ORDER_EVERY === 0;
const isAppointmentSlot = (slot: number) => slot % APPOINTMENT_EVERY === APPOINTMENT_OFFSET;

function latestSlot(from: number, matches: (slot: number) => boolean): number {
  let slot = from;
  while (!matches(slot)) slot -= 1;
  return slot;
}

/** Events with `since < slot start <= now`. */
function countSince(sinceMs: number, nowMs: number, matches: (slot: number) => boolean): number {
  let count = 0;
  for (let slot = slotOf(nowMs); slot * MINUTE > sinceMs; slot -= 1) {
    if (matches(slot)) count += 1;
  }
  return count;
}

const iso = (ms: number) => new Date(ms).toISOString();

/** The slot this process first answered in: events after it count towards the demo's pill counts. */
let startedSlot: number | null = null;

export function mockActivity(
  since: string | undefined,
  nowMs: number,
  base: { ordersProcessing: number; appointmentsPending: number; deliveryIssuesOpen: number },
): Activity {
  startedSlot ??= slotOf(nowMs);
  const parsed = since ? Date.parse(since) : Number.NaN;
  const sinceMs = Number.isFinite(parsed) ? Math.max(parsed, nowMs - DAY) : nowMs;
  const orderSlot = latestSlot(slotOf(nowMs), isOrderSlot);
  const appointmentSlot = latestSlot(slotOf(nowMs), isAppointmentSlot);
  const arrivedOrders = countSince(startedSlot * MINUTE, nowMs, isOrderSlot);
  const arrivedAppointments = countSince(startedSlot * MINUTE, nowMs, isAppointmentSlot);
  return {
    ordersProcessing: base.ordersProcessing + arrivedOrders,
    appointmentsPending: base.appointmentsPending + arrivedAppointments,
    deliveryIssuesOpen: base.deliveryIssuesOpen,
    latestOrder: {
      id: 10_300 + (orderSlot % 700),
      createdAt: iso(orderSlot * MINUTE),
      total: 150_000 + (orderSlot % 9) * 50_000,
      customerName: CUSTOMERS[orderSlot % CUSTOMERS.length] ?? "",
    },
    latestAppointment: {
      id: 5_000 + (appointmentSlot % 700),
      createdAt: iso(appointmentSlot * MINUTE),
      start: iso((appointmentSlot + 24 * 60) * MINUTE),
      specialistName: SPECIALISTS[appointmentSlot % SPECIALISTS.length] ?? "",
      customerName: CUSTOMERS[(appointmentSlot + 1) % CUSTOMERS.length] ?? "",
    },
    newOrders: countSince(sinceMs, nowMs, isOrderSlot),
    newAppointments: countSince(sinceMs, nowMs, isAppointmentSlot),
    generatedAt: iso(nowMs),
  };
}
