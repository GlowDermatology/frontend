"use client";

import Image from "next/image";
import { useEffect, useId, useState } from "react";

import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Icon } from "@/components/ui/icon";
import { listHeroProductPhotos } from "@/data/hero-slides.actions";
import type { HeroLayout } from "@/domain/hero";
import { HERO_SHAPE_RATIO, type HeroImageShape } from "@/domain/hero-admin";
import type { HeroPictureRequest, HeroProductPhoto } from "@/domain/hero-ai";
import {
  CUSTOM_PROMPT_MAX,
  CUSTOM_PROMPT_MIN,
  CUSTOM_SCENE_KEY,
  normalizeCustomPrompt,
  type SceneTemplate,
} from "@/domain/scene";
import { cn } from "@/lib/cn";
import { useCopy } from "@/lib/i18n/admin-context";

import { bannersCopy } from "../banners/copy";
import { scenesCopy } from "../products/scenes/copy";
import { TemplateCard } from "../scene-templates/template-card";
import { runAction } from "../shared/action-client";
import { heroSlidesCopy } from "./copy";
import type { HeroPictureJobHook } from "./use-hero-picture-job";

type Scene = Pick<HeroPictureRequest, "imageId" | "templateId" | "customPrompt">;

/**
 * «AI bilan yaratish» of a slide's picture (admin contract §2.22 «AI pictures»): pick one of the
 * product's photos (its main one by default) and the scene (an AI template or a typed one), wait,
 * then judge the result at its real shape. The picture is composed for the slide's saved layout, which
 * the dialog names. «Shu rasmni ishlatish» sends nothing: it hands the job to the editor
 * (`onPicked`), which applies it with «Saqlash». The job outlives the dialog (the picture field
 * resumes it), so closing while it runs loses nothing, and a job that was picked is never discarded
 * by this dialog's cancel.
 */
export function AiPictureDialog({
  open,
  onOpenChange,
  shape,
  productId,
  layout,
  templates,
  job: generator,
  pickedJobId = null,
  onPicked,
  onUnpick,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  shape: HeroImageShape;
  /** The slide's saved product: its photos are offered. */
  productId: string;
  /** The slide's saved layout: what the picture is composed for. */
  layout: HeroLayout;
  /** AI templates only. */
  templates: ReadonlyArray<SceneTemplate>;
  job: HeroPictureJobHook;
  /** The job whose picture waits for «Saqlash», if any. */
  pickedJobId?: string | null;
  /** «Shu rasmni ishlatish»: the finished job and its picture, to be applied on «Saqlash». */
  onPicked: (picked: { jobId: string; previewUrl: string }) => void;
  /** The picked job is replaced by a new one («Qayta yaratish»): nothing waits any more. */
  onUnpick?: () => void;
}) {
  const copy = useCopy(heroSlidesCopy);
  const t = copy.ai.picture;
  const g = useCopy(bannersCopy).generator;
  const scenesT = useCopy(scenesCopy);
  const idBase = useId();
  const [photos, setPhotos] = useState<HeroProductPhoto[] | null>(null);
  /** The chosen photo's id; `null` = the product's main one (nothing is sent). */
  const [photoId, setPhotoId] = useState<string | null>(null);
  /** A template's id, or `CUSTOM_SCENE_KEY` for the typed scene below. */
  const [templateId, setTemplateId] = useState<string | null>(null);
  const [customText, setCustomText] = useState("");
  const [request, setRequest] = useState<Scene | null>(null);

  const { job, view } = generator;
  const result = job?.result ?? null;

  // The product's photos, read once the dialog is first opened.
  useEffect(() => {
    if (!open || photos !== null) return;
    let cancelled = false;
    void runAction((csrf) => listHeroProductPhotos(productId, csrf)).then((answer) => {
      if (!cancelled) setPhotos(answer.ok ? answer.data : []);
    });
    return () => {
      cancelled = true;
    };
  }, [open, photos, productId]);

  const custom = templateId === CUSTOM_SCENE_KEY;
  const customReady = normalizeCustomPrompt(customText).length >= CUSTOM_PROMPT_MIN;
  const main = photos?.find((photo) => photo.main) ?? null;
  const chosenPhoto = photoId ?? main?.id ?? null;
  const picked: Scene | null = custom
    ? customReady
      ? { customPrompt: normalizeCustomPrompt(customText) }
      : null
    : templateId
      ? { templateId }
      : null;
  const notReady = picked ? null : custom ? scenesT.custom.tooShort : scenesT.pickTemplate;

  const start = async (scene: Scene) => {
    setRequest(scene);
    await generator.start(scene);
  };

  /** What was asked: this dialog's request, or (a job resumed with the editor) the job's own. */
  const asked = (): Scene | null => {
    if (request) return request;
    if (!job?.hero) return null;
    const imageId = job.hero.imageId ?? undefined;
    if (job.template?.key === CUSTOM_SCENE_KEY && job.template.customText) {
      return { imageId, customPrompt: job.template.customText };
    }
    const template = templates.find((entry) => entry.key === job.template?.key);
    return template ? { imageId, templateId: template.id } : null;
  };

  const again = async () => {
    const repeat = asked();
    if (pickedJobId && pickedJobId === job?.id) onUnpick?.();
    await generator.discard();
    if (repeat) await start(repeat);
  };

  const cancel = async () => {
    // A picked picture waits for «Saqlash»: its job must stay.
    if (view === "review" && !(pickedJobId && pickedJobId === job?.id)) await generator.discard();
    onOpenChange(false);
  };

  const use = () => {
    if (!job || !result?.url) return;
    onPicked({ jobId: job.id, previewUrl: result.url });
    onOpenChange(false);
  };

  const errorCode = job?.error?.code ?? generator.error?.code;
  const working = generator.busy !== null;

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!working) onOpenChange(next);
      }}
      title={t.title[shape]}
      description={t.lead}
      className="top-6 max-h-[calc(100dvh_-_48px)] w-[calc(100%-24px)] max-w-[820px] sm:w-[calc(100%-48px)]"
    >
      <div
        data-hero-picture-view={view}
        data-hero-picture-job={job?.id}
        className="flex flex-col gap-5"
      >
        {view === "idle" && (
          <>
            <p className="m-0 flex items-start gap-2 rounded-md bg-gold-soft px-3 py-2.5 text-body-sm text-ink">
              <Icon name="info" size={16} className="mt-0.5 shrink-0 text-gold-ink" />
              <span data-layout-note="">{t.layoutNote(copy.layout.names[layout])}</span>
            </p>

            <section className="flex flex-col gap-2">
              <span className="flex flex-col gap-0.5">
                <span id={`${idBase}-photos`} className="text-label font-semibold text-ink">
                  {t.photo}
                </span>
                <span className="text-caption text-ink-muted">{t.photoHint}</span>
              </span>
              {photos === null ? (
                <p role="status" className="m-0 text-body-sm text-ink-muted">
                  {t.photosLoading}
                </p>
              ) : photos.length === 0 ? (
                <p className="m-0 text-body-sm text-ink-muted">{t.photosNone}</p>
              ) : (
                <div
                  role="radiogroup"
                  aria-labelledby={`${idBase}-photos`}
                  className="flex flex-wrap gap-2"
                >
                  {photos.map((photo, index) => {
                    const checked = photo.id === chosenPhoto;
                    return (
                      <button
                        key={photo.id}
                        type="button"
                        role="radio"
                        aria-checked={checked}
                        aria-label={
                          photo.main
                            ? `${t.photoOption(index + 1)} · ${t.photoMain}`
                            : t.photoOption(index + 1)
                        }
                        data-hero-photo={photo.id}
                        onClick={() => setPhotoId(photo.id)}
                        className={cn(
                          "relative size-[76px] overflow-hidden rounded-md border bg-surface transition-colors",
                          checked
                            ? "border-gold-ink ring-2 ring-gold-ink"
                            : "border-line hover:border-gold",
                        )}
                      >
                        <Image src={photo.url} alt="" fill sizes="76px" className="object-cover" />
                        {photo.main ? (
                          <span className="absolute inset-x-0 bottom-0 bg-surface-raised/90 px-1 py-0.5 text-center text-[11px] leading-4 font-semibold text-ink">
                            {t.photoMain}
                          </span>
                        ) : null}
                      </button>
                    );
                  })}
                </div>
              )}
            </section>

            <section className="flex flex-col gap-2">
              <span id={`${idBase}-templates`} className="text-label font-semibold text-ink">
                {g.scene}
              </span>
              <div
                role="radiogroup"
                aria-labelledby={`${idBase}-templates`}
                className="grid grid-cols-[repeat(auto-fill,minmax(132px,1fr))] gap-2.5"
              >
                {templates.map((template) => (
                  <TemplateCard
                    key={template.id}
                    template={template}
                    checked={template.id === templateId}
                    onSelect={() => setTemplateId(template.id)}
                  />
                ))}
                <button
                  type="button"
                  role="radio"
                  aria-checked={custom}
                  data-template={CUSTOM_SCENE_KEY}
                  onClick={() => setTemplateId(CUSTOM_SCENE_KEY)}
                  className={cn(
                    "flex flex-col items-stretch gap-2 rounded-md border border-dashed p-2 text-left text-label text-ink transition-colors",
                    custom
                      ? "border-gold-ink bg-gold-soft ring-1 ring-gold-ink"
                      : "border-line hover:border-gold",
                  )}
                >
                  <span
                    aria-hidden="true"
                    className="flex aspect-[4/5] items-center justify-center rounded-sm border border-dashed border-line bg-surface"
                  >
                    <Icon name="pencil" size={22} className="text-gold-ink" />
                  </span>
                  <span className="flex flex-col">
                    {scenesT.custom.card}
                    <span className="text-caption font-normal text-ink-muted">
                      {scenesT.custom.cardLead}
                    </span>
                  </span>
                </button>
              </div>
              {templates.length === 0 && (
                <p className="m-0 text-body-sm text-ink-muted">{g.noTemplates}</p>
              )}
              {custom && (
                <div className="flex flex-col gap-1.5" data-custom-scene="">
                  <label htmlFor={`${idBase}-custom`} className="text-label font-semibold text-ink">
                    {scenesT.custom.label}
                  </label>
                  <textarea
                    id={`${idBase}-custom`}
                    value={customText}
                    maxLength={CUSTOM_PROMPT_MAX}
                    rows={3}
                    onChange={(event) => setCustomText(event.target.value)}
                    placeholder={scenesT.custom.placeholder}
                    aria-describedby={`${idBase}-custom-help`}
                    className="min-h-[84px] w-full resize-y rounded-md border border-line bg-surface px-3 py-2 text-body-sm text-ink placeholder:text-ink-muted focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-gold-ink"
                  />
                  <p
                    id={`${idBase}-custom-help`}
                    className="m-0 flex justify-between gap-3 text-caption text-ink-muted"
                  >
                    <span>{scenesT.custom.help}</span>
                    <span className="shrink-0 tabular-nums">
                      {scenesT.custom.count(customText.length, CUSTOM_PROMPT_MAX)}
                    </span>
                  </p>
                </div>
              )}
            </section>

            {generator.error && (
              <p
                role="alert"
                className="m-0 rounded-md bg-danger-soft px-3 py-2.5 text-body-sm text-ink"
              >
                {generator.error.fieldErrors?.imageId ??
                  generator.error.fieldErrors?.customPrompt ??
                  generator.error.fieldErrors?.templateId ??
                  generator.error.message}
              </p>
            )}
            <div className="flex flex-wrap items-center justify-end gap-2 border-t border-line pt-4">
              <span className="mr-auto text-caption text-ink-muted">{g.duration}</span>
              <Button variant="ghost" onClick={() => onOpenChange(false)}>
                {g.discard}
              </Button>
              <Button
                disabledReason={notReady}
                onClick={() =>
                  picked &&
                  void start({
                    ...picked,
                    // The main photo is the server's default: only another choice is sent.
                    ...(photoId && photoId !== main?.id ? { imageId: photoId } : {}),
                  })
                }
              >
                <Icon name="sparkles" size={18} />
                {g.generate}
              </Button>
            </div>
          </>
        )}

        {view === "running" && (
          <>
            <div role="status" className="flex flex-col items-center gap-3 py-10 text-center">
              <span
                aria-hidden="true"
                className="size-9 animate-spin rounded-full border-[3px] border-gold-ink border-t-transparent motion-reduce:animate-none"
              />
              <p className="m-0 text-label font-semibold text-ink">{t.running}</p>
              <p className="m-0 max-w-[440px] text-body-sm text-ink-muted">{t.runningLead}</p>
            </div>
            <div className="flex justify-end border-t border-line pt-4">
              <Button variant="ghost" onClick={() => onOpenChange(false)}>
                {g.close}
              </Button>
            </div>
          </>
        )}

        {view === "review" && job && result?.url && (
          <>
            <p className="m-0 text-label font-semibold text-ink">{t.reviewTitle}</p>
            <figure className="m-0 flex flex-col items-center gap-3">
              <span
                data-hero-picture-result={shape}
                style={{ aspectRatio: String(HERO_SHAPE_RATIO[shape]) }}
                className={cn(
                  "relative block w-full overflow-hidden rounded-md border border-line bg-image-well",
                  shape === "desktop" ? "max-w-[560px]" : "max-w-[300px]",
                )}
              >
                <Image
                  src={result.url}
                  alt={t.resultAlt[shape]}
                  fill
                  sizes="560px"
                  className="object-cover"
                />
              </span>
              <figcaption className="flex max-w-[620px] items-start gap-1.5 text-body-sm text-ink">
                <Icon name="shield-check" size={16} className="mt-0.5 shrink-0 text-gold-ink" />
                {t.reviewNote}
              </figcaption>
            </figure>
            {generator.error && (
              <p
                role="alert"
                className="m-0 rounded-md bg-danger-soft px-3 py-2.5 text-body-sm text-ink"
              >
                {generator.error.message}
              </p>
            )}
            <div className="flex flex-wrap justify-end gap-2 border-t border-line pt-4">
              <Button
                variant="ghost"
                busy={generator.busy === "discard"}
                onClick={() => void cancel()}
              >
                {g.discard}
              </Button>
              <Button
                variant="outline"
                disabledReason={working && g.discard}
                onClick={() => void again()}
              >
                <Icon name="refresh" size={16} />
                {g.again}
              </Button>
              <Button
                disabledReason={
                  (generator.busy === "discard" && g.discard) || (!result?.url && t.expiredLead)
                }
                onClick={use}
              >
                <Icon name="check" size={18} />
                {g.use}
              </Button>
            </div>
          </>
        )}

        {(view === "failed" || view === "expired" || view === "closed") && (
          <>
            <div
              role="alert"
              className="flex flex-col gap-1.5 rounded-md bg-danger-soft px-3.5 py-3"
            >
              <p className="m-0 text-label font-semibold text-ink">
                {view === "failed" ? g.failedTitle : g.expiredTitle}
              </p>
              <p className="m-0 text-body-sm text-ink">
                {view === "failed"
                  ? job?.error?.message || generator.error?.message
                  : t.expiredLead}
              </p>
              {errorCode === "scene_custom_refused" && (
                <p className="m-0 text-body-sm text-ink">{g.rewrite}</p>
              )}
            </div>
            <div className="flex flex-wrap justify-end gap-2 border-t border-line pt-4">
              <Button variant="ghost" onClick={() => onOpenChange(false)}>
                {g.close}
              </Button>
              <Button
                variant="outline"
                onClick={() => {
                  const typed = job?.template?.customText;
                  generator.reset();
                  if (errorCode === "scene_custom_refused") {
                    setTemplateId(CUSTOM_SCENE_KEY);
                    if (typed) setCustomText(typed);
                  }
                }}
              >
                {g.back}
              </Button>
              {asked() && errorCode !== "scene_custom_refused" && view === "failed" && (
                <Button
                  onClick={() => {
                    const repeat = asked();
                    generator.reset();
                    if (repeat) void start(repeat);
                  }}
                >
                  <Icon name="refresh" size={16} />
                  {g.retry}
                </Button>
              )}
            </div>
          </>
        )}
      </div>
    </Dialog>
  );
}
