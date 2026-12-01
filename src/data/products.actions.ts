"use server";

import { z } from "zod";

import {
  BULK_MAX,
  PRODUCT_BULK_ACTIONS,
  type BulkResult,
  type ProductBulkInput,
} from "@/domain/bulk";
import { catalogDataCopy, type CatalogDataCopy } from "@/domain/copy/catalog";
import type { Job } from "@/domain/job";
import {
  ALT_MAX_LENGTH,
  productDisplayName,
  type ImageAlt,
  type Product,
  type ProductImage,
  type RenditionChanges,
} from "@/domain/product";
import { getAdminLocale } from "@/lib/i18n/admin-locale";
import type { Locale } from "@/lib/i18n/locales";

import {
  apiMutation,
  fieldErrorsFrom,
  guardAction,
  idempotencyKeySchemas,
  sessionToken,
} from "./action-guard";
import {
  apiBulkProducts,
  apiCreateProduct,
  apiDeleteProductImage,
  apiGetProduct,
  apiPatchProduct,
  apiPatchProductImage,
  apiPutProductImageRenditions,
  apiReorderProductImages,
  apiStartBillzImport,
  apiUploadProductImage,
} from "./api/catalog";
import {
  mapJob,
  mapProduct,
  mapProductImage,
  toActionResult,
  TOP_LEVEL_ERROR,
} from "./api/mappers";
import {
  PRODUCT_FIELD_REMAP,
  productCreateBody,
  productFullPatchBody,
  productPatchBody,
} from "./api/mappers/products";
import { getJob } from "./jobs";
import { mapBulkResult } from "./api/mappers/bulk";
import * as mock from "./mock/products.actions";
import { searchActiveProducts } from "./products";
import {
  imageFileSchemas,
  MAX_IMAGES,
  productBaselineSchema,
  productFormSchemas,
  renditionChangesSchema,
  type ProductBaseline,
  type ProductFormValues,
} from "./products.schema";
import { dataSource } from "./source";
import type { ActionResult } from "./types";

/**
 * Product mutations (spec "Frontend wiring › Server Actions", contract §2.3
 * and §7.7). The editor orchestrates a save as: `saveProduct` (create forced
 * hidden, or patch) → `uploadProductImage` per new file → `deleteProductImage`
 * per removed image → `reorderProductImages` → `saveProduct` again with
 * `status: "active"` when activation was requested → redirect on create.
 * Mock bodies live in `./mock/products.actions.ts`; the api branch maps to
 * `POST products/`, `PATCH products/{id}/`, `POST products/{id}/images/`,
 * `DELETE products/{id}/images/{imageId}/` and `PUT products/{id}/images/order/`.
 * The create is idempotent-keyed (a lost answer is replayed with the id);
 * the patches carry only what changed against the editor's baseline. Images
 * are not keyed: the client posts each file once and remembers the answer.
 */

const productIdSchema = z.string().trim().min(1).max(64);
const imageIdSchema = z.string().trim().min(1).max(64);
/** API ids are integers; anything else cannot exist on the server. */
const apiIdSchema = z.string().regex(/^\d{1,18}$/);

/** The admin language's messages and the locale itself (cookie `gd_admin_language`). */
async function messages(): Promise<{ m: CatalogDataCopy; locale: Locale }> {
  const locale = await getAdminLocale();
  return { m: catalogDataCopy[locale], locale };
}

async function apiSaveProduct(
  token: string,
  id: string | null,
  values: ProductFormValues,
  baseline: ProductBaseline | null,
  key: string,
  m: CatalogDataCopy,
): Promise<ActionResult<Product>> {
  try {
    if (id === null) {
      // Keyed (contract §1.7): a create whose answer was lost is replayed
      // with its id instead of failing on `billz_id` `unique`.
      const { data } = await apiCreateProduct(token, productCreateBody(values), key);
      return { ok: true, data: mapProduct(data) };
    }
    if (!apiIdSchema.safeParse(id).success) {
      return { ok: false, error: m.productNotFound, code: "not_found" };
    }
    // No baseline (a caller outside the editor): every editable field is sent.
    const body = baseline ? productPatchBody(baseline, values) : productFullPatchBody(values);
    if (Object.keys(body).length === 0) {
      return { ok: true, data: mapProduct((await apiGetProduct(token, id)).data) };
    }
    const { data } = await apiPatchProduct(token, id, body);
    return { ok: true, data: mapProduct(data) };
  } catch (error) {
    const failure = toActionResult(error, PRODUCT_FIELD_REMAP);
    // Billz is the only provider a product write calls (create, or a changed
    // `billz_id`): its 503 says so, and that the form kept everything (M3).
    return failure.code === "provider_unavailable"
      ? { ...failure, error: m.billzUnavailable }
      : failure;
  }
}

/**
 * Creates the product (`id: null`, always hidden, keyed with `key`) or
 * patches it with what differs from `baseline` — the values the editor
 * loaded — so concurrent edits by another admin to other fields survive.
 */
export async function saveProduct(
  id: string | null,
  values: ProductFormValues,
  baseline: ProductBaseline | null,
  key: string,
  csrf: string,
): Promise<ActionResult<Product>> {
  const guard = await guardAction(csrf);
  if (!guard.ok) return guard;
  const { m, locale } = await messages();
  const parsedId = z.union([productIdSchema, z.null()]).safeParse(id);
  if (!parsedId.success) return { ok: false, error: m.productNotFound, code: "not_found" };
  const parsedKey = z.object({ key: idempotencyKeySchemas[locale] }).safeParse({ key });
  if (!parsedKey.success) return fieldErrorsFrom(parsedKey.error, m.checkFields);
  const parsed = productFormSchemas[locale].safeParse(values);
  if (!parsed.success) return fieldErrorsFrom(parsed.error, m.checkFields);
  const parsedBaseline = productBaselineSchema.nullable().safeParse(baseline);
  if (!parsedBaseline.success) return fieldErrorsFrom(parsedBaseline.error, m.checkFields);
  if ((await dataSource()) === "api") {
    return apiMutation("saveProduct", () =>
      apiSaveProduct(
        sessionToken(guard.session),
        parsedId.data,
        parsed.data,
        parsedBaseline.data,
        parsedKey.data.key,
        m,
      ),
    );
  }
  return mock.saveProduct(parsedId.data, parsed.data);
}

/** `formData` carries one `file` (JPEG/PNG/WebP, ≤ 5 MiB). */
export async function uploadProductImage(
  productId: string,
  formData: FormData,
  csrf: string,
): Promise<ActionResult<ProductImage>> {
  const guard = await guardAction(csrf);
  if (!guard.ok) return guard;
  const { m, locale } = await messages();
  const parsed = z
    .object({ productId: productIdSchema, file: imageFileSchemas[locale] })
    .safeParse({ productId, file: formData.get("file") });
  if (!parsed.success) return fieldErrorsFrom(parsed.error, m.checkImage);
  if ((await dataSource()) === "api") {
    return apiMutation("uploadProductImage", async () => {
      try {
        const body = new FormData();
        body.set("file", parsed.data.file, parsed.data.file.name);
        const { data } = await apiUploadProductImage(
          sessionToken(guard.session),
          parsed.data.productId,
          body,
        );
        return { ok: true, data: mapProductImage(data) };
      } catch (error) {
        // `images` (max_items) is about the product, not the picked file.
        return toActionResult(error, { images: TOP_LEVEL_ERROR });
      }
    });
  }
  return mock.uploadProductImage(parsed.data.productId, parsed.data.file);
}

export async function deleteProductImage(
  productId: string,
  imageId: string,
  csrf: string,
): Promise<ActionResult<{ id: string }>> {
  const guard = await guardAction(csrf);
  if (!guard.ok) return guard;
  const parsed = z
    .object({ productId: productIdSchema, imageId: imageIdSchema })
    .safeParse({ productId, imageId });
  if (!parsed.success) return fieldErrorsFrom(parsed.error, (await messages()).m.checkFields);
  if ((await dataSource()) === "api") {
    return apiMutation("deleteProductImage", async () => {
      try {
        await apiDeleteProductImage(
          sessionToken(guard.session),
          parsed.data.productId,
          parsed.data.imageId,
        );
        return { ok: true, data: { id: parsed.data.imageId } };
      } catch (error) {
        return toActionResult(error);
      }
    });
  }
  return mock.deleteProductImage(parsed.data.productId, parsed.data.imageId);
}

/** The changed alt texts of one photo (`PATCH products/{id}/images/{image_id}/`). */
export async function updateProductImageAlt(
  productId: string,
  imageId: string,
  alt: Partial<ImageAlt>,
  csrf: string,
): Promise<ActionResult<ProductImage>> {
  const guard = await guardAction(csrf);
  if (!guard.ok) return guard;
  const { m } = await messages();
  const text = z.string().trim().max(ALT_MAX_LENGTH, m.maxChars(ALT_MAX_LENGTH)).optional();
  const parsed = z
    .object({
      productId: productIdSchema,
      imageId: imageIdSchema,
      alt: z.object({ uz: text, ru: text, en: text }).strict(),
    })
    .safeParse({ productId, imageId, alt });
  if (!parsed.success) return fieldErrorsFrom(parsed.error, m.checkFields);
  if ((await dataSource()) === "api") {
    return apiMutation("updateProductImageAlt", async () => {
      try {
        const { data } = await apiPatchProductImage(
          sessionToken(guard.session),
          parsed.data.productId,
          parsed.data.imageId,
          parsed.data.alt,
        );
        return { ok: true, data: mapProductImage(data) };
      } catch (error) {
        return toActionResult(error);
      }
    });
  }
  return mock.updateProductImageAlt(parsed.data.imageId, parsed.data.alt);
}

/**
 * The screen shapes of one saved photo (`PUT products/{id}/images/{image_id}/renditions/`,
 * backend 0bcf0a5): per shape a crop `[x, y, w, h]`, `"auto"` or `null` (removed); a shape left
 * out of `changes` is kept. Answers the updated photo; the server's `invalid_crop` /
 * `crop_too_small` come back as `fieldErrors.portrait` / `fieldErrors.square`. Keyed with the
 * dialog's idempotency key, so a retry after a lost answer is replayed, not rendered twice.
 */
export async function updateProductImageRenditions(
  productId: string,
  imageId: string,
  changes: RenditionChanges,
  key: string,
  csrf: string,
): Promise<ActionResult<ProductImage>> {
  const guard = await guardAction(csrf);
  if (!guard.ok) return guard;
  const { m, locale } = await messages();
  const parsed = z
    .object({
      productId: productIdSchema,
      imageId: imageIdSchema,
      changes: renditionChangesSchema,
      key: idempotencyKeySchemas[locale],
    })
    .safeParse({ productId, imageId, changes, key });
  if (!parsed.success) return fieldErrorsFrom(parsed.error, m.checkImage);
  if ((await dataSource()) === "api") {
    if (!apiIdSchema.safeParse(parsed.data.imageId).success) {
      return { ok: false, error: m.notFoundShort, code: "not_found" };
    }
    return apiMutation("updateProductImageRenditions", async () => {
      try {
        const { data } = await apiPutProductImageRenditions(
          sessionToken(guard.session),
          parsed.data.productId,
          parsed.data.imageId,
          parsed.data.changes,
          parsed.data.key,
        );
        return { ok: true, data: mapProductImage(data) };
      } catch (error) {
        return toActionResult(error);
      }
    });
  }
  return mock.updateProductImageRenditions(
    parsed.data.productId,
    parsed.data.imageId,
    parsed.data.changes,
  );
}

/** The full ordered list of the product's image ids (first = main image). */
export async function reorderProductImages(
  productId: string,
  imageIds: string[],
  csrf: string,
): Promise<ActionResult<{ imageIds: string[] }>> {
  const guard = await guardAction(csrf);
  if (!guard.ok) return guard;
  const { m } = await messages();
  const parsed = z
    .object({
      productId: productIdSchema,
      imageIds: z
        .array(imageIdSchema)
        .max(MAX_IMAGES, m.tooManyImages(MAX_IMAGES))
        .refine((ids) => new Set(ids).size === ids.length, { error: m.imagesRepeated }),
    })
    .safeParse({ productId, imageIds });
  if (!parsed.success) return fieldErrorsFrom(parsed.error, m.checkImageOrder);
  if ((await dataSource()) === "api") {
    return apiMutation("reorderProductImages", async () => {
      const ids = parsed.data.imageIds.map((id) => Number(id));
      if (ids.some((id) => !Number.isInteger(id))) {
        return { ok: false, error: m.checkImageOrder, code: "mismatch" };
      }
      try {
        const { data } = await apiReorderProductImages(
          sessionToken(guard.session),
          parsed.data.productId,
          ids,
        );
        const ordered = [...data.images].sort((a, b) => a.position - b.position);
        return { ok: true, data: { imageIds: ordered.map((image) => String(image.id)) } };
      } catch (error) {
        return toActionResult(error);
      }
    });
  }
  return mock.reorderProductImages(parsed.data.productId, parsed.data.imageIds);
}

/**
 * `POST integrations/billz/import/` → the job (202). Single-flight on the
 * server: a running import is returned instead of a new one. The client polls
 * it with `pollJob` until it is `succeeded` or `failed`. `search` is the
 * products list's search, read by the demo only (a term ending in `9999`
 * makes the demo's Billz listing incomplete); the API never receives it.
 */
export async function importFromBillz(
  key: string,
  csrf: string,
  search?: string,
): Promise<ActionResult<Job>> {
  const guard = await guardAction(csrf);
  if (!guard.ok) return guard;
  const { m, locale } = await messages();
  const parsedKey = z
    .object({ key: idempotencyKeySchemas[locale], search: z.string().max(200).optional() })
    .safeParse({ key, search });
  if (!parsedKey.success) return fieldErrorsFrom(parsedKey.error, m.checkFields);
  if ((await dataSource()) === "api") {
    return apiMutation("importFromBillz", async () => {
      try {
        const { data } = await apiStartBillzImport(sessionToken(guard.session), parsedKey.data.key);
        return { ok: true, data: mapJob(data) };
      } catch (error) {
        return toActionResult(error);
      }
    });
  }
  return mock.importFromBillz(parsedKey.data.search);
}

/** `GET jobs/{id}/` for the import poller (a read: no refresh, no idempotency key). */
export async function pollJob(id: string, csrf: string): Promise<ActionResult<Job>> {
  const guard = await guardAction(csrf);
  if (!guard.ok) return guard;
  const parsedId = z.string().trim().min(1).max(64).safeParse(id);
  const { m } = await messages();
  if (!parsedId.success) return { ok: false, error: m.jobNotFound, code: "not_found" };
  try {
    const token = guard.session.mode === "api" ? guard.session.token : null;
    const job = await getJob(parsedId.data, token);
    if (!job) return { ok: false, error: m.jobNotFound, code: "not_found" };
    return { ok: true, data: job };
  } catch (error) {
    return toActionResult(error);
  }
}

/** A product as the pickers show it (banner links). */
export interface ProductPick {
  id: string;
  name: string;
  billzId: string;
  imageUrl?: string;
}

/** Active products matching `q` (up to 8), for the banner link picker. */
export async function searchProducts(
  q: string,
  csrf: string,
): Promise<ActionResult<ProductPick[]>> {
  const guard = await guardAction(csrf);
  if (!guard.ok) return guard;
  const parsed = z.string().trim().max(64).safeParse(q);
  if (!parsed.success) return { ok: true, data: [] };
  try {
    const products = await searchActiveProducts(parsed.data);
    return {
      ok: true,
      data: products.map((product) => {
        const pick: ProductPick = {
          id: product.id,
          name: productDisplayName(product),
          billzId: product.billzId,
        };
        if (product.mainImageUrl) pick.imageUrl = product.mainImageUrl;
        return pick;
      }),
    };
  } catch (error) {
    return toActionResult(error);
  }
}

/**
 * One action for up to 50 selected products (`POST products/bulk/`, idempotent by the client's
 * key): publish, hide, set a category, set or clear the promo flag. ONE request and one
 * `refresh()`; a refusal (an active product needs a category and a photo, ...) fails that product
 * only and comes back in its result row.
 */
export async function bulkProducts(
  ids: number[],
  input: ProductBulkInput,
  key: string,
  csrf: string,
): Promise<ActionResult<BulkResult>> {
  const guard = await guardAction(csrf);
  if (!guard.ok) return guard;
  const locale = await getAdminLocale();
  const m = catalogDataCopy[locale];
  const parsed = z
    .object({
      ids: z.array(z.int().positive()).min(1).max(BULK_MAX),
      action: z.enum(PRODUCT_BULK_ACTIONS),
      category: z.string().trim().min(1).max(64).optional(),
      key: idempotencyKeySchemas[locale],
    })
    .refine((value) => value.action !== "set_category" || value.category !== undefined, {
      error: m.categoryUnknown,
      path: ["category"],
    })
    .safeParse({ ids, action: input.action, category: input.category, key });
  if (!parsed.success) return fieldErrorsFrom(parsed.error, m.checkFields);
  const body = parsed.data;
  const unique = [...new Set(body.ids)];
  if ((await dataSource()) === "api") {
    return apiMutation("bulkProducts", async () => {
      try {
        const { data } = await apiBulkProducts(
          sessionToken(guard.session),
          {
            ids: unique,
            action: body.action,
            ...(body.action === "set_category" ? { category: body.category } : {}),
          },
          body.key,
        );
        return { ok: true, data: mapBulkResult(data) };
      } catch (error) {
        return toActionResult(error);
      }
    });
  }
  return mock.bulkProducts(unique, { action: body.action, category: body.category }, locale);
}
