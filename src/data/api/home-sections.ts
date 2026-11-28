import "server-only";

import { apiFetch, cachedGet } from "./client";
import type { ApiHomeSection, ApiHomeSections } from "./types";

/** Typed calls to the admin «Bosh sahifa» (contract §2.21): the sections, and a section's save. */

const BASE = "/api/v1/admin/home-sections";

export function apiListHomeSections(token: string) {
  return cachedGet<ApiHomeSections>(`${BASE}/`, {}, token);
}

export function apiPutHomeSection(
  token: string,
  key: string,
  ids: string[],
  idempotencyKey: string,
) {
  return apiFetch<ApiHomeSection>(`${BASE}/${encodeURIComponent(key)}/`, {
    method: "PUT",
    body: { ids },
    token,
    idempotencyKey,
  });
}
