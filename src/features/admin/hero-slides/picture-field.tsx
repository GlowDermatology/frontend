"use client";

import Image from "next/image";
import { useEffect, useId, useRef, useState } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { CropFrame } from "@/components/ui/crop-frame";
import { Dialog, DialogClose } from "@/components/ui/dialog";
import { Icon } from "@/components/ui/icon";
import { useToast } from "@/components/ui/toast";
import { IMAGE_TYPES, imageFileProblem } from "@/data/products.schema";
import { autoCrop, type Crop, type ImageSize } from "@/domain/crop";
import type { SceneTemplate } from "@/domain/scene";
import type { HeroImage, HeroLayout } from "@/domain/hero";
import {
  HERO_SHAPE_RATIO,
  heroCrop,
  heroPhotoFits,
  type HeroImageShape,
} from "@/domain/hero-admin";
import { cn } from "@/lib/cn";
import { useAdminLocale, useCopy } from "@/lib/i18n/admin-context";

import { bannersCopy } from "../banners/copy";
import { AiPictureDialog } from "./ai-picture-dialog";
import { heroSlidesCopy } from "./copy";
import type { PendingPicture } from "./persist-pictures";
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
 * «Yuklash» does not send anything: it hands the photo and its crop to the editor as a pending
 * picture (`onPending`), which the editor sends with «Saqlash». A pending picture (or a pending
 * removal) is shown here with an «Saqlanmagan» badge and can be taken back. The checks that need the
 * photo itself (type, size, readable) stay here, at pick time. `error` is a refusal that belongs
 * here (publishing without the 5:4 picture, a refused upload); the cropper shows its own.
 */
export function PictureField({
  slideId,
  shape,
  image,
  pending,
  onPending,
  error,
  disabled = false,
  onErrorClear,
  ai,
  spentJobId = null,
}: {
  /** The slide the AI job belongs to (it is remembered per slide and shape). */
  slideId: string;
  shape: HeroImageShape;
  image: HeroImage | null;
  /** What «Saqlash» will do with this picture; absent: nothing. */
  pending?: PendingPicture;
  /** A picture chosen, removed or made by AI (waits for «Saqlash»), or `null` to take it back. */
  onPending: (next: PendingPicture | null) => void;
  error?: string | null;
  disabled?: boolean;
  onErrorClear?: () => void;
  /** Absent: no AI button. */
  ai?: PictureAi;
  /** An AI job the editor has just saved: its finished picture is not offered again. */
  spentJobId?: string | null;
}) {
  const copy = useCopy(heroSlidesCopy);
  const t = copy.picture;
  const locale = useAdminLocale();
  const toast = useToast();
  const idBase = useId();
  const input = useRef<HTMLInputElement>(null);
  const [picked, setPicked] = useState<Picked | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const aiOff = useCopy(bannersCopy).generator;
  // Mounted with the field (not the dialog): a job left running resumes when the editor opens.
  const generator = useHeroPictureJob(slideId, shape, Boolean(ai?.available));
  const [generating, setGenerating] = useState(false);
  // The editor saved this job's picture: the finished job is spent, so the field starts afresh.
  const resetJob = generator.reset;
  const jobId = generator.job?.id ?? null;
  useEffect(() => {
    if (spentJobId && spentJobId === jobId) resetJob();
  }, [spentJobId, jobId, resetJob]);
  const ratio = HERO_SHAPE_RATIO[shape];
  const shown = problem ?? error ?? null;
  // What the frame shows: the pending picture, nothing for a pending removal, else the stored one.
  const shownImage =
    pending?.kind === "remove" ? null : pending ? pending.previewUrl : (image?.src ?? null);
  const hasPicture = pending ? pending.kind !== "remove" : Boolean(image);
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
    setPicked({ file, url, size, crop: heroCrop(shape, autoCrop(ratio, size), size) });
  };

  const upload = () => {
    if (!picked) return;
    // The editor owns `previewUrl` from here: it revokes it once the picture is saved or dropped.
    onPending({
      kind: "upload",
      file: picked.file,
      crop: picked.crop,
      size: picked.size,
      previewUrl: picked.url,
      key: crypto.randomUUID(),
    });
    setPicked(null);
    setProblem(null);
    toast({ tone: "success", title: copy.toast.pictureReady, description: t.names[shape] });
  };

  const remove = () => {
    setProblem(null);
    onPending({ kind: "remove", key: crypto.randomUUID() });
    toast({ tone: "success", title: copy.toast.pictureReady, description: t.names[shape] });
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
          {shownImage ? (
            <Image
              src={shownImage}
              alt={t.alt[shape]}
              fill
              sizes="150px"
              className="object-cover"
              data-picture-current=""
              data-picture-pending={pending ? pending.kind : undefined}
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
              {hasPicture ? t.replace : t.choose}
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
            {image && pending?.kind !== "remove" ? (
              <Button variant="ghost" size="sm" disabled={disabled} onClick={remove}>
                <Icon name="trash" size={16} />
                {t.remove}
              </Button>
            ) : null}
            {pending ? (
              <Button
                variant="ghost"
                size="sm"
                disabled={disabled}
                data-picture-undo={shape}
                onClick={() => onPending(null)}
              >
                <Icon name="refresh" size={16} />
                {t.undo}
              </Button>
            ) : null}
          </span>
          {pending ? (
            <span className="flex flex-wrap items-center gap-2" data-picture-unsaved={shape}>
              <Badge tone="gold" dot={false}>
                {t.unsaved}
              </Badge>
              {pending.kind === "remove" ? (
                <span className="text-caption font-normal text-ink-muted">{t.willRemove}</span>
              ) : null}
            </span>
          ) : image ? (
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
          pickedJobId={pending?.kind === "ai" ? pending.jobId : null}
          onPicked={({ jobId, previewUrl }) => {
            setProblem(null);
            onErrorClear?.();
            onPending({ kind: "ai", jobId, previewUrl, key: crypto.randomUUID() });
            toast({ tone: "success", title: copy.toast.pictureReady, description: t.names[shape] });
          }}
          onUnpick={() => onPending(null)}
        />
      ) : null}

      <Dialog
        open={picked !== null}
        onOpenChange={(open) => {
          if (!open) drop();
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
              className={cn(shape === "mobile" && "mx-auto w-full max-w-[300px]")}
            />
            <div className="flex flex-wrap justify-end gap-2">
              <DialogClose asChild>
                <Button variant="outline">
                  {copy.crop.cancel}
                </Button>
              </DialogClose>
              <Button onClick={upload}>
                <Icon name="upload" size={18} />
                {copy.crop.upload}
              </Button>
            </div>
          </div>
        ) : null}
      </Dialog>
    </div>
  );
}
