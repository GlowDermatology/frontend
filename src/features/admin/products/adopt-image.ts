import type { ProductImage, ProductImageMedia } from "@/domain/product";

/**
 * Helpers for the server-owned `media` of a photo (size, source, product box, screen shapes).
 *
 * The editor holds two things (see `product-editor.tsx`):
 *
 * - `saved`, its baseline: the product as the server holds it. Every PATCH is diffed against it,
 *   `persistProduct` reads the server's image ids and alt texts from it, and a new `saved`
 *   identity resets the form (`reset(toFormValues(saved))`).
 * - the form's values: texts, order, alt texts, pending uploads. They never carry `media`
 *   (`formImage` leaves it out): the server owns it, nothing in the form edits it.
 *
 * A photo's `media` therefore lives on `saved.images` only, and the tiles look it up by id
 * (`mediaById`). Nothing changes it between saves: screen shapes applied in the renditions dialog
 * wait in the editor (`renditionEdits`) and are written by the product's save, whose answer
 * brings the new `media` (`withMedia` re-attaches it by id).
 */

/** The `media` of each photo id, from the first list that has it. */
export function mediaById(
  ...lists: ReadonlyArray<ReadonlyArray<ProductImage> | null | undefined>
): Map<string, ProductImageMedia> {
  const out = new Map<string, ProductImageMedia>();
  for (const list of lists) {
    for (const image of list ?? []) {
      if (image.media && !out.has(image.id)) out.set(image.id, image.media);
    }
  }
  return out;
}

/** `image` with the server's `media` for its id when known (else its own, if any). */
export function withMedia(
  image: ProductImage,
  media: ReadonlyMap<string, ProductImageMedia>,
): ProductImage {
  const known = media.get(image.id) ?? image.media;
  if (!known) {
    const { media: _, ...rest } = image;
    void _;
    return rest;
  }
  return { ...image, media: known };
}

/** A photo as the form holds it: everything but the server-owned `media`. */
export function formImage<T extends ProductImage>(image: T): Omit<T, "media"> {
  const { media: _, ...rest } = image;
  void _;
  return rest;
}

/** A new photo as the form holds it: no `media`, all three alt texts (controlled inputs). */
export function formEntry(image: ProductImage): Omit<ProductImage, "media"> {
  return { ...formImage(image), alt: { uz: "", ru: "", en: "", ...image.alt } };
}
