import type { ProductImage } from "@/domain/product";
import type { SceneJob } from "@/domain/scene";

/**
 * The gallery tile of a scene the admin added from the dialog. The server still holds it as a
 * candidate: the tile's id is `scene-<jobId>` (the key of `PendingImages.scenes`), its `src` is
 * the candidate's URL, and it has no `media`, so it shows «Saqlanmagan» until the product save
 * accepts the job. Needs a finished job (`result.url`).
 */
export function sceneEntry(job: SceneJob, label: string): Omit<ProductImage, "media"> {
  return {
    id: `scene-${job.id}`,
    label,
    src: job.result!.url!,
    alt: { uz: "", ru: "", en: "" },
  };
}

/**
 * Whether closing or repeating the dialog should discard the job on the server. A job already
 * added to the form's gallery must stay: its tile and `pending.scenes` entry wait for the product
 * save, which accepts it.
 */
export function shouldDiscardOnClose(
  job: SceneJob | null,
  addedJobIds: ReadonlySet<string>,
): boolean {
  return job !== null && !addedJobIds.has(job.id);
}
