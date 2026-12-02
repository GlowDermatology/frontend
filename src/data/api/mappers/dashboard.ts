import type {
  AppointmentKpis,
  DashboardData,
  DashboardQuery,
  FulfilmentCounters,
  SeriesPoint,
} from "@/domain/dashboard";
import { dashboardDataCopy } from "@/domain/copy/dashboard";
import { createFormatter, tashkentParts, toLocalIsoDate } from "@/lib/format";
import type { Locale } from "@/lib/i18n/locales";

import type { QueryValue } from "../client";
import type {
  ApiDashboard,
  ApiDashboardAppointments,
  ApiDashboardBucket,
  ApiDashboardFulfilment,
} from "../types";

/**
 * Dashboard: the screen's query → `dashboard/?range=&from=&to=` and the
 * answer → `DashboardData` (contract §2.10, §5.7).
 */

export function dashboardParams(query: DashboardQuery): Record<string, QueryValue> {
  return query.range === "custom"
    ? { range: "custom", from: query.from, to: query.to }
    : { range: query.range };
}

const empty = (b: ApiDashboardBucket) => b.orders === 0 && b.revenue === 0;

/**
 * Hour buckets of one day keep the window `[min(09:00, first non-empty),
 * max(21:00, last non-empty)]` (13 buckets when nothing falls outside); day
 * buckets and multi-day hour buckets are kept whole.
 */
export function windowBuckets(
  buckets: ReadonlyArray<ApiDashboardBucket>,
  bucket: ApiDashboard["bucket"],
): ApiDashboardBucket[] {
  if (bucket !== "hour" || buckets.length === 0) return [...buckets];
  const days = new Set(buckets.map((b) => toLocalIsoDate(b.start)));
  if (days.size > 1) return [...buckets];
  const hour = (b: ApiDashboardBucket) => tashkentParts(b.start).hours;
  const nonEmpty = buckets.filter((b) => !empty(b));
  const first = Math.min(9, ...nonEmpty.map(hour));
  const last = Math.max(21, ...nonEmpty.map(hour));
  return buckets.filter((b) => hour(b) >= first && hour(b) <= last);
}

/** The answer in the admin language's words and date formats (`locale`, default Uzbek). */
export function mapDashboard(api: ApiDashboard, locale: Locale = "uz"): DashboardData {
  const fmt = createFormatter(locale);
  const words = dashboardDataCopy[locale];
  const window = windowBuckets(api.buckets, api.bucket);
  const multiDayHours =
    api.bucket === "hour" && new Set(window.map((b) => toLocalIsoDate(b.start))).size > 1;
  const label = (b: ApiDashboardBucket): string => {
    if (api.bucket === "hour") {
      // Two-day custom ranges repeat the hours, so the day goes in front.
      return multiDayHours
        ? `${fmt.dayMonthShort(b.start)}, ${fmt.time(b.start)}`
        : fmt.time(b.start);
    }
    if (api.range === "week") {
      return `${fmt.weekdaysShort[tashkentParts(b.start).weekday]}, ${fmt.dayMonthShort(b.start)}`;
    }
    return fmt.dayMonthShort(b.start);
  };
  // `appointment_buckets` mirrors `buckets` one to one; matched by start so a window never shifts it.
  const appointmentsAt = new Map(api.appointment_buckets?.map((b) => [b.start, b.count]));
  const series: SeriesPoint[] = window.map((b) => ({
    label: label(b),
    revenue: b.revenue,
    orders: b.orders,
    appointments: appointmentsAt.get(b.start) ?? 0,
    start: b.start,
  }));
  const n = window.length;
  const axis = (b: ApiDashboardBucket | undefined): string =>
    !b ? "" : api.bucket === "hour" ? label(b) : fmt.dayMonthShort(b.start);

  return {
    range: api.range,
    from: api.from,
    to: api.to,
    bucket: api.bucket,
    axisNote: words.axisNote[api.bucket],
    axisLabels: [axis(window[0]), axis(window[Math.floor((n - 1) / 2)]), axis(window[n - 1])],
    series,
    previousPeriodOrders: api.previous_period_orders,
    previous: {
      orders: api.previous?.orders ?? api.previous_period_orders,
      revenue: api.previous?.revenue ?? 0,
      newCustomers: api.previous?.new_customers ?? 0,
    },
    appointments: mapAppointmentKpis(api.appointments),
    previousAppointments: mapAppointmentKpis(api.previous_appointments),
    topProducts: (api.top_products ?? []).map((p) => ({
      id: p.id,
      name: p.name,
      quantity: p.quantity,
      revenue: p.revenue,
    })),
    ordersByStatus: Object.entries(api.orders_by_status ?? {}).map(([status, count]) => ({
      status,
      count,
    })),
    stats: {
      orders: api.stats.orders,
      revenue: api.stats.revenue,
      newCustomers: api.stats.new_customers,
      ordersNote: words.ordersNote[api.range](api.previous_period_orders),
      totalCustomers: api.stats.total_customers,
      deletedCustomers: api.stats.deleted_customers,
      outOfStock: api.stats.out_of_stock,
    },
    attention: {
      btsFailed: api.attention.bts_failed,
      pendingAppointments: api.attention.pending_appointments,
      nextAppointmentAt: api.attention.next_appointment_at,
      newFromBillz: api.attention.new_from_billz,
      refundsNeedingAction: api.attention.refunds_needing_action,
      btsPollingFailing: api.attention.bts_polling_failing,
      cashbackPolicyMissing: api.attention.cashback_policy_missing ?? false,
      // Absent from a backend before Yandex Delivery.
      yandexFailing: api.attention.yandex_failing ?? false,
    },
    fulfilment: mapFulfilment(api.fulfilment),
  };
}

/** `appointments` / `previous_appointments`; zeros when an older API sends none. */
export function mapAppointmentKpis(
  api: ApiDashboardAppointments | null | undefined,
): AppointmentKpis {
  return {
    booked: api?.booked ?? 0,
    completed: api?.completed ?? 0,
    cancelled: api?.cancelled ?? 0,
    noShow: api?.no_show ?? 0,
    revenue: api?.revenue ?? 0,
  };
}

/** `dashboard.fulfilment` (plan §3.10) → the tiles' counters; `null` when the API has none. */
export function mapFulfilment(
  api: ApiDashboardFulfilment | null | undefined,
): FulfilmentCounters | null {
  if (!api) return null;
  return {
    paidToPrepare: api.paid_to_prepare,
    toHandToCourier: api.to_hand_to_courier,
    inDelivery: api.in_delivery,
    returning: api.returning,
    completedToday: api.completed_today,
    needsAction: api.needs_action,
    urgent: api.urgent,
  };
}
