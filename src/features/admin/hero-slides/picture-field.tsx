"use client";

import Image from "next/image";
import { useEffect, useId, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { CropFrame } from "@/components/ui/crop-frame";
import { Dialog, DialogClose } from "@/components/ui/dialog";
import { Icon } from "@/components/ui/icon";
import { useToast } from "@/components/ui/toast";
import { removeHeroSlidePicture, setHeroSlidePicture } from "@/data/hero-slides.actions";
import { IMAGE_TYPES, imageFileProblem } from "@/data/products.schema";
import { autoCrop, type Crop, type ImageSize } from "@/domain/crop";
import type { SceneTemplate } from "@/domain/scene";
import type { HeroImage, HeroLayout } from "@/domain/hero";
import {
  HERO_SHAPE_RATIO,
  heroCrop,
  heroPhotoFits,
  type AdminHeroSlide,
  type HeroImageShape,
} from "@/domain/hero-admin";
import { cn } from "@/lib/cn";
import { useAdminLocale, useCopy } from "@/lib/i18n/admin-context";

import { bannersCopy } from "../banners/copy";
import { runAction } from "../shared/action-client";
import { useIdempotencyKey } from "../shared/idempotency";
import { AiPictureDialog } from "./ai-picture-dialog";
import { heroSlidesCopy } from "./copy";
import { useHeroPictureJob } from "./use-hero-picture-job";

interface Picked {
  file: File;
  /** Object URL of the file, for the cropper (revoked when the dialog goes away). */
  url: string;
  size: ImageSize;
  crop: Crop;
}

/** «AI bilan yaratish» of a picture field: whether it is on, and what the picture is made for. */
export interface PictureAi {
  /** Scenes and AI scenes are switched on. */
  available: boolean;
  /** AI templates only. */
  templates: ReadonlyArray<SceneTemplate>;
  /** Why a picture cannot be made now (unsaved layout or product); `null` when it can. */
  blocked: string | null;
  /** The slide's saved product and layout. */
  productId: string;
  layout: HeroLayout;
}

/** The photo's pixel size, read in the browser; `null` when it cannot be decoded. */
function readSize(url: string): Promise<ImageSize | null> {
  return new Promise((resolve) => {
    const probe = new window.Image();
    probe.onload = () =>
      resolve(
        probe.naturalWidth > 0 && probe.naturalHeight > 0
          ? { width: probe.naturalWidth, height: probe.naturalHeight }
          : null,
      );
    probe.onerror = () => resolve(null);
    probe.src = url;
  });
}

const FRAME: Record<HeroImageShape, string> = {
  desktop: "aspect-[5/4] w-[150px]",
  mobile: "aspect-[4/5] w-[96px]",
};

/**
 * One picture of a slide's draft (5:4 or 4:5): the stored picture, «choose / replace» and «remove».
 * A picked photo (any JPEG, PNG or WebP up to 5 MB) opens the cropper at the picture's fixed shape;
 * «Yuklash» sends the photo with the crop, and the server stores the cut picture at once (pictures
 * are not part of «Saqlash»). `error` is a refusal that belongs here (publishing without the 5:4
 * picture); the cropper shows its own.
 */
export function PictureField({
  slideId,
  shape,
  image,
  error,
  disabled = false,
  onSlide,
  onErrorClear,
  ai,
}: {
  slideId: string;
  shape: HeroImageShape;
  image: HeroImage | null;
  error?: string | null;
  disabled?: boolean;
  /** The slide as the server has it after an upload or a removal. */
  onSlide: (slide: AdminHeroSlide) => void;
  onErrorClear?: () => void;
  /** Absent: no AI button. */
  ai?: PictureAi;
}) {
  const copy = useCopy(heroSlidesCopy);
  const t = copy.picture;
  const locale = useAdminLocale();
  const toast = useToast();
  const idBase = useId();
  const input = useRef<HTMLInputElement>(null);
  const uploadKey = useIdempotencyKey();
  const removeKey = useIdempotencyKey();
  const [picked, setPicked] = useState<Picked | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [cropError, setCropError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [removing, setRemoving] = useState(false);
  const aiOff = useCopy(bannersCopy).generator;
  // Mounted with the field (not the dialog): a job left running resumes when the editor opens.
  const generator = useHeroPictureJob(slideId, shape, Boolean(ai?.available));
  const [generating, setGenerating] = useState(false);
  const ratio = HERO_SHAPE_RATIO[shape];
  const shown = problem ?? error ?? null;
  const errorId = shown ? `${idBase}-error` : undefined;

  const drop = () =>
    setPicked((current) => {
      if (current) URL.revokeObjectURL(current.url);
      return null;
    });
  useEffect(() => () => drop(), []);

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    onErrorClear?.();
    const refused = imageFileProblem(file, locale);
    if (refused) {
      setProblem(refused);
      return;
    }
    const url = URL.createObjectURL(file);
    const size = await readSize(url);
    if (!size || !heroPhotoFits(shape, size)) {
      URL.revokeObjectURL(url);
      setProblem(size ? t.tooSmall[shape] : t.unreadable);
      return;
    }
    setProblem(null);
    setCropError(null);
    uploadKey.renew();
    setPicked({ file, url, size, crop: heroCrop(shape, autoCrop(ratio, size), size) });
  };

  const upload = async () => {
    if (!picked || uploading) return;
    setUploading(true);
    setCropError(null);
    const form = new FormData();
    form.set("image", picked.file, picked.file.name);
    form.set("shape", shape);
    form.set("crop", JSON.stringify(picked.crop));
    // Read by the demo source only (it keeps no bytes, so it cannot measure the photo).
    form.set("width", String(picked.size.width));
    form.set("height", String(picked.size.height));
    const result = uploadKey.settle(
      await runAction((csrf) => setHeroSlidePicture(slideId, form, uploadKey.key, csrf)),
    );
    setUploading(false);
    if (!result.ok) {
      setCropError(result.fieldErrors?.crop ?? result.fieldErrors?.image ?? result.error);
      return;
    }
    drop();
    onSlide(result.data);
    toast({ tone: "success", title: copy.toast.pictureSaved, description: t.names[shape] });
  };

  const remove = async () => {
    if (removing) return;
    setRemoving(true);
    setProblem(null);
    const result = removeKey.settle(
      await runAction((csrf) => removeHeroSlidePicture(slideId, shape, removeKey.key, csrf)),
    );
    setRemoving(false);
    if (!result.ok) {
      setProblem(result.error);
      toast({ tone: "danger", title: copy.toast.failed, description: result.error });
      return;
    }
    onSlide(result.data);
    toast({ tone: "success", title: copy.toast.pictureRemoved, description: t.names[shape] });
  };

  return (
    <div
      role="group"
      tabIndex={-1}
      aria-labelledby={`${idBase}-label`}
      aria-describedby={[errorId, `${idBase}-hint`].filter(Boolean).join(" ")}
      data-field={shape === "desktop" ? "image" : "imageMobile"}
      data-picture={shape}
      data-invalid={shown ? "true" : undefined}
      className="-m-1.5 flex flex-col gap-2 rounded-md p-1.5 outline-none"
    >
      <span id={`${idBase}-label`} className="text-label text-ink">
        {t.names[shape]}
      </span>
      <div className="flex flex-wrap items-start gap-3">
        <span
          className={cn(
            "relative flex shrink-0 items-center justify-center overflow-hidden rounded-md border border-line bg-surface text-ink-muted",
            FRAME[shape],
            shown && "border-danger",
          )}
        >
          {image ? (
            <Image
              src={image.src}
              alt={t.alt[shape]}
              fill
              sizes="150px"
              className="object-cover"
              data-picture-current=""
            />
          ) : (
            <>
              <Icon name="image" size={24} />
              <span className="sr-only">{t.none}</span>
            </>
          )}
        </span>
        <span className="flex min-w-0 flex-1 basis-[180px] flex-col gap-2">
          <span className="flex flex-wrap gap-2">
            <Button
              variant="dashed"
              size="sm"
              disabled={disabled}
              aria-describedby={errorId}
              onClick={() => input.current?.click()}
            >
              <Icon name="upload" size={16} className="text-gold-ink" />
              {image ? t.replace : t.choose}
            </Button>
            {ai ? (
              <Button
                variant="outline"
                size="sm"
                data-picture-generate={shape}
                disabledReason={
                  !ai.available
                    ? aiOff.aiOff
                    : generator.view === "idle" || generator.view === "failed"
                      ? (ai.blocked ?? (disabled && copy.editor.closeBusy))
                      : null
                }
                onClick={() => setGenerating(true)}
              >
                <Icon name="sparkles" size={16} className="text-gold-ink" />
                {aiOff.open}
              </Button>
            ) : null}
            {image ? (
              <Button
                variant="ghost"
                size="sm"
                busy={removing}
                disabled={disabled && !removing}
                onClick={() => void remove()}
              >
                <Icon name="trash" size={16} />
                {removing ? t.removing : t.remove}
              </Button>
            ) : null}
          </span>
          {image ? (
            <span className="text-caption font-normal text-ink-muted tabular-nums">
              {t.size(image.width, image.height)}
            </span>
          ) : null}
          {ai?.available ? (
            <span
              role="status"
              aria-live="polite"
              data-picture-ai={generator.view}
              className={cn(
                "text-caption font-semibold text-ink",
                generator.view !== "running" && generator.view !== "review" && "sr-only",
              )}
            >
              {generator.view === "running"
                ? copy.ai.picture.running
                : generator.view === "review"
                  ? copy.ai.picture.ready
                  : ""}
            </span>
          ) : null}
          <span id={`${idBase}-hint`} className="text-caption font-normal text-ink-muted">
            {t.hints[shape]}
          </span>
        </span>
        <input
          ref={input}
          type="file"
          accept={IMAGE_TYPES.join(",")}
          tabIndex={-1}
          aria-hidden="true"
          data-picture-input={shape}
          className="sr-only"
          onChange={(event) => {
            void onFile(event.target.files?.[0]);
            event.target.value = "";
          }}
        />
      </div>
      {shown ? (
        <p
          id={errorId}
          role="alert"
          className="m-0 flex items-start gap-1.5 text-body-sm font-semibold text-ink"
        >
          <Icon name="alert-circle" size={16} className="mt-px shrink-0 text-danger" />
          {shown}
        </p>
      ) : null}

      {ai?.available ? (
        <AiPictureDialog
          open={generating}
          onOpenChange={setGenerating}
          shape={shape}
          productId={ai.productId}
          layout={ai.layout}
          templates={ai.templates}
          job={generator}
          onUsed={(slide) => {
            setProblem(null);
            onErrorClear?.();
            onSlide(slide);
            toast({ tone: "success", title: copy.ai.picture.used, description: t.names[shape] });
          }}
        />
      ) : null}

      <Dialog
        open={picked !== null}
        onOpenChange={(open) => {
          if (!open && !uploading) drop();
        }}
        title={copy.crop.title[shape]}
        description={copy.crop.lead}
        className={shape === "desktop" ? "max-w-[620px]" : "max-w-[440px]"}
      >
        {picked ? (
          <div className="flex flex-col gap-4" data-crop-dialog={shape}>
            <CropFrame
              ratio={ratio}
              size={picked.size}
              crop={picked.crop}
              onChange={(crop) =>
                setPicked((current) =>
                  current ? { ...current, crop: heroCrop(shape, crop, current.size) } : current,
                )
              }
              src={picked.url}
              label={copy.crop.frame[shape]}
              hint={copy.crop.hint}
              zoomLabel={copy.crop.zoom}
              zoomText={copy.crop.zoomText}
              disabled={uploading}
              describedBy={cropError ? `${idBase}-crop-error` : undefined}
              invalid={Boolean(cropError)}
              className={cn(shape === "mobile" && "mx-auto w-full max-w-[300px]")}
            />
            {cropError ? (
              <p
                id={`${idBase}-crop-error`}
                role="alert"
                className="m-0 flex items-start gap-1.5 text-body-sm font-semibold text-ink"
              >
                <Icon name="alert-circle" size={16} className="mt-px shrink-0 text-danger" />
                {cropError}
              </p>
            ) : null}
            <div className="flex flex-wrap justify-end gap-2">
              <DialogClose asChild>
                <Button variant="outline" disabledReason={uploading && copy.crop.cancelBusy}>
                  {copy.crop.cancel}
                </Button>
              </DialogClose>
              <Button busy={uploading} onClick={() => void upload()}>
                <Icon name="upload" size={18} />
                {uploading ? copy.crop.uploading : copy.crop.upload}
              </Button>
            </div>
          </div>
        ) : null}
      </Dialog>
    </div>
  );
}
