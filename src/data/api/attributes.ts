import "server-only";

import type { AttributeKind } from "@/domain/attribute";

import { apiFetch, cachedGet, type QueryValue } from "./client";
import type {
  ApiAttribute,
  ApiAttributePatch,
  ApiAttributeResults,
  ApiAttributeWrite,
  ApiPaginatedAttributes,
} from "./types";

/**
 * Typed calls to `admin/brands/`, `admin/skin-types/` and `admin/concerns/` (backend B2). The three
 * resources have one shape and one set of endpoints, so each function takes the `kind`, which is
 * also the path segment. A non-2xx answer throws `ApiError`, like the other catalog calls.
 */

const base = (kind: AttributeKind) => `/api/v1/admin/${kind}`;

export function apiListAttributes(
  token: string,
  kind: AttributeKind,
  params: Record<string, QueryValue>,
) {
  return cachedGet<ApiPaginatedAttributes>(`${base(kind)}/`, params, token);
}

export function apiCreateAttribute(token: string, kind: AttributeKind, body: ApiAttributeWrite) {
  return apiFetch<ApiAttribute>(`${base(kind)}/`, { method: "POST", body, token });
}

export function apiPatchAttribute(
  token: string,
  kind: AttributeKind,
  slug: string,
  body: ApiAttributePatch,
) {
  return apiFetch<ApiAttribute>(`${base(kind)}/${encodeURIComponent(slug)}/`, {
    method: "PATCH",
    body,
    token,
  });
}

/** A brand in use answers 409 `brand_in_use`; skin types and concerns are detached first. */
export function apiDeleteAttribute(token: string, kind: AttributeKind, slug: string) {
  return apiFetch<undefined>(`${base(kind)}/${encodeURIComponent(slug)}/`, {
    method: "DELETE",
    token,
  });
}

export function apiReorderAttributes(token: string, kind: AttributeKind, slugs: string[]) {
  return apiFetch<ApiAttributeResults>(`${base(kind)}/order/`, {
    method: "PUT",
    body: { slugs },
    token,
  });
}
