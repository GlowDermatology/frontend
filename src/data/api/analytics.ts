import "server-only";

import { cachedGet, type QueryValue } from "./client";
import type { ApiAnalyticsSummary } from "./types";

/** `GET /api/v1/admin/analytics/summary/?range=&from=&to=` (backend B3): the dashboard's range. */
export function apiAnalyticsSummary(token: string, params: Record<string, QueryValue>) {
  return cachedGet<ApiAnalyticsSummary>(`/api/v1/admin/analytics/summary/`, params, token);
}
