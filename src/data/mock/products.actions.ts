import type { BulkItemResult, BulkResult, ProductBulkInput } from "@/domain/bulk";
import { catalogDataCopy } from "@/domain/copy/catalog";
import {
  autoCrop,
  clampCrop,
  cropProblem,
  RENDITION_SHAPES,
  SHAPE_RATIO,
  type ImageSize,
} from "@/domain/crop";
import type { Job } from "@/domain/job";
import {
  emptyAlt,
  lastChangeText,
  type ImageAlt,
  type ImageRendition,
  type Product,
  type ProductImage,
  type ProductImageMedia,
  type ProductLastChange,
  type RenditionChanges,
} from "@/domain/product";
import { slugifyName } from "@/domain/seo";
import type { Locale } from "@/lib/i18n/locales";
import { copyFor, getAdminLocale } from "@/lib/i18n/admin-locale";

import { referenceNow } from "../config";
import { imageFileProblem, MAX_IMAGES, type ProductFormValues } from "../products.schema";
import type { ActionResult } from "../types";
import { delay } from "./delay";
import { PRODUCTS, withSeoStatus } from "./catalog";
import { MOCK_FAILED_IMPORT_JOB_ID, MOCK_IMPORT_JOB_ID, runningImportJob } from "./jobs.queries";
import { getCategories as getMockCategories } from "./categories.queries";
import { getProduct } from "./products.queries";

/**
 * Mock implementation of `src/data/products.actions.ts`. `saveProduct` looks
 * the product up by id (or creates a draft) and computes the saved record the
 * way the demo always did; the image actions validate their input and return
 * the shapes the editor's orchestration expects. Nothing is persisted.
 */

/** The `last_change` the server would record for this save (contract §5.2). */
export function changeOf(
  before: Product | null,
  values: ProductFormValues,
): Pick<ProductLastChange, "kind" | "oldPrice" | "newPrice"> {
  if (!before) return { kind: "created" };
  if (before.price !== values.price) {
    return { kind: "price_changed", oldPrice: before.price, newPrice: values.price };
  }
  if (before.status !== values.status) {
    return { kind: values.status === "active" ? "activated" : "hidden" };
  }
  if (before.promo !== values.promo)
    return { kind: values.promo ? "promo_added" : "promo_removed" };
  return { kind: "updated" };
}

/**
 * The demo's Billz is unreachable for a Billz ID ending in `9999` (like the
 * backend fakes' "transport down" numbers): a create or a Billz ID change to
 * such an id answers the API's 503 `provider_unavailable`, so the editor's
 * message can be seen without a backend.
 */
export const MOCK_BILLZ_DOWN_SUFFIX = "9999";

/** The API's `unique` message for a product slug (contract §2.3), in Uzbek. */
export const PRODUCT_SLUG_TAKEN_MESSAGE = catalogDataCopy.uz.productSlugTaken;

/** The slug the save keeps: the typed one, else the stored one, else one derived like the server's. */
function savedSlug(before: Product | null, data: ProductFormValues): string {
  if (data.slug) return data.slug;
  if (before?.slug) return before.slug;
  return slugifyName(data.texts.uz.name) || `mahsulot-${data.billzId}`;
}

export async function saveProduct(
  id: string | null,
  data: ProductFormValues,
): Promise<ActionResult<Product>> {
  await delay(600);
  const m = await copyFor(catalogDataCopy);
  const before = id === null ? null : await getProduct(id);
  if (id !== null && !before && !id.startsWith("draft-")) {
    return { ok: false, error: m.productNotFound, code: "not_found" };
  }
  const billzChanged = !before || before.billzId !== data.billzId;
  if (billzChanged && data.billzId.endsWith(MOCK_BILLZ_DOWN_SUFFIX)) {
    return { ok: false, error: m.billzUnavailable, code: "provider_unavailable" };
  }
  const slug = savedSlug(before, data);
  if (data.slug && PRODUCTS.some((p) => p.slug === slug && p.id !== before?.id)) {
    return { ok: false, error: m.checkFields, fieldErrors: { slug: m.productSlugTaken } };
  }
  return {
    ok: true,
    data: withSeoStatus({
      id: before?.id ?? id ?? `draft-${data.billzId}`,
      billzId: data.billzId,
      billzName: before && !billzChanged ? before.billzName : "",
      volume: before?.volume ?? "",
      category: data.category || null,
      brandId: data.brandId,
      skinTypeIds: [...data.skinTypeIds],
      concernIds: [...data.concernIds],
      price: data.price,
      // Stock is read from Billz after the link is verified; unknown until then.
      stock: before && !billzChanged ? before.stock : 0,
      promo: data.promo,
      status: data.status,
      isNewFromBillz: false,
      texts: data.texts,
      art: before?.art ?? null,
      images: data.images,
      lastChange: {
        by: "Administrator",
        at: referenceNow().toISOString(),
        ...changeOf(before, data),
        note: lastChangeText(changeOf(before, data), "uz"),
      },
      slug,
      seo: data.seo,
    }),
  };
}

/**
 * The upload keeps no bytes: the client keeps its local preview (object URL)
 * and replaces the temporary `upload-…` id with the one returned here.
 */
export async function uploadProductImage(
  productId: string,
  file: File,
): Promise<ActionResult<ProductImage>> {
  await delay(300);
  void productId;
  const problem = imageFileProblem(file, await getAdminLocale());
  if (problem) return { ok: false, error: problem, fieldErrors: { file: problem } };
  const image: ProductImage = { id: `img-${crypto.randomUUID()}`, label: file.name };
  // Like the API's answer, the upload carries the server-owned facts: the photo counts as saved.
  return { ok: true, data: { ...image, media: mockMedia(image) } };
}

export async function deleteProductImage(
  productId: string,
  imageId: string,
): Promise<ActionResult<{ id: string }>> {
  await delay(150);
  void productId;
  return { ok: true, data: { id: imageId } };
}

/** The demo keeps nothing: the photo comes back with the merged alt texts. */
export async function updateProductImageAlt(
  imageId: string,
  alt: Partial<ImageAlt>,
): Promise<ActionResult<ProductImage>> {
  await delay(150);
  return { ok: true, data: { id: imageId, label: "", alt: { ...emptyAlt(), ...alt } } };
}

/** The demo's photos are illustrations: a 4:5 photo of this size when a fixture gives none. */
export const MOCK_IMAGE_SIZE: ImageSize = { width: 1200, height: 1500 };

function mockMedia(image: ProductImage): ProductImageMedia {
  return (
    image.media ?? {
      ...MOCK_IMAGE_SIZE,
      url: image.src ?? null,
      mediumUrl: image.src ?? null,
      source: "upload",
      derivedFromId: null,
      productBox: null,
      renditions: { portrait: null, square: null },
    }
  );
}

/** The 4:5 picture the demo's scenes «generate» (`public/mock`), and its pink-marked twin. */
export const MOCK_SCENE_URL = "/mock/scene-candidate.webp";
export const MOCK_SCENE_OVERLAY_URL = "/mock/scene-overlay.webp";
/** Where the flacon stands in that picture. */
export const MOCK_SCENE_BOX = [0.375, 0.2, 0.625, 0.85] as const;
/** Ids the demo gives an accepted scene (never in the fixtures). */
export const MOCK_SCENE_IMAGE_PREFIX = "scene-";

/**
 * A demo photo by id: from the fixtures, or an accepted scene of this visit (its id says so; the
 * demo keeps nothing, so it is rebuilt from the scene picture).
 */
export async function mockImageOf(
  productId: string,
  imageId: string,
): Promise<ProductImage | null> {
  const product = await getProduct(productId);
  if (!product) return null;
  const image = product.images.find((candidate) => candidate.id === imageId);
  if (image) return image;
  if (!imageId.startsWith(MOCK_SCENE_IMAGE_PREFIX)) return null;
  return {
    id: imageId,
    label: "",
    src: MOCK_SCENE_URL,
    alt: emptyAlt(),
    media: {
      width: 1600,
      height: 2000,
      url: MOCK_SCENE_URL,
      mediumUrl: MOCK_SCENE_URL,
      source: "studio",
      derivedFromId: null,
      productBox: [...MOCK_SCENE_BOX],
      renditions: { portrait: null, square: null },
    },
  };
}

/**
 * The demo's `PUT …/renditions/`: the backend's rules (`auto` framing, `invalid_crop` /
 * `crop_too_small` per shape, a shape left out kept), with the photo's own URL standing in for
 * the WebP copies. Nothing is persisted: the editor keeps the answer until the page reloads, and
 * each call answers against the fixtures (a shape saved earlier in the visit is not remembered).
 */
export async function updateProductImageRenditions(
  productId: string,
  imageId: string,
  changes: RenditionChanges,
): Promise<ActionResult<ProductImage>> {
  await delay(300);
  const m = await copyFor(catalogDataCopy);
  const image = await mockImageOf(productId, imageId);
  if (!image) return { ok: false, error: m.notFoundShort, code: "not_found" };
  const media = mockMedia(image);
  const size = media.width > 0 && media.height > 0 ? media : MOCK_IMAGE_SIZE;
  const renditions = { ...media.renditions };
  const fieldErrors: Record<string, string> = {};
  for (const shape of RENDITION_SHAPES) {
    if (!(shape in changes)) continue;
    const change = changes[shape];
    if (change === null || change === undefined) {
      renditions[shape] = null;
      continue;
    }
    const ratio = SHAPE_RATIO[shape];
    const problem = change === "auto" ? null : cropProblem(ratio, change, size);
    if (problem) {
      fieldErrors[shape] = problem === "crop_too_small" ? m.cropTooSmall : m.cropInvalid;
      continue;
    }
    const entry: ImageRendition = {
      crop:
        change === "auto"
          ? autoCrop(ratio, size, media.productBox)
          : clampCrop(ratio, change, size),
      mode: change === "auto" ? "auto" : "manual",
      url: media.url,
      mediumUrl: media.mediumUrl,
      thumbnailUrl: image.src ?? null,
    };
    renditions[shape] = entry;
  }
  if (Object.keys(fieldErrors).length > 0) {
    return { ok: false, error: m.checkImage, code: "validation_error", fieldErrors };
  }
  return { ok: true, data: { ...image, media: { ...media, renditions } } };
}

export async function reorderProductImages(
  productId: string,
  imageIds: string[],
): Promise<ActionResult<{ imageIds: string[] }>> {
  await delay(150);
  void productId;
  if (imageIds.length > MAX_IMAGES) {
    return { ok: false, error: (await copyFor(catalogDataCopy)).tooManyImages(MAX_IMAGES) };
  }
  return { ok: true, data: { imageIds } };
}

/**
 * The demo import: a job that is `running` now and finished on the first
 * poll. It succeeds (job 1, with the full run's `hidden`) unless the list is
 * searched for a term ending in `9999` (`MOCK_BILLZ_DOWN_SUFFIX`, like the
 * product save's rule): then the demo's Billz listing arrives incomplete
 * (job 2). The outcome follows what the visitor sees, never a shared
 * counter; the fixtures never change.
 */
export async function importFromBillz(search?: string): Promise<ActionResult<Job>> {
  await delay(400);
  const incomplete = search?.trim().endsWith(MOCK_BILLZ_DOWN_SUFFIX) ?? false;
  return {
    ok: true,
    data: runningImportJob(incomplete ? MOCK_FAILED_IMPORT_JOB_ID : MOCK_IMPORT_JOB_ID),
  };
}

/**
 * `POST products/bulk/` over the fixtures, with the single update's rules: publishing needs a
 * category and a photo (`activeNeedsCategory` / `activeNeedsImage`), `set_category` needs a known
 * category, a refusal fails that product only. Nothing is persisted (like every mock mutation).
 */
export async function bulkProducts(
  ids: ReadonlyArray<number>,
  input: ProductBulkInput,
  locale: Locale = "uz",
): Promise<ActionResult<BulkResult>> {
  await delay(600);
  const m = catalogDataCopy[locale];
  if (input.action === "set_category") {
    const categories = await getMockCategories();
    if (!input.category || !categories.some((category) => category.slug === input.category)) {
      return {
        ok: false,
        error: m.categoryUnknown,
        code: "validation_error",
        fieldErrors: { category: m.categoryUnknown },
      };
    }
  }
  const results: BulkItemResult[] = [];
  for (const id of ids) {
    const product = await getProduct(String(id));
    if (!product) {
      results.push({ id, ok: false, code: "not_found", message: m.productNotFound });
    } else if (input.action === "publish" && product.category === null) {
      results.push({ id, ok: false, code: "validation_error", message: m.activeNeedsCategory });
    } else if (
      input.action === "publish" &&
      product.images.length === 0 &&
      !product.mainImageUrl &&
      !product.art
    ) {
      results.push({ id, ok: false, code: "validation_error", message: m.activeNeedsImage });
    } else results.push({ id, ok: true });
  }
  const succeeded = results.filter((row) => row.ok).length;
  return { ok: true, data: { results, succeeded, failed: results.length - succeeded } };
}
