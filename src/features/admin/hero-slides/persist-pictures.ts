import type { ActionResult } from "@/data/types";
import type { Crop, ImageSize } from "@/domain/crop";
import type { AdminHeroSlide, HeroImageShape } from "@/domain/hero-admin";

/**
 * Picture save orchestration of the hero-slide editor, framework-free so it can be unit tested
 * with stubbed actions. Pictures no longer reach the server the moment they are chosen, removed or
 * made by AI: they wait as `PendingPictures` until «Saqlash», which runs them here, desktop first,
 * then mobile. The first refusal stops the run and is returned as it came (its `fieldErrors`
 * included); pictures after it stay pending, and `onDone` lets the editor drop the ones saved.
 */

export type PendingPicture =
  | {
      kind: "upload";
      file: File;
      crop: Crop;
      size: ImageSize;
      previewUrl: string;
      key: string;
    }
  | { kind: "remove"; key: string }
  | { kind: "ai"; jobId: string; previewUrl: string; key: string };

export type PendingPictures = Partial<Record<HeroImageShape, PendingPicture>>;

export interface PictureActions {
  upload(slideId: string, form: FormData, key: string): Promise<ActionResult<AdminHeroSlide>>;
  remove(
    slideId: string,
    shape: HeroImageShape,
    key: string,
  ): Promise<ActionResult<AdminHeroSlide>>;
  apply(jobId: string, slideId: string, key: string): Promise<ActionResult<AdminHeroSlide>>;
}

const ORDER: ReadonlyArray<HeroImageShape> = ["desktop", "mobile"];

function uploadForm(shape: HeroImageShape, picture: Extract<PendingPicture, { kind: "upload" }>) {
  const form = new FormData();
  form.set("image", picture.file, picture.file.name);
  form.set("shape", shape);
  form.set("crop", JSON.stringify(picture.crop));
  // Read by the demo source only (it keeps no bytes, so it cannot measure the photo).
  form.set("width", String(picture.size.width));
  form.set("height", String(picture.size.height));
  return form;
}

/** The last slide the server answered with, or `null` when nothing was pending. */
export async function persistSlidePictures(input: {
  slideId: string;
  pending: PendingPictures;
  actions: PictureActions;
  onDone: (shape: HeroImageShape) => void;
}): Promise<ActionResult<AdminHeroSlide | null>> {
  const { slideId, pending, actions, onDone } = input;
  let last: AdminHeroSlide | null = null;
  for (const shape of ORDER) {
    const picture = pending[shape];
    if (!picture) continue;
    const result =
      picture.kind === "upload"
        ? await actions.upload(slideId, uploadForm(shape, picture), picture.key)
        : picture.kind === "remove"
          ? await actions.remove(slideId, shape, picture.key)
          : await actions.apply(picture.jobId, slideId, picture.key);
    if (!result.ok) return result;
    last = result.data;
    onDone(shape);
  }
  return { ok: true, data: last };
}
