import "server-only";

import { apiFetch } from "./client";
import type {
  ApiBannerImageCreate,
  ApiBannerImageUse,
  ApiBannerImageUseResult,
  ApiHeroPictureCreate,
  ApiHeroPictureUseResult,
  ApiSceneTemplate,
  ApiSceneTemplateSave,
  ApiSceneAccept,
  ApiSceneAcceptResult,
  ApiSceneJob,
  ApiSceneJobCreate,
  ApiSceneStatus,
  ApiSceneTemplates,
} from "./types";

/**
 * The product scene endpoints (admin contract §2.20, backend f39170f). None is cached: the
 * status follows the ops console's switch, and the poller wants a fresh job on every call. The
 * writes take an optional Idempotency-Key; the editor sends one per dialog.
 */

const BASE = "/api/v1/admin";

export function apiSceneStatus(token: string) {
  return apiFetch<ApiSceneStatus>(`${BASE}/scenes/status/`, { token });
}

export function apiSceneTemplates(token: string) {
  return apiFetch<ApiSceneTemplates>(`${BASE}/scenes/templates/`, { token });
}

/** 202 a new job, 200 the image's queued or running job (which may be of another kind). */
export function apiStartSceneJob(
  token: string,
  productId: string,
  imageId: string,
  body: ApiSceneJobCreate,
  idempotencyKey: string,
) {
  return apiFetch<ApiSceneJob>(
    `${BASE}/products/${encodeURIComponent(productId)}/images/${encodeURIComponent(imageId)}/scenes/`,
    { method: "POST", body, token, idempotencyKey },
  );
}

export function apiGetSceneJob(token: string, id: string) {
  return apiFetch<ApiSceneJob>(`${BASE}/scenes/jobs/${encodeURIComponent(id)}/`, { token });
}

/** A scene → a new gallery image; a `fit` → the source image with its renditions. */
export function apiAcceptSceneJob(
  token: string,
  id: string,
  body: ApiSceneAccept,
  idempotencyKey: string,
) {
  return apiFetch<ApiSceneAcceptResult>(`${BASE}/scenes/jobs/${encodeURIComponent(id)}/accept/`, {
    method: "POST",
    body,
    token,
    idempotencyKey,
  });
}

export function apiDiscardSceneJob(token: string, id: string, idempotencyKey: string) {
  return apiFetch<ApiSceneJob>(`${BASE}/scenes/jobs/${encodeURIComponent(id)}/discard/`, {
    method: "POST",
    body: {},
    token,
    idempotencyKey,
  });
}

/** A finished scene staff typed → an AI template for everyone (201 the new template). */
export function apiSaveSceneTemplate(
  token: string,
  id: string,
  body: ApiSceneTemplateSave,
  idempotencyKey: string,
) {
  return apiFetch<ApiSceneTemplate>(`${BASE}/scenes/jobs/${encodeURIComponent(id)}/template/`, {
    method: "POST",
    body,
    token,
    idempotencyKey,
  });
}

/** A banner's AI image: 202 a new job, 200 the staff member's banner image still being made. */
export function apiStartBannerImage(
  token: string,
  body: ApiBannerImageCreate,
  idempotencyKey: string,
) {
  return apiFetch<ApiSceneJob>(`${BASE}/scenes/banner-images/`, {
    method: "POST",
    body,
    token,
    idempotencyKey,
  });
}

/** A finished banner image → a new banner (`banner_id` null) or an existing one's picture. */
export function apiUseBannerImage(
  token: string,
  id: string,
  body: ApiBannerImageUse,
  idempotencyKey: string,
) {
  return apiFetch<ApiBannerImageUseResult>(
    `${BASE}/scenes/jobs/${encodeURIComponent(id)}/banner/`,
    { method: "POST", body, token, idempotencyKey },
  );
}

/** A hero slide's AI picture (§2.22): 202 a new job, 200 the one being made for that slide and shape. */
export function apiStartHeroPicture(
  token: string,
  body: ApiHeroPictureCreate,
  idempotencyKey: string,
) {
  return apiFetch<ApiSceneJob>(`${BASE}/scenes/hero-pictures/`, {
    method: "POST",
    body,
    token,
    idempotencyKey,
  });
}

/** A finished hero picture → the slide's draft picture of its shape. */
export function apiUseHeroPicture(token: string, id: string, idempotencyKey: string) {
  return apiFetch<ApiHeroPictureUseResult>(`${BASE}/scenes/jobs/${encodeURIComponent(id)}/hero/`, {
    method: "POST",
    body: {},
    token,
    idempotencyKey,
  });
}

/* Templates in the admin (contract §2.20.9). The translation and the screening of a reference run
   in the request: a few seconds, so the writes get a longer timeout. */

/** 202 the `template` job: the worker has the AI check the new template, then saves it. */
export function apiCreateSceneTemplate(token: string, formData: FormData, idempotencyKey: string) {
  return apiFetch<ApiSceneJob>(`${BASE}/scenes/templates/`, {
    method: "POST",
    formData,
    token,
    idempotencyKey,
  });
}

/** 200 the template saved at once, or 202 the `template` job when the AI must check the edit. */
export function apiPatchSceneTemplate(
  token: string,
  id: string,
  formData: FormData,
  idempotencyKey: string,
) {
  return apiFetch<ApiSceneTemplate | ApiSceneJob>(
    `${BASE}/scenes/templates/${encodeURIComponent(id)}/`,
    { method: "PATCH", formData, token, idempotencyKey },
  );
}

/** «Rasmini yaratish»: 202 the job making the template's reference from its text. */
export function apiMakeTemplateReference(token: string, id: string, idempotencyKey: string) {
  return apiFetch<ApiSceneJob>(`${BASE}/scenes/templates/${encodeURIComponent(id)}/reference/`, {
    method: "POST",
    body: {},
    token,
    idempotencyKey,
  });
}
