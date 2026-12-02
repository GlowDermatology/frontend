import type { AnalyticsSummary } from "@/domain/analytics";
import type { DashboardQuery } from "@/domain/dashboard";

import { PRODUCTS } from "./catalog";

/**
 * Mock of `getAnalyticsSummary`: a fixed demo funnel scaled by the length of the window, so the
 * cards have something to show in every range (the mock backend records no storefront events).
 */
const SCALE = { today: 1, week: 6, month: 24, custom: 4 } as const;

const SEARCHES: ReadonlyArray<readonly [query: string, count: number]> = [
  ["sunscreen spf 50", 64],
  ["niacinamide", 51],
  ["retinol", 47],
  ["cerave", 39],
  ["hyaluronic acid", 33],
  ["la roche-posay", 28],
  ["cream for dry skin", 21],
  ["vitamin c", 18],
  ["cleanser", 14],
  ["acne patch", 9],
];

export async function getAnalyticsSummary(query: DashboardQuery): Promise<AnalyticsSummary> {
  const k = SCALE[query.range];
  return {
    from: "from" in query ? query.from : "",
    to: "to" in query ? query.to : "",
    sessions: 420 * k,
    funnel: {
      productView: 310 * k,
      addToCart: 96 * k,
      checkoutStart: 58 * k,
      purchase: 37 * k,
    },
    bookingFunnel: { bookingStart: 44 * k, bookingConfirmed: 29 * k },
    topSearches: SEARCHES.map(([text, count]) => ({ query: text, count: count * k })),
    topProducts: PRODUCTS.slice(0, 5).map((product, i) => ({
      productId: Number(product.id) || i + 1,
      name: product.billzName,
      views: (120 - i * 17) * k,
    })),
  };
}
