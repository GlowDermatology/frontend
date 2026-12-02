/**
 * Storefront analytics summary (`GET admin/analytics/summary/`, backend B3): the sales and booking
 * funnels, the sessions, the top searches and the most viewed products of a dashboard window.
 */

export interface SalesFunnel {
  productView: number;
  addToCart: number;
  checkoutStart: number;
  purchase: number;
}

export interface BookingFunnel {
  bookingStart: number;
  bookingConfirmed: number;
}

export interface TopSearch {
  query: string;
  count: number;
}

export interface TopViewedProduct {
  productId: number;
  name: string;
  views: number;
}

export interface AnalyticsSummary {
  from: string;
  to: string;
  /** Distinct visitor sessions with any event. */
  sessions: number;
  funnel: SalesFunnel;
  bookingFunnel: BookingFunnel;
  /** At most 10. */
  topSearches: TopSearch[];
  /** At most 5. */
  topProducts: TopViewedProduct[];
}

export interface FunnelStep<K extends string = string> {
  key: K;
  count: number;
  /** Share of the first step, 0–100 with one decimal; `null` when the first step is 0. */
  ofFirst: number | null;
  /** Share of the step before (the first step has none), same rounding; `null` when that is 0. */
  ofPrevious: number | null;
}

/** `part / whole` as a percentage with one decimal; `null` when `whole` is not positive. */
export function conversionPercent(part: number, whole: number): number | null {
  if (!(whole > 0) || !Number.isFinite(part)) return null;
  return Math.round((part / whole) * 1000) / 10;
}

/** Steps of a funnel in order, each with its conversion from the first and from the previous step. */
export function funnelSteps<K extends string>(
  steps: ReadonlyArray<{ key: K; count: number }>,
): FunnelStep<K>[] {
  const first = steps[0]?.count ?? 0;
  return steps.map((step, index) => ({
    key: step.key,
    count: step.count,
    ofFirst: conversionPercent(step.count, first),
    ofPrevious: index === 0 ? null : conversionPercent(step.count, steps[index - 1]!.count),
  }));
}

export const SALES_FUNNEL_KEYS = ["productView", "addToCart", "checkoutStart", "purchase"] as const;
export type SalesFunnelKey = (typeof SALES_FUNNEL_KEYS)[number];
export const BOOKING_FUNNEL_KEYS = ["bookingStart", "bookingConfirmed"] as const;
export type BookingFunnelKey = (typeof BOOKING_FUNNEL_KEYS)[number];

export const salesFunnelSteps = (funnel: SalesFunnel) =>
  funnelSteps(SALES_FUNNEL_KEYS.map((key) => ({ key, count: funnel[key] })));
export const bookingFunnelSteps = (funnel: BookingFunnel) =>
  funnelSteps(BOOKING_FUNNEL_KEYS.map((key) => ({ key, count: funnel[key] })));
