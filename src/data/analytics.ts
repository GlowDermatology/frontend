import "server-only";

import type { AnalyticsSummary } from "@/domain/analytics";
import type { DashboardQuery } from "@/domain/dashboard";

import { apiAnalyticsSummary } from "./api/analytics";
import { dashboardParams } from "./api/mappers/dashboard";
import { mapAnalyticsSummary } from "./api/mappers/analytics";
import { requireApiToken } from "./auth";
import * as mock from "./mock/analytics.queries";
import { dataSource } from "./source";

/**
 * Analytics summary read seam (backend B3): the funnels, sessions, top searches and most viewed
 * products of the dashboard's range (the same `range` / `from` / `to` query). The mock body lives
 * in `./mock/analytics.queries.ts`.
 */
export async function getAnalyticsSummary(query: DashboardQuery): Promise<AnalyticsSummary> {
  if ((await dataSource()) === "api") {
    const token = await requireApiToken();
    return mapAnalyticsSummary((await apiAnalyticsSummary(token, dashboardParams(query))).data);
  }
  return mock.getAnalyticsSummary(query);
}
