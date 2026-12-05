"use client";

import { useId, useState, type ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { CropFrame } from "@/components/ui/crop-frame";
import { Dialog } from "@/components/ui/dialog";
import { Icon } from "@/components/ui/icon";
import { useToast } from "@/components/ui/toast";
import { clampCrop, RENDITION_SHAPES, SHAPE_RATIO, type RenditionShape } from "@/domain/crop";
import type { ProductImage, ProductImageMedia } from "@/domain/product";
import { cn } from "@/lib/cn";
import { useCopy } from "@/lib/i18n/admin-context";

import type { PendingRendition } from "../persist-product";
import { scenesCopy } from "../scenes/copy";
import { useSceneJob } from "../scenes/use-scene-job";
import { renditionsCopy } from "./copy";
import {
  chooseAuto,
  chooseManual,
  chooseRemove,
  initialShapes,
  mediaSize,
  moved,
  renditionChanges,
  shapesWithChanges,
  type DialogShapes,
} from "./model";

interface RenditionsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  productId: string;
  image: ProductImage;
  media: ProductImageMedia;
  /** The photo's name in the editor («Rasm 2»). */
  label: string;
  /** Drawn in the croppers when the photo has no URL (the demo's illustrations). */
  placeholder?: ReactNode;
  /**
   * «Qo‘llash»: the shapes the admin chose, handed to the editor; nothing is written here. The
   * product's own «Saqlash» writes them (`persistProduct`).
   */
  onApply: (pending: PendingRendition) => void;
  /** The shapes already applied to this photo (not saved yet): the dialog opens as they were left. */
  pending?: PendingRendition;
  /**
   * Offer «AI bilan moslash» (scenes switched on, admin contract §2.20): a `fit` job whose proposed
   * crops load into the croppers as the admin's own (adjust, then «Qo‘llash»), or are applied as
   * they are. The job stays remembered while its «as is» application waits for the product's save
   * (the save accepts it); a cancel, or a manual application, discards a job nobody applied.
   */
  fitEnabled?: boolean;
}

/**
 * «Ekranlarga moslash»: two fixed-ratio croppers over the photo, a 4:5 portrait and a 1:1 square
 * (side by side, stacked on phones). Each starts from the stored crop, else from the backend's
 * automatic framing (on the product box when known). «Avtomatik» asks the server to frame it,
 * «Olib tashlash» removes a stored shape; «Qo‘llash» hands only the shapes that changed
 * (`renditionChanges`) to the editor, which holds them until the product's «Saqlash» (the server's
 * refusals come back with that save). Mount it afresh per opening (a `key` per photo and round): its
 * state starts from the applied shapes (`pending`) or the stored ones.
 */
export function RenditionsDialog({
  open,
  onOpenChange,
  productId,
  image,
  media,
  label,
  placeholder,
  onApply,
  pending,
  fitEnabled = false,
}: RenditionsDialogProps) {
  const t = useCopy(renditionsCopy);
  const s = useCopy(scenesCopy).fit;
  const fit = useSceneJob({ productId, imageId: image.id, slot: "fit", enabled: fitEnabled });
  const [loadedFit, setLoadedFit] = useState<string | null>(null);
  const [fitPristine, setFitPristine] = useState(false);
  const toast = useToast();
  const idBase = useId();
  const size = mediaSize(media);
  const [shapes, setShapes] = useState<DialogShapes>(() =>
    pending?.kind === "manual" ? shapesWithChanges(media, pending.changes) : initialShapes(media),
  );

  // The AI's crops (a `fit` job, never another kind's: those describe a candidate, not this photo)
  // are loaded once per job into the croppers as the admin's own crops.
  const fitJob = fit.job;
  const fitReady = fitJob?.kind === "fit" && fitJob.result !== null && fit.view === "review";
  if (fitReady && fitJob.id !== loadedFit) {
    setLoadedFit(fitJob.id);
    setFitPristine(true);
    const crops = fitJob.result!.crops;
    setShapes((current) => {
      const next = { ...current };
      for (const shape of RENDITION_SHAPES) {
        const crop = crops[shape];
        if (crop && size)
          next[shape] = moved(current[shape], clampCrop(SHAPE_RATIO[shape], crop, size));
      }
      return next;
    });
  }

  const changes = renditionChanges(shapes, media);
  const changed = Object.keys(changes).length > 0;
  const src = media.mediumUrl ?? media.url ?? image.src ?? null;

  const update = (shape: RenditionShape, next: DialogShapes[RenditionShape]) => {
    setFitPristine(false);
    setShapes((current) => ({ ...current, [shape]: next }));
  };

  /** An «as is» application waits for the product's save: its job must outlive this dialog. */
  const fitWaits = (job: string | undefined) => pending?.kind === "fit" && pending.jobId === job;

  const applied = () => {
    toast({ tone: "success", title: t.appliedToast });
    onOpenChange(false);
  };

  const apply = () => {
    // An untouched AI proposal is applied as the server made it: its crops may reach past the photo's
    // edges (filled with a blurred copy) so a tall product is never cut, which the croppers here cannot
    // show; they only stay inside the photo once the admin adjusts them.
    if (fitReady && fitPristine) return applyFit();
    if (!changed) return;
    // Hand-made crops replace any fit proposal: that job has nothing left to do.
    if (fitJob?.kind === "fit") void fit.discard();
    onApply({ kind: "manual", changes, key: crypto.randomUUID() });
    applied();
  };

  const close = () => {
    if (fitJob?.kind === "fit" && !fitWaits(fitJob.id)) void fit.discard();
    onOpenChange(false);
  };

  const applyFit = () => {
    if (fitJob?.kind !== "fit") return;
    onApply({ kind: "fit", jobId: fitJob.id, key: crypto.randomUUID() });
    applied();
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (fit.busy) return;
        if (next) onOpenChange(true);
        else close();
      }}
      title={t.title}
      description={t.lead(label)}
      className="max-w-[760px]"
    >
      {fitEnabled && (
        <div
          data-fit-ai=""
          className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-md bg-gold-soft px-3 py-2.5"
        >
          {fit.view === "running" ? (
            <p
              role="status"
              className="m-0 flex items-center gap-2 text-body-sm font-semibold text-ink"
            >
              <span
                aria-hidden="true"
                className="size-4 animate-spin rounded-full border-2 border-gold-ink border-t-transparent"
              />
              {s.running}
            </p>
          ) : (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void fit.start({ kind: "fit" })}
            >
              <Icon name="sparkles" size={16} />
              {s.start}
            </Button>
          )}
          {fitReady && (
            <>
              <p role="status" className="m-0 min-w-0 flex-1 text-caption text-ink">
                {s.loaded}
              </p>
              <Button type="button" variant="ghost" size="sm" onClick={applyFit} busy={fit.busy}>
                {s.acceptAsIs}
              </Button>
            </>
          )}
          {(fit.view === "failed" || fit.error) && (
            <p role="alert" className="m-0 w-full text-body-sm text-ink">
              {fitJob?.error?.message || fit.error?.message}
            </p>
          )}
        </div>
      )}
      {!size && (
        <p className="m-0 flex items-start gap-2 rounded-md bg-warning-soft px-3 py-2.5 text-body-sm text-ink">
          <Icon name="alert-triangle" size={16} className="mt-0.5 shrink-0 text-warning" />
          {t.unknownSize}
        </p>
      )}
      <div className="grid gap-5 sm:grid-cols-[minmax(0,0.8fr)_minmax(0,1fr)]">
        {RENDITION_SHAPES.map((shape) => {
          const state = shapes[shape];
          const stored = media.renditions[shape];
          const copy = t.shapes[shape];
          return (
            <section
              key={shape}
              aria-labelledby={`${idBase}-${shape}`}
              data-shape={shape}
              className="flex min-w-0 flex-col gap-2.5"
            >
              <h3 id={`${idBase}-${shape}`} className="m-0 text-label font-semibold text-ink">
                {copy.title}
              </h3>
              <p className="m-0 text-caption text-ink-muted">
                {stored ? t.stored[stored.mode] : t.stored.none}
              </p>
              {size ? (
                <CropFrame
                  ratio={SHAPE_RATIO[shape]}
                  size={size}
                  crop={state.crop}
                  onChange={(crop) => update(shape, moved(state, crop))}
                  src={src}
                  placeholder={placeholder}
                  label={copy.label}
                  hint={t.hint}
                  zoomLabel={t.zoom(copy.label)}
                  zoomText={t.zoomText}
                  disabled={state.intent === "remove"}
                  className={cn(shape === "square" && "sm:max-w-none")}
                />
              ) : null}
              {state.intent === "auto" && (
                <p className="m-0 text-caption text-ink-muted">{t.autoNote}</p>
              )}
              {state.intent === "remove" && (
                <p className="m-0 text-caption text-ink-muted">{t.removeNote}</p>
              )}
              <div className="flex flex-wrap gap-2">
                {state.intent === "crop" ? (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => update(shape, chooseAuto(shape, media, state))}
                  >
                    <Icon name="sparkles" size={16} />
                    {t.auto}
                  </Button>
                ) : (
                  size && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => update(shape, chooseManual(state))}
                    >
                      {t.manual}
                    </Button>
                  )
                )}
                {stored && state.intent !== "remove" && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => update(shape, chooseRemove(state))}
                  >
                    <Icon name="trash" size={16} />
                    {t.remove}
                  </Button>
                )}
              </div>
            </section>
          );
        })}
      </div>
      <div className="flex flex-wrap justify-end gap-2 border-t border-line pt-4">
        <Button type="button" variant="ghost" onClick={close}>
          {t.cancel}
        </Button>
        <Button
          type="button"
          onClick={apply}
          disabledReason={changed || (fitReady && fitPristine) ? null : t.nothingChanged}
        >
          <Icon name="check" size={18} />
          {t.apply}
        </Button>
      </div>
    </Dialog>
  );
}
