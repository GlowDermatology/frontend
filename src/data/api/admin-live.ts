import "server-only";

import { apiFetch } from "./client";
import type { ApiAdminActivity, ApiAdminSearch } from "./types";

const BASE = "/api/v1/admin";

/**
 * `GET admin/activity/?since=<iso>` (`admin_activity`): uncached (the 30 s poll), `since` is
 * clamped to 24 hours by the server.
 */
export function apiAdminActivity(token: string, since: string | undefined) {
  return apiFetch<ApiAdminActivity>(`${BASE}/activity/`, { token, query: { since } });
}

/** `GET admin/search/?q=` (`admin_search`, 2–64 characters; its own throttle). */
export function apiAdminSearch(token: string, q: string, signal?: AbortSignal) {
  return apiFetch<ApiAdminSearch>(`${BASE}/search/`, { token, query: { q }, signal });
}
