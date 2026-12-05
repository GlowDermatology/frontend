import type { ProductBaseline, ProductFormValues } from "@/data/products.schema";
import type { ActionResult } from "@/data/types";
import {
  CONTENT_LANGUAGES,
  emptyAlt,
  type ContentLanguage,
  type ImageAlt,
  type Product,
  type ProductImage,
  type ProductImageMedia,
  type RenditionChanges,
} from "@/domain/product";

import { mediaById, withMedia } from "./adopt-image";

/**
 * Product save orchestration (spec "Frontend wiring › Product save
 * orchestration", contract §2.3 and §7.7), framework-free so it can be unit
 * tested with stubbed actions:
 *
 * 1. create the product (always hidden, idempotency-keyed) or PATCH what
 *    differs from the editor's baseline;
 * 2. delete the removed images — except the source photo of a pending scene
 *    that is still in the form: the server refuses to accept a scene whose
 *    source photo no longer exists, so that photo waits for step 4;
 * 3. accept the pending AI scenes (`acceptScene`, in form order; the server
 *    appends each accepted image last, like an upload);
 * 4. upload the new files (appended last by the server), then delete the
 *    held-back source photos;
 * 5. save the image order — only when it differs from the order the server
 *    now holds;
 * 6. PATCH each photo's changed alt texts (`PATCH products/{id}/images/{image_id}/`);
 * 7. write each photo's pending screen shapes (`PUT …/renditions/` for hand-made crops, the
 *    scene job's accept for an AI fit) — only for photos still in the gallery;
 * 8. PATCH `status: "active"` when activation was requested and the product
 *    was not already active.
 *
 * The returned images carry each photo's server-owned `media` again (the PATCH answer, the upload
 * answers or the baseline, by id; see `adopt-image.ts`): the form's values never hold it.
 *
 * Deletes run before accepts and uploads so swapping a photo of a product
 * that already has 8 never makes the server see 9 (`images` `max_items`). An
 * active product that keeps active keeps one removed image as an anchor until
 * the first upload or accepted scene has landed, so the "last image of an
 * active product" 409 cannot happen. Progress survives a failed step in
 * `PendingImages` (uploaded files, accepted scenes, the server's image ids,
 * the scalar values the server now holds, the photos whose shapes are written), so a retry neither
 * re-uploads, re-accepts, re-deletes, nor re-sends a patch.
 */

export interface PersistActions {
  save: (
    id: string | null,
    values: ProductFormValues,
    baseline: ProductBaseline | null,
  ) => Promise<ActionResult<Product>>;
  upload: (productId: string, file: File) => Promise<ActionResult<ProductImage>>;
  remove: (productId: string, imageId: string) => Promise<ActionResult<{ id: string }>>;
  /**
   * Accepts a reviewed AI scene as a new photo of the product. Always sent with `make_main: false`:
   * the reorder step puts the photo where the admin placed it. `key` is the scene's idempotency
   * key, created once when the scene joined the gallery and reused on every retry.
   */
  acceptScene: (
    jobId: string,
    acknowledgeGenerated: boolean,
    key: string,
  ) => Promise<ActionResult<ProductImage>>;
  /** Writes the changed screen shapes of one photo; the answer carries its new `media`. */
  updateRenditions: (
    productId: string,
    imageId: string,
    changes: RenditionChanges,
    key: string,
  ) => Promise<ActionResult<ProductImage>>;
  /**
   * Accepts the AI fit proposed for a photo as it is (`make_main: false`,
   * `acknowledge_generated: false`, like the dialog's "accept as is"); the answer carries `media`.
   */
  acceptFit: (jobId: string, key: string) => Promise<ActionResult<ProductImage>>;
  reorder: (productId: string, imageIds: string[]) => Promise<ActionResult<{ imageIds: string[] }>>;
  /** The changed alt leaves of one photo. */
  updateAlt: (
    productId: string,
    imageId: string,
    alt: Partial<ImageAlt>,
  ) => Promise<ActionResult<ProductImage>>;
}

/** An AI scene the admin added to the gallery; it becomes a real photo when the product is saved. */
export interface PendingScene {
  jobId: string;
  /** The product photo the scene was made from (it must still exist when the scene is accepted). */
  sourceImageId: string;
  acknowledgeGenerated: boolean;
  /** Idempotency key, created once when the scene was added and reused on every retry. */
  key: string;
}

/**
 * The screen shapes the admin set for one photo, written when the product is saved: hand-made
 * crops, or the AI fit proposal accepted as it is. `key` is the idempotency key, created once when
 * the shapes were set and reused on every retry.
 */
export type PendingRendition =
  | { kind: "manual"; changes: RenditionChanges; key: string }
  | { kind: "fit"; jobId: string; key: string };

/** Save progress kept outside React state (nothing renders from it). */
export interface PendingImages {
  /** Temporary `upload-…` id → the picked file, until it is uploaded. */
  files: Map<string, File>;
  /** Temporary id → the server's image, once uploaded (insertion order = upload order). */
  uploaded: Map<string, ProductImage>;
  /** Tile id `scene-<jobId>` → the scene to accept, until it is accepted (the form keeps the order). */
  scenes: Map<string, PendingScene>;
  /** The image ids the server holds, in its order, as far as this editor knows; `null` before a save. */
  server: string[] | null;
  /** The scalar values the server holds after a partially failed save (the next diff's baseline). */
  committed: ProductBaseline | null;
  /** Server image id → the alt texts the server holds, once a save wrote them. */
  alt: Map<string, ImageAlt>;
  /**
   * Server image id → the `media` the write's answer carried (`null` when it carried none), for the
   * photos whose pending screen shapes a previous attempt already wrote.
   */
  renditionsDone: Map<string, ProductImageMedia | null>;
}

export function createPendingImages(): PendingImages {
  return {
    files: new Map(),
    uploaded: new Map(),
    scenes: new Map(),
    server: null,
    committed: null,
    alt: new Map(),
    renditionsDone: new Map(),
  };
}

/** The alt leaves of `next` that differ from `before`; `null` when none do. */
export function altPatch(
  before: ImageAlt | undefined,
  next: Partial<ImageAlt> | undefined,
): Partial<ImageAlt> | null {
  const out: Partial<Record<ContentLanguage, string>> = {};
  for (const language of CONTENT_LANGUAGES) {
    const value = (next?.[language] ?? "").trim();
    if (value !== (before?.[language] ?? "")) out[language] = value;
  }
  return Object.keys(out).length > 0 ? out : null;
}

/** After a complete save: the saved product becomes the editor's new baseline. */
export function clearPendingImages(pending: PendingImages): void {
  pending.files.clear();
  pending.uploaded.clear();
  pending.scenes.clear();
  pending.server = null;
  pending.committed = null;
  pending.alt.clear();
  pending.renditionsDone.clear();
}

/** The editable scalar fields of a product or of the form (the PATCH baseline). */
export function productBaseline(source: Product | ProductFormValues): ProductBaseline {
  return {
    texts: structuredClone(source.texts),
    price: source.price,
    category: source.category ?? "",
    brandId: source.brandId,
    skinTypeIds: [...source.skinTypeIds],
    concernIds: [...source.concernIds],
    billzId: source.billzId,
    promo: source.promo,
    status: source.status,
    slug: source.slug,
    seo: structuredClone(source.seo),
  };
}

/** Whether the server's image order (after deletes and uploads) differs from the wanted one. */
export function needsReorder(serverIds: ReadonlyArray<string>, finalIds: ReadonlyArray<string>) {
  return (
    serverIds.length !== finalIds.length || serverIds.some((id, index) => id !== finalIds[index])
  );
}

type Failure = Extract<ActionResult<never>, { ok: false }>;

export interface PersistResult {
  result: ActionResult<Product>;
  /** The id of a product created by this call (kept even when a later step failed). */
  createdId: string | null;
  /** The scenes this call accepted, even when a later step failed (the editor forgets their jobs). */
  acceptedScenes: PendingScene[];
}

export async function persistProduct(input: {
  /** The product as the editor loaded it (`null` for a new one). */
  saved: Product | null;
  /** The id to patch; `null` creates. */
  targetId: string | null;
  values: ProductFormValues;
  pending: PendingImages;
  /** Pending screen shapes by server image id (none by default). */
  renditions?: ReadonlyMap<string, PendingRendition>;
  /** The photo's name in a message (the editor's «Rasm N»); `index` is its place in the form. */
  imageLabel?: (image: ProductImage, index: number) => string;
  actions: PersistActions;
}): Promise<PersistResult> {
  const { saved, targetId, values, pending, actions } = input;
  const imageLabel = input.imageLabel ?? ((image, index) => image.label || `Rasm ${index + 1}`);
  const renditions = input.renditions ?? new Map<string, PendingRendition>();
  const baseline = pending.committed ?? (saved ? productBaseline(saved) : null);
  pending.server ??= saved?.images.map((image) => image.id) ?? [];

  const serverIdOf = (image: ProductImage): string | null =>
    pending.uploaded.get(image.id)?.id ??
    (pending.files.has(image.id) || pending.scenes.has(image.id) ? null : image.id);
  const keptIds = new Set(
    values.images
      .map(serverIdOf)
      .filter((id): id is string => id !== null && pending.server!.includes(id)),
  );
  const toDelete = pending.server.filter((id) => !keptIds.has(id));
  const toUpload = values.images.filter((image) => pending.files.has(image.id));
  const toAccept = values.images.filter((image) => pending.scenes.has(image.id));
  // A scene's source photo is deleted only after the scene is accepted.
  const heldBack = new Set(toAccept.map((image) => pending.scenes.get(image.id)!.sourceImageId));
  const deleteNow = toDelete.filter((imageId) => !heldBack.has(imageId));
  const deleteLater = toDelete.filter((imageId) => heldBack.has(imageId));
  const acceptedScenes: PendingScene[] = [];

  const wantActive = values.status === "active";
  // An active product stays active through the image steps (the anchor rule
  // keeps one image on it); anything else is hidden first and activated last.
  const firstStatus = wantActive && baseline?.status === "active" ? "active" : "hidden";

  const first = await actions.save(targetId, { ...values, status: firstStatus }, baseline);
  if (!first.ok) return { result: first, createdId: null, acceptedScenes };
  const id = first.data.id;
  const createdId = targetId === null ? id : null;
  pending.committed = { ...productBaseline(values), status: firstStatus };

  const fail = (failure: Failure, message?: string): PersistResult => ({
    result: { ...failure, error: message ?? failure.error, fieldErrors: undefined },
    createdId,
    acceptedScenes,
  });

  const removeImage = async (imageId: string): Promise<Failure | null> => {
    const deleted = await actions.remove(id, imageId);
    // 404: already gone (an earlier attempt, or another admin) — the goal holds.
    if (!deleted.ok && deleted.code !== "not_found") return deleted;
    pending.server = pending.server!.filter((serverId) => serverId !== imageId);
    return null;
  };

  // Held-back sources keep the product from ever being imageless while the first photo lands.
  let anchor =
    firstStatus === "active" &&
    keptIds.size === 0 &&
    deleteLater.length === 0 &&
    deleteNow.length > 0
      ? deleteNow[deleteNow.length - 1]!
      : null;
  for (const imageId of deleteNow) {
    if (imageId === anchor) continue;
    const failure = await removeImage(imageId);
    if (failure) return fail(failure);
  }

  // An accepted scene is a landed image, exactly like an upload.
  const landed = async (): Promise<Failure | null> => {
    if (!anchor) return null;
    const failure = await removeImage(anchor);
    if (!failure) anchor = null;
    return failure;
  };

  for (const image of toAccept) {
    const scene = pending.scenes.get(image.id)!;
    const accepted = await actions.acceptScene(scene.jobId, scene.acknowledgeGenerated, scene.key);
    if (!accepted.ok) return fail(accepted);
    const landedImage = { ...accepted.data, src: accepted.data.src ?? image.src };
    pending.uploaded.set(image.id, landedImage);
    pending.scenes.delete(image.id);
    pending.server.push(landedImage.id);
    acceptedScenes.push(scene);
    const failure = await landed();
    if (failure) return fail(failure);
  }

  for (const image of toUpload) {
    const file = pending.files.get(image.id)!;
    const upload = await actions.upload(id, file);
    if (!upload.ok) {
      return fail(upload, upload.fieldErrors?.file ?? upload.fieldErrors?.images);
    }
    // Keep the local preview when the server sent no URL (demo mode).
    const uploaded = { ...upload.data, src: upload.data.src ?? image.src };
    pending.uploaded.set(image.id, uploaded);
    pending.files.delete(image.id);
    pending.server.push(uploaded.id);
    const failure = await landed();
    if (failure) return fail(failure);
  }
  if (anchor) {
    const failure = await removeImage(anchor);
    if (failure) return fail(failure);
  }
  for (const imageId of deleteLater) {
    const failure = await removeImage(imageId);
    if (failure) return fail(failure);
  }

  // The server-owned facts of each photo (size, renditions) never travel in the form's values:
  // the PATCH answer, the upload answers and the baseline (`withMedia`) hold them, by id.
  const media = mediaById(first.data.images, [...pending.uploaded.values()], saved?.images);
  const finalImages = values.images.map((image) =>
    withMedia(pending.uploaded.get(image.id) ?? image, media),
  );
  const finalIds = finalImages.map((image) => image.id);
  if (needsReorder(pending.server, finalIds)) {
    const ordered = await actions.reorder(id, finalIds);
    if (!ordered.ok) return fail(ordered);
    pending.server = [...finalIds];
  }

  // Alt texts: against what the server holds (the loaded photo, or what an earlier attempt wrote).
  const savedAlt = new Map(saved?.images.map((image) => [image.id, image.alt]) ?? []);
  for (const [index, image] of finalImages.entries()) {
    const wanted = values.images[index]?.alt;
    const held = pending.alt.get(image.id) ?? savedAlt.get(image.id) ?? emptyAlt();
    const patch = altPatch(held, wanted);
    if (patch) {
      const updated = await actions.updateAlt(id, image.id, patch);
      if (!updated.ok) return fail(updated);
      pending.alt.set(image.id, { ...held, ...patch });
    }
    finalImages[index] = { ...image, alt: pending.alt.get(image.id) ?? held };
  }

  // Screen shapes: only photos still in the gallery, and not yet written by an earlier attempt.
  // The answer's `media` is the newest word on the photo.
  for (const [index, image] of finalImages.entries()) {
    const wanted = renditions.get(image.id);
    if (!wanted) continue;
    if (!pending.renditionsDone.has(image.id)) {
      const written =
        wanted.kind === "manual"
          ? await actions.updateRenditions(id, image.id, wanted.changes, wanted.key)
          : await actions.acceptFit(wanted.jobId, wanted.key);
      if (!written.ok) {
        // `fail` drops `fieldErrors`: the shape's own message is named after its photo.
        const reason =
          written.fieldErrors?.portrait ?? written.fieldErrors?.square ?? written.error;
        return fail(written, `${imageLabel(image, index)}: ${reason}`);
      }
      pending.renditionsDone.set(image.id, written.data.media ?? null);
    }
    const answered = pending.renditionsDone.get(image.id);
    if (answered) finalImages[index] = { ...finalImages[index]!, media: answered };
  }

  let product: Product = { ...first.data, images: finalImages };
  if (wantActive && firstStatus !== "active") {
    const activated = await actions.save(
      id,
      { ...values, status: "active", images: finalImages },
      pending.committed,
    );
    if (!activated.ok) return { result: activated, createdId, acceptedScenes };
    pending.committed = { ...pending.committed, status: "active" };
    product = { ...activated.data, images: finalImages };
  }
  return { result: { ok: true, data: product }, createdId, acceptedScenes };
}
