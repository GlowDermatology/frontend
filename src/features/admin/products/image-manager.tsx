"use client";

import Image from "next/image";
import { useEffect, useId, useRef, useState, type ChangeEvent, type DragEvent } from "react";

import { ProductArt } from "@/components/brand/product-art";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { ActionMenu } from "@/components/ui/menu";
import { RENDITION_SHAPES } from "@/domain/crop";
import { isDefaultImageLabel, type ProductImage, type ProductImageMedia } from "@/domain/product";
import type { SceneJob, SceneStatus, SceneTemplate } from "@/domain/scene";
import { imageFileProblem, IMAGE_TYPES, MAX_IMAGES } from "@/data/products.schema";
import { cn } from "@/lib/cn";
import { useAdminLocale, useCopy } from "@/lib/i18n/admin-context";

import { productsCopy } from "./copy";
import { renditionsCopy } from "./renditions/copy";
import type { PendingRendition } from "./persist-product";
import { RenditionsDialog } from "./renditions/renditions-dialog";
import { scenesCopy } from "./scenes/copy";
import { SceneDialog } from "./scenes/scene-dialog";

interface ImageManagerProps {
  images: ReadonlyArray<ProductImage>;
  onMove: (from: number, to: number) => void;
  onRemove: (index: number) => void;
  /**
   * New tiles with their files, keyed by the temporary `upload-…` id. The
   * editor keeps the files until it uploads them on save.
   */
  onAdd: (images: ProductImage[], files: ReadonlyMap<string, File>) => void;
  /** The form's error for the images (e.g. an active product without one). */
  error?: string;
  /** Accessible name of the card's group (the card title's id). */
  labelledBy?: string;
  /** The saved product's id; `null` / absent (a new product): photos cannot be fitted yet. */
  productId?: string | null;
  /**
   * The server-owned facts of each saved photo by id (the editor's baseline, `saved.images`):
   * sizes, source and screen shapes. A tile without an entry is not saved yet.
   */
  media?: ReadonlyMap<string, ProductImageMedia>;
  /**
   * «Qo‘llash» in the renditions dialog: the photo's screen shapes, a local choice the editor keeps
   * until the product's save writes it. Nothing is requested when it is applied.
   */
  onRenditionApply?: (imageId: string, pending: PendingRendition) => void;
  /** The screen shapes applied but not saved yet, by photo id: the tile says so, the dialog reopens as left. */
  pendingRenditions?: ReadonlyMap<string, PendingRendition>;
  /**
   * Product scenes (admin contract §2.20): switched on, the saved tiles offer «Sahna yaratish»
   * and the renditions dialog «AI bilan moslash». Off (or absent), only manual cropping.
   */
  scenes?: { status: SceneStatus; templates: ReadonlyArray<SceneTemplate> };
  /**
   * An accepted scene: the editor adds it to the form as a `scene-<jobId>` tile (first with
   * `makeMain`); the product's save accepts the job. Nothing is written when it is added.
   */
  onSceneAccepted?: (entry: {
    job: SceneJob;
    makeMain: boolean;
    acknowledgeGenerated: boolean;
  }) => void;
  /**
   * Save the product now (the editor's form submit). Given, unsaved photos get a notice with this
   * button: fitting and scenes need a saved photo.
   */
  onSave?: () => void;
  /** The save is running (the notice's button shows it). */
  saving?: boolean;
}

/** The dialog's photo; `open` toggles separately so the dialog can animate out and hand focus back. */
interface FitTarget {
  id: string;
  open: boolean;
  /** A fresh dialog state per opening. */
  round: number;
}

const tileBadge =
  "h-5 rounded-sm bg-surface-raised/90 px-1.5 text-[10px] leading-5 font-bold text-ink shadow-sm";

const tileButton =
  "flex size-8 items-center justify-center rounded-sm bg-surface-raised transition-colors duration-150 hover:bg-gold-soft";

/**
 * Product images: the first one is the main image. Order changes by dragging
 * a tile (mouse) or from each tile's "tartib" menu (keyboard, touch and a
 * single-pointer alternative to dragging, WCAG 2.5.7). Uploads are previewed
 * locally with object URLs; the files themselves go to the server when the
 * form is saved (`uploadProductImage`, one call per file).
 *
 * The root is the field the error reveal lands on (`data-field="images"`, `data-invalid` while the
 * form refuses the images, focusable with `tabIndex={-1}`), so a save that fails on the images
 * scrolls here, focuses and marks the card instead of failing out of sight.
 */
export function ImageManager({
  images,
  onMove,
  onRemove,
  onAdd,
  error,
  labelledBy,
  productId = null,
  media,
  onRenditionApply,
  pendingRenditions,
  scenes,
  onSceneAccepted,
  onSave,
  saving = false,
}: ImageManagerProps) {
  const t = useCopy(productsCopy).imageManager;
  const r = useCopy(renditionsCopy);
  const sc = useCopy(scenesCopy);
  const [fit, setFit] = useState<FitTarget | null>(null);
  // The scene dialog is mounted afresh per opening (`round`), so it re-reads the remembered job
  // (one a save accepted is forgotten); `open` toggles for the close animation.
  const [sceneTarget, setSceneTarget] = useState<{
    id: string;
    open: boolean;
    round: number;
  } | null>(null);
  const scenesOn = Boolean(scenes?.status.enabled);
  // Scenes already added to the form (tile id `scene-<jobId>`): the dialog offers each only once.
  const addedJobIds = new Set(
    images.filter((image) => image.id.startsWith("scene-")).map((image) => image.id.slice(6)),
  );
  // Photos the server does not hold yet (no entry in the saved baseline): fitting and scenes wait.
  const unsavedCount = images.filter((image) => !media?.has(image.id)).length;
  const locale = useAdminLocale();
  const errorId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const createdUrls = useRef(new Set<string>());
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [overIndex, setOverIndex] = useState<number | null>(null);
  const [announcement, setAnnouncement] = useState("");
  const [uploadErrors, setUploadErrors] = useState<string[]>([]);

  useEffect(() => {
    const urls = createdUrls.current;
    return () => urls.forEach((url) => URL.revokeObjectURL(url));
  }, []);

  // An API photo has no name (the mapper's «Rasm N» token): it is shown by its current place.
  const labelOf = (image: ProductImage | undefined, index: number) =>
    image?.label && !isDefaultImageLabel(image.label) ? image.label : t.alt(index + 1);

  const move = (from: number, to: number) => {
    if (from === to || to < 0 || to >= images.length) return;
    const label = labelOf(images[from], from);
    onMove(from, to);
    setAnnouncement(t.moved(label, to + 1, to === 0));
  };

  const remove = (index: number) => {
    const image = images[index];
    const label = labelOf(image, index);
    if (image?.src && createdUrls.current.has(image.src)) {
      URL.revokeObjectURL(image.src);
      createdUrls.current.delete(image.src);
    }
    onRemove(index);
    setAnnouncement(t.removed(label));
    // Keep focus in the grid: the tile that took this place, or the upload button.
    requestAnimationFrame(() => {
      listRef.current?.children[index]?.querySelector("button")?.focus();
    });
  };

  const onFiles = (event: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? []);
    event.target.value = "";
    const errors: string[] = [];
    const added: ProductImage[] = [];
    const addedFiles = new Map<string, File>();
    for (const file of files) {
      if (images.length + added.length >= MAX_IMAGES) {
        errors.push(t.tooMany(MAX_IMAGES));
        break;
      }
      // Type, then 5 MiB, checked here so an oversized file never makes the
      // round trip (the Server Action body limit is 6 MB).
      const problem = imageFileProblem(file, locale);
      if (problem) {
        errors.push(t.fileProblem(file.name, problem));
        continue;
      }
      const src = URL.createObjectURL(file);
      createdUrls.current.add(src);
      const id = `upload-${crypto.randomUUID()}`;
      added.push({ id, label: file.name, src });
      addedFiles.set(id, file);
    }
    setUploadErrors(errors);
    if (added.length > 0) {
      onAdd(added, addedFiles);
      setAnnouncement(t.added(added.length));
    }
  };

  const dragProps = (index: number) => ({
    draggable: true,
    onDragStart: (event: DragEvent) => {
      setDragIndex(index);
      event.dataTransfer.effectAllowed = "move";
      event.dataTransfer.setData("text/plain", String(index));
    },
    onDragOver: (event: DragEvent) => {
      if (dragIndex === null) return;
      event.preventDefault();
      setOverIndex(index);
    },
    onDragLeave: () => setOverIndex((current) => (current === index ? null : current)),
    onDrop: (event: DragEvent) => {
      event.preventDefault();
      if (dragIndex !== null) move(dragIndex, index);
      setDragIndex(null);
      setOverIndex(null);
    },
    onDragEnd: () => {
      setDragIndex(null);
      setOverIndex(null);
    },
  });

  const messages = [...(error ? [error] : []), ...uploadErrors];
  const fitIndex = fit ? images.findIndex((image) => image.id === fit.id) : -1;
  const fitImage = fitIndex === -1 ? undefined : images[fitIndex];
  const fitMedia = fit ? media?.get(fit.id) : undefined;
  const sceneIndex = sceneTarget ? images.findIndex((image) => image.id === sceneTarget.id) : -1;
  const sceneImage = sceneIndex === -1 ? undefined : images[sceneIndex];
  /** The demo's illustration in a dialog's frames (a photo without a URL). */
  const artOf = (image: ProductImage) =>
    image.art ? (
      <ProductArt kind={image.art.kind} tone={image.art.tone} detail="thumb" width={96} />
    ) : null;

  return (
    <div
      role="group"
      aria-labelledby={labelledBy}
      aria-describedby={messages.length > 0 ? errorId : undefined}
      data-field="images"
      data-invalid={error ? "true" : undefined}
      tabIndex={-1}
      className={cn(
        "-m-2 flex flex-col gap-3 rounded-lg p-2 transition-[box-shadow] duration-150 outline-none",
        error && "ring-[1.5px] ring-danger/60",
      )}
    >
      <ul
        ref={listRef}
        className="m-0 grid list-none grid-cols-[repeat(auto-fill,minmax(140px,1fr))] gap-3 p-0"
      >
        {images.map((image, index) => {
          const main = index === 0;
          const label = labelOf(image, index);
          const info = media?.get(image.id);
          const shapes = info ? RENDITION_SHAPES.filter((shape) => info.renditions[shape]) : [];
          return (
            <li
              key={image.id}
              {...dragProps(index)}
              className={cn(
                "relative flex aspect-square items-center justify-center overflow-hidden rounded-md transition-[opacity,outline-color] duration-150",
                main ? "border-2 border-gold" : "border border-line",
                image.src ? "bg-surface" : image.art?.kind === "box" ? "bg-white" : "bg-gold-soft",
                dragIndex === index && "opacity-50",
                overIndex === index &&
                  dragIndex !== index &&
                  "outline-2 outline-offset-2 outline-gold-ink outline-dashed",
              )}
            >
              {image.src?.startsWith("blob:") ? (
                // Local preview of an unsaved upload (object URL); next/image cannot optimise blobs.
                // eslint-disable-next-line @next/next/no-img-element
                <img src={image.src} alt={label} className="size-full object-cover media-dim" />
              ) : image.src ? (
                <Image
                  src={image.src}
                  alt={label}
                  fill
                  sizes="(min-width: 640px) 160px, 45vw"
                  className="object-cover media-dim"
                />
              ) : image.art ? (
                <ProductArt
                  kind={image.art.kind}
                  tone={image.art.tone}
                  detail="thumb"
                  width={image.art.kind === "texture" ? 80 : 66}
                  label={label}
                  className="media-dim"
                />
              ) : null}
              {main && (
                <span className="absolute top-2 left-2 h-[22px] rounded-sm bg-gold px-2 text-[10px] leading-[22px] font-bold tracking-[0.06em] text-on-gold">
                  {t.main}
                </span>
              )}
              {!info && (
                <span className="absolute bottom-1.5 left-1.5">
                  <span className={cn(tileBadge, "text-ink-muted")} data-badge="unsaved">
                    {t.unsaved}
                  </span>
                </span>
              )}
              {pendingRenditions?.has(image.id) && (
                <span className="absolute top-9 left-2">
                  <span className={tileBadge} data-badge="renditions-unsaved">
                    {r.badges.unsaved}
                  </span>
                </span>
              )}
              {info && (info.source !== "upload" || shapes.length > 0) && (
                <span className="absolute bottom-1.5 left-1.5 flex flex-wrap gap-1">
                  {info.source !== "upload" && (
                    <span className={tileBadge} data-badge="source">
                      {r.badges.source[info.source]}
                    </span>
                  )}
                  {shapes.length > 0 && (
                    <span
                      className={cn(tileBadge, "tabular-nums")}
                      data-badge="renditions"
                      aria-label={r.badges.shapesLabel(
                        shapes.map((shape) => r.badges[shape]).join(", "),
                      )}
                    >
                      {shapes.map((shape) => r.badges[shape]).join(" · ")}
                    </span>
                  )}
                </span>
              )}
              <span className="absolute top-1.5 right-1.5 flex gap-0.5">
                <ActionMenu
                  label={t.order(label)}
                  triggerClassName={cn(tileButton, "cursor-grab text-ink-muted")}
                  trigger={
                    <>
                      <Icon name="grip" size={16} />
                      <span className="sr-only">{t.orderTrigger(label, index + 1)}</span>
                    </>
                  }
                  items={[
                    {
                      key: "main",
                      label: t.makeMain,
                      disabledReason: main ? t.alreadyMain : null,
                      onSelect: () => move(index, 0),
                    },
                    {
                      key: "earlier",
                      label: t.earlier,
                      disabledReason: main ? t.alreadyFirst : null,
                      onSelect: () => move(index, index - 1),
                    },
                    {
                      key: "later",
                      label: t.later,
                      disabledReason: index === images.length - 1 ? t.alreadyLast : null,
                      onSelect: () => move(index, index + 1),
                    },
                    {
                      key: "fit",
                      label: r.menuItem,
                      disabledReason: productId && info ? null : r.saveFirst,
                      onSelect: () =>
                        setFit((current) => ({
                          id: image.id,
                          open: true,
                          round: (current?.round ?? 0) + 1,
                        })),
                    },
                    ...(scenesOn
                      ? [
                          {
                            key: "scene",
                            label: sc.menuItem,
                            disabledReason: productId && info ? null : sc.saveFirst,
                            onSelect: () =>
                              setSceneTarget((current) => ({
                                id: image.id,
                                open: true,
                                round: (current?.round ?? 0) + 1,
                              })),
                          },
                        ]
                      : []),
                  ]}
                />
                <button
                  type="button"
                  onClick={() => remove(index)}
                  aria-label={t.remove(label)}
                  className={cn(tileButton, "text-danger")}
                >
                  <Icon name="trash" size={16} />
                </button>
              </span>
            </li>
          );
        })}
        {images.length < MAX_IMAGES && (
          <li className="flex aspect-square">
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              className="flex size-full flex-col items-center justify-center gap-2 rounded-md border-[1.5px] border-dashed border-line-strong p-3 text-center text-[13px] leading-[18px] font-semibold text-ink transition-colors duration-150 hover:bg-surface"
            >
              <Icon name="upload" size={24} className="text-gold-ink" />
              {t.upload}
              <span className="text-[11px] leading-[14px] font-medium text-ink-muted">
                {t.uploadHint}
              </span>
              <span className="text-[11px] leading-[14px] font-semibold text-ink-muted tabular-nums">
                {t.countHint(images.length, MAX_IMAGES)}
              </span>
            </button>
            <input
              ref={inputRef}
              type="file"
              accept={IMAGE_TYPES.join(",")}
              multiple
              tabIndex={-1}
              aria-hidden="true"
              className="sr-only"
              onChange={onFiles}
            />
          </li>
        )}
      </ul>
      {onSave && unsavedCount > 0 && (
        <div
          data-notice="unsaved-images"
          className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-line bg-gold-soft/40 px-3 py-2"
        >
          <p className="m-0 flex min-w-0 flex-1 items-start gap-1.5 text-body-sm text-ink">
            <Icon name="info" size={16} className="mt-px shrink-0 text-gold-ink" />
            {t.unsavedNotice(unsavedCount)}
          </p>
          <Button type="button" variant="secondary" size="sm" busy={saving} onClick={onSave}>
            <Icon name="check" size={16} />
            {t.saveNow}
          </Button>
        </div>
      )}
      {messages.length > 0 && (
        <div id={errorId} role="alert" className="flex flex-col gap-1">
          {messages.map((message) => (
            <p
              key={message}
              className="m-0 flex items-start gap-1.5 text-body-sm font-semibold text-ink"
            >
              <Icon name="alert-circle" size={16} className="mt-px shrink-0 text-danger" />
              {message}
            </p>
          ))}
        </div>
      )}
      <p aria-live="polite" className="sr-only">
        {announcement}
      </p>
      {fit && productId && fitImage && fitMedia && (
        <RenditionsDialog
          key={`${fit.id}-${fit.round}`}
          open={fit.open}
          onOpenChange={(open) => setFit((current) => (current ? { ...current, open } : null))}
          productId={productId}
          image={fitImage}
          media={fitMedia}
          label={labelOf(fitImage, fitIndex)}
          placeholder={artOf(fitImage)}
          pending={pendingRenditions?.get(fit.id)}
          onApply={(pending) => onRenditionApply?.(fit.id, pending)}
          fitEnabled={scenesOn}
        />
      )}
      {sceneTarget && productId && sceneImage && scenes && (
        <SceneDialog
          key={`${sceneTarget.id}-${sceneTarget.round}`}
          open={sceneTarget.open}
          onOpenChange={(open) =>
            setSceneTarget((current) => (current ? { ...current, open } : null))
          }
          productId={productId}
          image={sceneImage}
          media={media?.get(sceneTarget.id)}
          label={labelOf(sceneImage, sceneIndex)}
          status={scenes.status}
          templates={scenes.templates}
          imageCount={images.length}
          placeholder={artOf(sceneImage)}
          addedJobIds={addedJobIds}
          onAccepted={(entry) => onSceneAccepted?.(entry)}
        />
      )}
    </div>
  );
}
