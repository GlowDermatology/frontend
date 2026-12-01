/**
 * The shell's activity feed (`GET admin/activity/`): what changed since the last poll, plus the
 * counts the sidebar pills show. Camel-cased by the data seam; the browser reads the route's JSON
 * as exactly this shape (`parseActivity` checks it).
 */

export interface ActivityOrder {
  id: number;
  createdAt: string;
  total: number;
  customerName: string;
}

export interface ActivityAppointment {
  id: number;
  createdAt: string;
  /** The visit's start (ISO, with offset). */
  start: string;
  specialistName: string;
  customerName: string;
}

export interface Activity {
  ordersProcessing: number;
  appointmentsPending: number;
  deliveryIssuesOpen: number;
  latestOrder: ActivityOrder | null;
  latestAppointment: ActivityAppointment | null;
  /** Orders / appointments created after the request's `since`. */
  newOrders: number;
  newAppointments: number;
  generatedAt: string;
}

export type ActivityResult =
  { ok: true; activity: Activity } | { ok: false; status: 401 | 403 | 502 };
