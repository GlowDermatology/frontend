import "server-only";

import { apiFetch, cachedGet, type ApiResponse, type QueryValue } from "./client";
import type {
  ApiBanner,
  ApiBannerPatch,
  ApiBannerResults,
  ApiBulkResult,
  ApiCategory,
  ApiCategoryPatch,
  ApiCategoryResults,
  ApiCategoryWrite,
  ApiImageRenditionsPut,
  ApiImagesResponse,
  ApiJob,
  ApiPaginatedBanners,
  ApiPaginatedCategories,
  ApiPaginatedProducts,
  ApiProduct,
  ApiProductImage,
  ApiProductBulkRequest,
  ApiProductPatch,
  ApiProductStats,
  ApiProductWrite,
} from "./types";

/**
 * Typed calls to the catalog endpoints (contract §2.3–§2.5, §2.14). Reads go
 * through `cachedGet` (deduplicated per render), writes through `apiFetch`.
 * Every function throws `ApiError` for a non-2xx answer; the dispatchers in
 * `src/data/*.ts` and the Server Actions map those to `null` / `ActionResult`.
 */

const BASE = "/api/v1/admin";

/* --- Products --- */

export function apiListProducts(token: string, params: Record<string, QueryValue>) {
  return cachedGet<ApiPaginatedProducts>(`${BASE}/products/`, params, token);
}

export function apiGetProduct(token: string, id: string) {
  return cachedGet<ApiProduct>(`${BASE}/products/${encodeURIComponent(id)}/`, undefined, token);
}

export function apiProductStats(token: string) {
  return cachedGet<ApiProductStats>(`${BASE}/products/stats/`, undefined, token);
}

/** Keyed (contract §1.7 optional): a replay answers the stored 201 with the product id. */
export function apiCreateProduct(token: string, body: ApiProductWrite, idempotencyKey: string) {
  return apiFetch<ApiProduct>(`${BASE}/products/`, {
    method: "POST",
    body,
    token,
    idempotencyKey,
  });
}

export function apiPatchProduct(token: string, id: string, body: ApiProductPatch) {
  return apiFetch<ApiProduct>(`${BASE}/products/${encodeURIComponent(id)}/`, {
    method: "PATCH",
    body,
    token,
  });
}

/** Multipart with one `file` part; fetch sets the boundary (contract §2.3). */
export function apiUploadProductImage(token: string, id: string, formData: FormData) {
  return apiFetch<ApiProductImage>(`${BASE}/products/${encodeURIComponent(id)}/images/`, {
    method: "POST",
    formData,
    token,
    timeoutMs: 30_000,
  });
}

export function apiDeleteProductImage(token: string, id: string, imageId: string) {
  return apiFetch<undefined>(
    `${BASE}/products/${encodeURIComponent(id)}/images/${encodeURIComponent(imageId)}/`,
    { method: "DELETE", token },
  );
}

export function apiReorderProductImages(token: string, id: string, imageIds: number[]) {
  return apiFetch<ApiImagesResponse>(`${BASE}/products/${encodeURIComponent(id)}/images/order/`, {
    method: "PUT",
    body: { image_ids: imageIds },
    token,
  });
}

/** `{alt: {uz?, ru?, en?}}` → the image (leaf merge on the server). */
export function apiPatchProductImage(
  token: string,
  id: string,
  imageId: string,
  alt: Partial<Record<"uz" | "ru" | "en", string>>,
) {
  return apiFetch<ApiProductImage>(
    `${BASE}/products/${encodeURIComponent(id)}/images/${encodeURIComponent(imageId)}/`,
    { method: "PATCH", body: { alt }, token },
  );
}

/**
 * `PUT products/{id}/images/{image_id}/renditions/` (backend 0bcf0a5): per shape a crop
 * `[x, y, w, h]`, `"auto"` or `null`; a shape left out is kept. Answers the updated image.
 * Keyed (optional on the server): a retry of a lost answer replays it instead of re-rendering.
 */
export function apiPutProductImageRenditions(
  token: string,
  id: string,
  imageId: string,
  body: ApiImageRenditionsPut,
  idempotencyKey: string,
) {
  return apiFetch<ApiProductImage>(
    `${BASE}/products/${encodeURIComponent(id)}/images/${encodeURIComponent(imageId)}/renditions/`,
    { method: "PUT", body, token, idempotencyKey },
  );
}

/* --- Billz import and jobs --- */

export function apiStartBillzImport(token: string, idempotencyKey: string) {
  return apiFetch<ApiJob>(`${BASE}/integrations/billz/import/`, {
    method: "POST",
    body: {},
    token,
    idempotencyKey,
  });
}

export function apiGetJob(token: string, id: string): Promise<ApiResponse<ApiJob>> {
  // Not `cachedGet`: the poller wants a fresh answer on every call.
  return apiFetch<ApiJob>(`${BASE}/jobs/${encodeURIComponent(id)}/`, { token });
}

/* --- Categories --- */

export function apiListCategories(token: string, params: Record<string, QueryValue>) {
  return cachedGet<ApiPaginatedCategories>(`${BASE}/categories/`, params, token);
}

/** JSON, or multipart when an image is sent (gap ADM-5.1, contract §2.4). */
type CategoryBody<T> = { json: T } | { formData: FormData };

function categoryRequest<T>(body: CategoryBody<T>) {
  return "json" in body
    ? { body: body.json }
    : { formData: body.formData, timeoutMs: 30_000 as const };
}

export function apiCreateCategory(
  token: string,
  body: CategoryBody<ApiCategoryWrite>,
  idempotencyKey: string,
) {
  return apiFetch<ApiCategory>(`${BASE}/categories/`, {
    method: "POST",
    ...categoryRequest(body),
    token,
    idempotencyKey,
  });
}

export function apiPatchCategory(
  token: string,
  slug: string,
  body: CategoryBody<ApiCategoryPatch>,
  idempotencyKey: string,
) {
  return apiFetch<ApiCategory>(`${BASE}/categories/${encodeURIComponent(slug)}/`, {
    method: "PATCH",
    ...categoryRequest(body),
    token,
    idempotencyKey,
  });
}

export function apiDeleteCategory(token: string, slug: string) {
  return apiFetch<undefined>(`${BASE}/categories/${encodeURIComponent(slug)}/`, {
    method: "DELETE",
    token,
  });
}

export function apiReorderCategories(token: string, slugs: string[]) {
  return apiFetch<ApiCategoryResults>(`${BASE}/categories/order/`, {
    method: "PUT",
    body: { slugs },
    token,
  });
}

/* --- Banners --- */

export function apiListBanners(token: string, params: Record<string, QueryValue>) {
  return cachedGet<ApiPaginatedBanners>(`${BASE}/banners/`, params, token);
}

export function apiGetBanner(token: string, id: string) {
  return apiFetch<ApiBanner>(`${BASE}/banners/${encodeURIComponent(id)}/`, { token });
}

export function apiCreateBanner(token: string, formData: FormData, idempotencyKey: string) {
  return apiFetch<ApiBanner>(`${BASE}/banners/`, {
    method: "POST",
    formData,
    token,
    idempotencyKey,
    timeoutMs: 30_000,
  });
}

/** JSON when there is no new image, multipart otherwise (contract §2.5). */
export function apiPatchBanner(
  token: string,
  id: string,
  body: { json: ApiBannerPatch } | { formData: FormData },
  idempotencyKey: string,
) {
  const path = `${BASE}/banners/${encodeURIComponent(id)}/`;
  return "json" in body
    ? apiFetch<ApiBanner>(path, { method: "PATCH", body: body.json, token, idempotencyKey })
    : apiFetch<ApiBanner>(path, {
        method: "PATCH",
        formData: body.formData,
        token,
        idempotencyKey,
        timeoutMs: 30_000,
      });
}

export function apiDeleteBanner(token: string, id: string) {
  return apiFetch<undefined>(`${BASE}/banners/${encodeURIComponent(id)}/`, {
    method: "DELETE",
    token,
  });
}

export function apiReorderBanners(token: string, ids: number[]) {
  return apiFetch<ApiBannerResults>(`${BASE}/banners/order/`, {
    method: "PUT",
    body: { ids },
    token,
  });
}

/**
 * `POST products/bulk/`: one action for up to 50 products, each in its own transaction (a refusal
 * fails that product only). Idempotent: a replay answers the stored result.
 */
export function apiBulkProducts(
  token: string,
  body: ApiProductBulkRequest,
  idempotencyKey: string,
) {
  return apiFetch<ApiBulkResult>(`${BASE}/products/bulk/`, {
    method: "POST",
    body,
    token,
    idempotencyKey,
    timeoutMs: 60_000,
  });
}
