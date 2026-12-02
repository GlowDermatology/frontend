import "server-only";

import type { Activity, ActivityResult } from "@/domain/activity";

import { apiAdminActivity } from "./api/admin-live";
import { isApiError } from "./api/errors";
import type { ApiAdminActivity } from "./api/types";
import { getPendingAppointments } from "./appointments";
import { getMe, verifyStaff } from "./auth";
import { mockActivity } from "./mock/activity";
import { getIssueAlerts as mockIssueAlerts } from "./mock/delivery-issues.queries";
import { getOrderStatusCounts } from "./orders";
import { dataSource } from "./source";

/**
 * The shell's activity feed read seam (`GET admin/activity/?since=`, operation `admin_activity`):
 * the sidebar counts plus what is new since `since`. Mock mode answers a deterministic fake that
 * reports an order every 5 minutes and a booking every 7, so the toasts and pills can be demoed.
 */

export function mapActivity(data: ApiAdminActivity): Activity {
  return {
    ordersProcessing: data.orders_processing,
    appointmentsPending: data.appointments_pending,
    deliveryIssuesOpen: data.delivery_issues_open,
    latestOrder: data.latest_order && {
      id: data.latest_order.id,
      createdAt: data.latest_order.created_at,
      total: data.latest_order.total,
      customerName: data.latest_order.customer_name,
    },
    latestAppointment: data.latest_appointment && {
      id: data.latest_appointment.id,
      createdAt: data.latest_appointment.created_at,
      start: data.latest_appointment.start,
      specialistName: data.latest_appointment.specialist_name,
      customerName: data.latest_appointment.customer_name,
    },
    newOrders: data.new_orders,
    newAppointments: data.new_appointments,
    generatedAt: data.generated_at,
  };
}

/** No session → 401, a specialist → 403 (the poll stops); an API failure → 502 (the poll backs off). */
export async function getActivity(since: string | undefined): Promise<ActivityResult> {
  const session = await verifyStaff();
  if (!session.ok) return { ok: false, status: 401 };
  // Admin-only (the API answers 403 to a specialist): the specialist workspace never polls it.
  if ((await getMe())?.role === "specialist") return { ok: false, status: 403 };
  if ((await dataSource()) === "api" && session.mode === "api") {
    try {
      const { data } = await apiAdminActivity(session.token, since);
      return { ok: true, activity: mapActivity(data) };
    } catch (error) {
      if (isApiError(error) && (error.status === 401 || error.status === 403)) {
        return { ok: false, status: error.status };
      }
      if (isApiError(error)) return { ok: false, status: 502 };
      throw error;
    }
  }
  const [orders, pending, issues] = await Promise.all([
    getOrderStatusCounts({ period: "all" }),
    getPendingAppointments(),
    mockIssueAlerts(),
  ]);
  return {
    ok: true,
    activity: mockActivity(since, Date.now(), {
      ordersProcessing: orders.processing,
      appointmentsPending: pending.count,
      deliveryIssuesOpen: issues.open,
    }),
  };
}
