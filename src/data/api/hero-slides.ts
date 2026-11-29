import "server-only";

import type { HeroImageShape, HeroSlideAction } from "@/domain/hero-admin";

import { apiFetch, cachedGet } from "./client";
import type { ApiHeroSlide, ApiHeroSlideCreate, ApiHeroSlidePatch, ApiHeroSlides } from "./types";

/**
 * Typed calls to the admin hero slides (contract §2.22): the working list and the archive, a slide's
 * draft, its two pictures, the transitions between draft, published and archived, and the order.
 */

const BASE = "/api/v1/admin/hero-slides";
const one = (id: string) => `${BASE}/${encodeURIComponent(id)}`;

export function apiListHeroSlides(token: string, archived: boolean) {
  return cachedGet<ApiHeroSlides>(`${BASE}/`, archived ? { archived: true } : {}, token);
}

export function apiCreateHeroSlide(
  token: string,
  body: ApiHeroSlideCreate,
  idempotencyKey: string,
) {
  return apiFetch<ApiHeroSlide>(`${BASE}/`, { method: "POST", body, token, idempotencyKey });
}

export function apiGetHeroSlide(token: string, id: string) {
  return apiFetch<ApiHeroSlide>(`${one(id)}/`, { token });
}

export function apiPatchHeroSlide(
  token: string,
  id: string,
  body: ApiHeroSlidePatch,
  idempotencyKey: string,
) {
  return apiFetch<ApiHeroSlide>(`${one(id)}/`, { method: "PATCH", body, token, idempotencyKey });
}

/** Multipart: `image` (the photo), `shape` and an optional `crop` (a JSON array as text). */
export function apiPutHeroSlidePicture(
  token: string,
  id: string,
  formData: FormData,
  idempotencyKey: string,
) {
  return apiFetch<ApiHeroSlide>(`${one(id)}/picture/`, {
    method: "PUT",
    formData,
    token,
    idempotencyKey,
    timeoutMs: 30_000,
  });
}

export function apiDeleteHeroSlidePicture(
  token: string,
  id: string,
  shape: HeroImageShape,
  idempotencyKey: string,
) {
  return apiFetch<ApiHeroSlide>(`${one(id)}/picture/`, {
    method: "DELETE",
    query: { shape },
    token,
    idempotencyKey,
  });
}

/** `publish`, `unpublish`, `discard`, `archive` or `restore`. */
export function apiHeroSlideAction(
  token: string,
  id: string,
  action: HeroSlideAction,
  idempotencyKey: string,
) {
  return apiFetch<ApiHeroSlide>(`${one(id)}/${action}/`, {
    method: "POST",
    token,
    idempotencyKey,
  });
}

export function apiDeleteHeroSlide(token: string, id: string, idempotencyKey: string) {
  return apiFetch<undefined>(`${one(id)}/`, { method: "DELETE", token, idempotencyKey });
}

/** The complete new order: every slide that is not archived, each once. */
export function apiReorderHeroSlides(token: string, ids: number[], idempotencyKey: string) {
  return apiFetch<ApiHeroSlides>(`${BASE}/order/`, {
    method: "PUT",
    body: { ids },
    token,
    idempotencyKey,
  });
}
