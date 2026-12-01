import { sameIds } from "@/domain/attribute";
import { catalogDataCopy } from "@/domain/copy/catalog";
import { isCropTuple, isProductBox, RENDITION_SHAPES } from "@/domain/crop";
import {
  CONTENT_LANGUAGES,
  defaultImageLabel,
  emptyTexts,
  type ImageAlt,
  type ImageRendition,
  type ImageRenditions,
  type ImageSource,
  lastChangeText,
  PRODUCT_TEXT_FIELDS,
  type ContentLanguage,
  type Product,
  type ProductImage,
  type ProductImageMedia,
  type ProductLastChange,
  type ProductTexts,
} from "@/domain/product";
import { seoPatch } from "@/domain/seo";
import { createFormatter } from "@/lib/format";
import type { Locale } from "@/lib/i18n/locales";

import type { CatalogStats, ProductListQuery } from "../../products";
import type { ProductBaseline, ProductFormValues } from "../../products.schema";
import type { QueryValue } from "../client";
import type {
  ApiLastChange,
  ApiProduct,
  ApiProductImage,
  ApiProductPatch,
  ApiProductStats,
  ApiProductWrite,
} from "../types";
import { idString } from "./common";
import { mapSeo, mapSeoStatus } from "./seo";

/**
 * `Product` and `products/stats/` → the FE domain types (contract §5.2).
 */

/** The API's name of a text field (`shortDescription` → `short_description`). */
export const API_TEXT_FIELD = {
  name: "name",
  shortDescription: "short_description",
  description: "description",
  ingredients: "ingredients",
  usage: "usage",
} as const satisfies Record<keyof ProductTexts, string>;

/** `"" means not filled, never null"`; languages or fields the API omits become `""`. */
export function mapProductTexts(texts: ApiProduct["texts"]): Record<ContentLanguage, ProductTexts> {
  const out = {} as Record<ContentLanguage, ProductTexts>;
  for (const language of CONTENT_LANGUAGES) {
    const source = (texts[language] ?? {}) as Partial<Record<string, string>>;
    const filled = emptyTexts();
    for (const field of PRODUCT_TEXT_FIELDS) filled[field] = source[API_TEXT_FIELD[field]] ?? "";
    out[language] = filled;
  }
  return out;
}

/** `ProductImage.alt` → every language present (`""` when the API omits one). */
export function mapImageAlt(alt: Partial<Record<ContentLanguage, string>> | undefined): ImageAlt {
  return { uz: alt?.uz ?? "", ru: alt?.ru ?? "", en: alt?.en ?? "" };
}

/** Texts in the API's shape (`short_description`), for create bodies. */
export function apiTexts(
  texts: Record<ContentLanguage, ProductTexts>,
): NonNullable<ApiProductPatch["texts"]> {
  const out: NonNullable<ApiProductPatch["texts"]> = {};
  for (const language of CONTENT_LANGUAGES) {
    const leaves: Record<string, string> = {};
    for (const field of PRODUCT_TEXT_FIELDS) leaves[API_TEXT_FIELD[field]] = texts[language][field];
    out[language] = leaves;
  }
  return out;
}

/**
 * `{id, url, thumbnail_url, position}` → `{id, src, label: "Rasm N"}`; `src` is the 400 px variant
 * (the image manager shows 160 px tiles; spec 2026-11-13-image-variants), the original from an
 * older API. The label is a data token (`defaultImageLabel`): the editor shows the photo by its
 * place in the admin language.
 */
export function mapProductImage(image: ApiProductImage): ProductImage {
  return {
    id: idString(image.id),
    src: image.thumbnail_url ?? image.url,
    label: defaultImageLabel(image.position + 1),
    alt: mapImageAlt(image.alt),
    media: mapImageMedia(image),
  };
}

const SOURCES: ReadonlyArray<ImageSource> = ["upload", "studio", "ai_scene"];

function urlOrNull(value: unknown): string | null {
  return typeof value === "string" && value.length > 0 ? value : null;
}

/** One `renditions.<shape>` (backend 0bcf0a5); anything that is not one is `null` (no shape). */
export function mapImageRendition(value: unknown): ImageRendition | null {
  if (typeof value !== "object" || value === null) return null;
  const entry = value as Record<string, unknown>;
  return {
    crop: isCropTuple(entry.crop) ? entry.crop : null,
    mode: entry.mode === "auto" ? "auto" : "manual",
    url: urlOrNull(entry.url),
    mediumUrl: urlOrNull(entry.medium_url),
    thumbnailUrl: urlOrNull(entry.thumbnail_url),
  };
}

/**
 * The server-owned facts of a photo (size, origin, product box, screen shapes). Defensive about an
 * API from before the renditions: a missing size is 0 (the cropper then reads the loaded photo),
 * a missing source is an upload, missing shapes are `null`.
 */
export function mapImageMedia(image: ApiProductImage): ProductImageMedia {
  const api = image as Partial<ApiProductImage>;
  const size = (value: unknown) =>
    typeof value === "number" && Number.isFinite(value) && value > 0 ? Math.trunc(value) : 0;
  const shapes = (api.renditions ?? {}) as Partial<Record<string, unknown>>;
  const renditions = Object.fromEntries(
    RENDITION_SHAPES.map((shape) => [shape, mapImageRendition(shapes[shape])]),
  ) as ImageRenditions;
  return {
    width: size(api.width),
    height: size(api.height),
    url: urlOrNull(api.url),
    mediumUrl: urlOrNull(api.medium_url) ?? urlOrNull(api.url),
    source: SOURCES.includes(api.source as ImageSource) ? (api.source as ImageSource) : "upload",
    derivedFromId: typeof api.derived_from_id === "number" ? idString(api.derived_from_id) : null,
    productBox: isProductBox(api.product_box) ? api.product_box : null,
    renditions,
  };
}

/** `last_change` (§5.2) → the domain's change; no actor = the system (`by: null`). */
export function mapLastChange(change: ApiLastChange): ProductLastChange {
  const out: ProductLastChange = {
    // Since M3 the Billz full sync hides products without an actor (§2.3).
    by: change.actor?.display_name ?? null,
    at: change.at,
    kind: change.kind,
  };
  if (change.kind === "price_changed") {
    out.oldPrice = change.old_price ?? 0;
    out.newPrice = change.new_price ?? 0;
  }
  out.note = lastChangeText(out, "uz");
  return out;
}

/** The last-change note per §5.2 (`price_changed` → "narx 175 000 → 185 000") in `locale`. */
export function lastChangeNote(change: ApiLastChange, locale: Locale = "uz"): string {
  return lastChangeText(mapLastChange(change), locale);
}

/** Who a `last_change` without an actor is shown as (Uzbek; the UI uses `lastChangeActor`). */
export const SYSTEM_ACTOR = catalogDataCopy.uz.systemActor;

export function mapProduct(api: ApiProduct): Product {
  const product: Product = {
    id: idString(api.id),
    billzId: api.billz_id,
    billzName: api.billz_name,
    volume: api.volume,
    category: api.category,
    brandId: api.brand_id ?? null,
    skinTypeIds: [...(api.skin_type_ids ?? [])],
    concernIds: [...(api.concern_ids ?? [])],
    price: api.price,
    stock: api.stock,
    promo: api.promo,
    status: api.status,
    isNewFromBillz: api.is_new_from_billz,
    texts: mapProductTexts(api.texts),
    art: null,
    images: [...api.images]
      .sort((a, b) => a.position - b.position)
      .map((image) => mapProductImage(image)),
    slug: api.slug ?? "",
    seo: mapSeo(api.seo),
    seoStatus: mapSeoStatus(api.seo_status),
  };
  // tables and pickers (≤44 px): the 400 px variant when the API sends one
  const mainImageUrl = api.main_image_thumbnail_url ?? api.main_image_url;
  if (mainImageUrl) product.mainImageUrl = mainImageUrl;
  if (api.last_change) product.lastChange = mapLastChange(api.last_change);
  return product;
}

/**
 * "Sinxronlangan: …" label from `billz.last_sync_at` and the server's `now`
 * (§5.2) in `locale`: never → "hali sinxronlanmagan", <60 s → "hozirgina",
 * <60 min → "N daqiqa oldin", <24 h → "N soat oldin", else the short
 * date-time (`fmt.ago`).
 */
export function lastSyncLabel(lastSyncAt: string | null, now: Date, locale: Locale = "uz"): string {
  if (!lastSyncAt) return catalogDataCopy[locale].neverSynced;
  return createFormatter(locale).ago(lastSyncAt, now);
}

export function mapCatalogStats(api: ApiProductStats, now: Date): CatalogStats {
  return {
    total: api.total,
    active: api.active,
    hidden: api.hidden,
    newFromBillz: api.new_from_billz,
    outOfStock: api.out_of_stock,
    lowStock: api.low_stock,
    lowStockThreshold: api.low_stock_threshold,
    billzConnected: api.billz.connected,
    lastSyncAt: api.billz.last_sync_at,
    lastSyncLabel: lastSyncLabel(api.billz.last_sync_at, now),
  };
}

const ORDERING = { default: "default", name_asc: "name", name_desc: "-name" } as const;

/** The list filters of the UI query as `GET products/` parameters (§2.3, §7.15). */
export function productFilterParams(
  query: Omit<ProductListQuery, "page" | "pageSize">,
): Record<string, QueryValue> {
  return {
    search: query.q?.trim() || undefined,
    category: query.category,
    brand: query.brand,
    status: query.status,
    promo: query.promo === "yes" ? true : query.promo === "no" ? false : undefined,
    stock: query.stock,
    is_new: query.onlyNew ? true : undefined,
    ordering: query.sort === "default" ? undefined : ORDERING[query.sort],
  };
}

/** The full UI query as `GET products/` parameters, page and size included. */
export function productListParams(query: ProductListQuery): Record<string, QueryValue> {
  return {
    ...productFilterParams(query),
    page: query.page > 1 ? query.page : undefined,
    page_size: query.pageSize,
  };
}

/** Per-action field remap of `saveProduct` (contract §7.1). */
export const PRODUCT_FIELD_REMAP = { billz_id: "billzId" } as const;

/** Body of `POST products/`: the FE always creates hidden (the active rule needs images first). */
export function productCreateBody(values: ProductFormValues): ApiProductWrite {
  const body: ApiProductWrite = {
    billz_id: values.billzId,
    texts: apiTexts(values.texts) as ApiProductWrite["texts"],
    price: values.price,
    category: values.category || null,
    brand_id: values.brandId,
    skin_type_ids: [...values.skinTypeIds],
    concern_ids: [...values.concernIds],
    promo: values.promo,
    status: "hidden",
    seo: values.seo,
  };
  // An empty slug lets the server derive it from the name (B-W1).
  if (values.slug) body.slug = values.slug;
  return body;
}

/** Body of `PATCH products/{id}/` (changed fields, `texts` as changed leaves). */
export type ProductPatchBody = ApiProductPatch;

/**
 * The scalar fields a PATCH is diffed against: what the editor loaded (or
 * what the server holds after a partially failed save), never a fresh read,
 * so another admin's concurrent change to a field this admin did not touch is
 * not written back.
 */
export type ProductPatchBaseline = ProductBaseline;

/** The changed text leaves only (`{ru: {name: "…"}}`); `undefined` when none changed. */
export function textsPatch(
  baseline: Record<ContentLanguage, ProductTexts>,
  values: Record<ContentLanguage, ProductTexts>,
): ProductPatchBody["texts"] {
  const out: NonNullable<ProductPatchBody["texts"]> = {};
  for (const language of CONTENT_LANGUAGES) {
    for (const field of PRODUCT_TEXT_FIELDS) {
      const value = values[language][field];
      if (value === baseline[language][field]) continue;
      (out[language] ??= {})[API_TEXT_FIELD[field]] = value;
    }
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

/**
 * Body of `PATCH products/{id}/`: only the fields that differ from the
 * editor's baseline, `texts` as changed leaves (the server merges them, §2.3).
 * An unchanged `billz_id` never triggers a Billz lookup, the server's
 * `last_change.kind` reflects the real edit, and a field another admin
 * changed meanwhile is left alone unless this admin edited it too.
 */
export function productPatchBody(
  baseline: ProductPatchBaseline,
  values: ProductFormValues,
): ProductPatchBody {
  const body: ProductPatchBody = {};
  if (values.billzId !== baseline.billzId) body.billz_id = values.billzId;
  const texts = textsPatch(baseline.texts, values.texts);
  if (texts) body.texts = texts;
  if (values.price !== baseline.price) body.price = values.price;
  if ((values.category || null) !== (baseline.category || null)) {
    body.category = values.category || null;
  }
  // The attribute sets replace the whole set on the server: sent only when they changed.
  if (values.brandId !== baseline.brandId) body.brand_id = values.brandId;
  if (!sameIds(values.skinTypeIds, baseline.skinTypeIds)) {
    body.skin_type_ids = [...values.skinTypeIds];
  }
  if (!sameIds(values.concernIds, baseline.concernIds)) body.concern_ids = [...values.concernIds];
  if (values.promo !== baseline.promo) body.promo = values.promo;
  if (values.status !== baseline.status) body.status = values.status;
  // `""` keeps the stored slug (the server refuses an empty one).
  if (values.slug && values.slug !== baseline.slug) body.slug = values.slug;
  const seo = seoPatch(baseline.seo, values.seo);
  if (seo) body.seo = seo;
  return body;
}

/** Every editable field, for a PATCH without a baseline. */
export function productFullPatchBody(values: ProductFormValues): ProductPatchBody {
  return { ...productCreateBody(values), status: values.status };
}
