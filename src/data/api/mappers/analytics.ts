import type { AnalyticsSummary } from "@/domain/analytics";

import type { ApiAnalyticsSummary } from "../types";

/** `analytics/summary/` → `AnalyticsSummary` (backend B3). */
export function mapAnalyticsSummary(api: ApiAnalyticsSummary): AnalyticsSummary {
  return {
    from: api.from,
    to: api.to,
    sessions: api.sessions,
    funnel: {
      productView: api.funnel.product_view,
      addToCart: api.funnel.add_to_cart,
      checkoutStart: api.funnel.checkout_start,
      purchase: api.funnel.purchase,
    },
    bookingFunnel: {
      bookingStart: api.booking_funnel.booking_start,
      bookingConfirmed: api.booking_funnel.booking_confirmed,
    },
    topSearches: api.top_searches.map((s) => ({ query: s.query, count: s.count })),
    topProducts: api.top_products.map((p) => ({
      productId: p.product_id,
      name: p.name,
      views: p.views,
    })),
  };
}
