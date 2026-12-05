"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect, useId, useMemo, useRef, useState, type FormEvent } from "react";
import {
  Controller,
  useFieldArray,
  useForm,
  useWatch,
  type FieldErrors,
  type Path,
} from "react-hook-form";
import { z } from "zod";

import { Badge } from "@/components/ui/badge";
import { Button, IconButton } from "@/components/ui/button";
import { AlertDialog, AlertDialogCancel, Dialog } from "@/components/ui/dialog";
import { Field, TextArea, TextInput } from "@/components/ui/field";
import { FormDateTimePicker } from "@/components/ui/form-controls";
import { FormErrorSummary } from "@/components/ui/form-errors";
import { Icon } from "@/components/ui/icon";
import { useUnsavedGuard } from "@/components/ui/leave-guard";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { useToast } from "@/components/ui/toast";
import {
  applyHeroPicture,
  removeHeroSlidePicture,
  setHeroSlidePicture,
  transitionHeroSlide,
  updateHeroSlide,
} from "@/data/hero-slides.actions";
import type { ActionFailure, ActionResult } from "@/data/types";
import {
  HERO_BENEFIT_ICONS,
  HERO_LAYOUTS,
  HERO_TONES,
  type HeroBenefitIcon,
  type HeroTone,
} from "@/domain/hero";
import {
  HERO_SHAPE_RATIO,
  HERO_BADGE_MAX,
  HERO_BENEFIT_MAX,
  HERO_BENEFITS_MAX,
  HERO_HEADLINE_MAX,
  HERO_LANGUAGES,
  HERO_SUBTITLE_MAX,
  heroSlideBadges,
  heroSlideChanges,
  heroSlideState,
  heroSlideValues,
  type AdminHeroContent,
  type AdminHeroSlide,
  type HeroImageShape,
  type HeroLanguage,
  type HeroSlideValues,
} from "@/domain/hero-admin";
import type { HeroImage } from "@/domain/hero";
import { BenefitIcon } from "@/features/shop/home/hero/benefit-icon";
import { cn } from "@/lib/cn";
import { fromLocalInput, toLocalInput } from "@/lib/datetime";
import { useRhfReveal } from "@/lib/forms/rhf";
import { useCopy } from "@/lib/i18n/admin-context";
import { useLocalized } from "@/lib/i18n/admin-hooks";
import { localized, type LocalizedOf } from "@/lib/i18n/localized";

import type { SceneTemplate } from "@/domain/scene";

import { ProductPicker } from "../banners/product-picker";
import { forgetSceneJob } from "../products/scenes/use-scene-job";
import { runAction } from "../shared/action-client";
import { useIdempotencyKey } from "../shared/idempotency";
import { AiTextReview } from "./ai-text-review";
import { heroSlidesCopy, type HeroSlidesCopy } from "./copy";
import { LayoutPicker } from "./layout-picker";
import {
  persistSlidePictures,
  type PendingPicture,
  type PendingPictures,
  type PictureActions,
} from "./persist-pictures";
import { PictureField } from "./picture-field";
import { SlidePreview } from "./slide-preview";
import { STATE_TONE } from "./slide-state";
import { heroPictureStoreKey } from "./use-hero-picture-job";
import { useHeroTextAi } from "./use-hero-text-ai";

/** What the AI may do in the editor, from the status reads (`assistant/status/`, `scenes/status/`). */
export interface SlideEditorAi {
  /** The AI assistant is switched on: «AI bilan yozish». */
  texts: boolean;
  /** Scenes and AI scenes are switched on: «AI bilan yaratish». */
  pictures: boolean;
  /** The AI scene templates. */
  templates: ReadonlyArray<SceneTemplate>;
}

/**
 * The editor's own form shape, one schema per admin language: the texts per language, the benefits,
 * and the window as the date-time pickers' `YYYY-MM-DDTHH:MM` values (Tashkent). A draft may be saved
 * half-written, so nothing is required here; `publish` is where the server asks for the picture and
 * the Uzbek headline.
 */
export const slideEditorSchemas = localized(heroSlidesCopy, (t) => {
  const texts = (max: number) =>
    z.object({
      uz: z.string().max(max, t.errors.maxChars(max)),
      ru: z.string().max(max, t.errors.maxChars(max)),
      en: z.string().max(max, t.errors.maxChars(max)),
    });
  return z
    .object({
      productId: z.string().min(1),
      layout: z.enum(HERO_LAYOUTS),
      tone: z.enum(HERO_TONES),
      overlay: z.number().min(0).max(100),
      headline: texts(HERO_HEADLINE_MAX),
      subtitle: texts(HERO_SUBTITLE_MAX),
      badge: texts(HERO_BADGE_MAX),
      benefits: z
        .array(z.object({ icon: z.enum(HERO_BENEFIT_ICONS), text: texts(HERO_BENEFIT_MAX) }))
        .max(HERO_BENEFITS_MAX, t.benefits.full),
      startsAt: z.string(),
      endsAt: z.string(),
    })
    .superRefine((values, ctx) => {
      values.benefits.forEach((benefit, index) => {
        // The server drops a benefit with no Uzbek text: say so instead of losing the translations.
        if (!benefit.text.uz.trim() && (benefit.text.ru.trim() || benefit.text.en.trim())) {
          ctx.addIssue({
            code: "custom",
            path: ["benefits", index, "text", "uz"],
            message: t.benefits.uzRequired,
          });
        }
      });
      const starts = values.startsAt ? fromLocalInput(values.startsAt) : null;
      const ends = values.endsAt ? fromLocalInput(values.endsAt) : null;
      if (values.startsAt && !starts) {
        ctx.addIssue({ code: "custom", path: ["startsAt"], message: t.errors.dateTimeIncomplete });
      }
      if (values.endsAt && !ends) {
        ctx.addIssue({ code: "custom", path: ["endsAt"], message: t.errors.dateTimeIncomplete });
      }
      if (starts && ends && Date.parse(ends) <= Date.parse(starts)) {
        ctx.addIssue({ code: "custom", path: ["endsAt"], message: t.errors.endAfterStart });
      }
    });
});

type FormValues = z.infer<LocalizedOf<typeof slideEditorSchemas>>;

function fromSlide(slide: AdminHeroSlide): FormValues {
  const values = heroSlideValues(slide);
  return {
    productId: values.productId,
    layout: values.layout,
    tone: values.tone,
    overlay: values.overlay,
    headline: values.headline,
    subtitle: values.subtitle,
    badge: values.badge,
    benefits: values.benefits,
    startsAt: toLocalInput(values.startsAt),
    endsAt: toLocalInput(values.endsAt),
  };
}

function toValues(form: FormValues): HeroSlideValues {
  return {
    productId: form.productId,
    layout: form.layout,
    tone: form.tone,
    overlay: form.overlay,
    headline: form.headline,
    subtitle: form.subtitle,
    badge: form.badge,
    benefits: form.benefits,
    startsAt: fromLocalInput(form.startsAt),
    endsAt: fromLocalInput(form.endsAt),
  };
}

/** The server's field paths the form can show next to a field. */
const FORM_PATH =
  /^(?:(?:headline|subtitle|badge)\.(?:uz|ru|en)|benefits(?:\.\d+\.(?:icon|text\.(?:uz|ru|en)))?|startsAt|endsAt|productId|layout|tone|overlay)$/;
/** Refusals that belong to the 5:4 picture. */
const PICTURE_PATHS = new Set(["image", "imageMobile", "crop", "apply"]);
/** The form field name (`data-field`) of each picture's error. */
const PICTURE_FIELD: Record<HeroImageShape, "image" | "imageMobile"> = {
  desktop: "image",
  mobile: "imageMobile",
};
const SHAPES: ReadonlyArray<HeroImageShape> = ["desktop", "mobile"];

/** The summary's label of a field path (`headline.ru` → «Sarlavha (ruscha)»). */
export function slideFieldLabel(copy: HeroSlidesCopy, name: string): string | undefined {
  const t = copy.editor;
  const [head, ...rest] = name.split(".");
  const language = (value: string | undefined) =>
    (HERO_LANGUAGES as ReadonlyArray<string>).includes(value ?? "")
      ? copy.languages.names[value as HeroLanguage]
      : "";
  if (head === "headline" || head === "subtitle" || head === "badge") {
    return copy.texts.field(copy.texts[head], language(rest[0]));
  }
  if (head === "benefits") {
    const index = Number(rest[0]);
    if (!Number.isInteger(index)) return t.sections.benefits;
    return rest[1] === "text"
      ? copy.benefits.text(index + 1, language(rest[2]))
      : copy.benefits.icon(index + 1);
  }
  const labels: Record<string, string> = {
    image: copy.picture.names.desktop,
    imageMobile: copy.picture.names.mobile,
    productId: t.sections.product,
    layout: copy.layout.label,
    tone: copy.tone.label,
    overlay: copy.overlay.label,
    startsAt: t.startsAt,
    endsAt: t.endsAt,
  };
  return labels[name];
}

/** Frees a pending photo's object URL; an AI picture's URL is the server's, so it stays. */
function releasePicture(picture: PendingPicture | undefined) {
  if (picture?.kind === "upload") URL.revokeObjectURL(picture.previewUrl);
}

/** `pictures` with `shape` set to `next`, or taken out when `next` is `null`. */
function pendingWith(
  pictures: PendingPictures,
  shape: HeroImageShape,
  next: PendingPicture | null,
): PendingPictures {
  const rest = { ...pictures };
  delete rest[shape];
  return next ? { ...rest, [shape]: next } : rest;
}

/**
 * What the preview shows for one picture: the pending photo (a local file knows no stored size, so
 * the picture's own ratio stands in for it), nothing for a pending removal, else the stored one.
 */
function previewImage(
  shape: HeroImageShape,
  stored: HeroImage | null,
  pending: PendingPicture | undefined,
): HeroImage | null {
  if (!pending) return stored;
  if (pending.kind === "remove") return null;
  const height = 800;
  return { src: pending.previewUrl, width: Math.round(height * HERO_SHAPE_RATIO[shape]), height };
}

/** `errors` plus the pictures' own errors (they live outside React Hook Form). */
function withPicture<T extends FieldErrors<FormValues>>(
  errors: T,
  messages: Partial<Record<HeroImageShape, string>>,
): T {
  const extra: Record<string, { type: string; message: string }> = {};
  for (const shape of SHAPES) {
    const message = messages[shape];
    if (message) extra[PICTURE_FIELD[shape]] = { type: "server", message };
  }
  return { ...errors, ...extra } as T;
}

type Busy = "save" | "publish" | "unpublish" | "discard" | null;

const sectionClass =
  "flex min-w-0 flex-col gap-4 border-t border-line pt-5 first:border-t-0 first:pt-0";
const sectionTitleClass = "m-0 text-subheading text-ink";
const counterClass = "shrink-0 text-caption font-normal text-ink-muted tabular-nums";

/**
 * The slide editor: the form on the left, the storefront's real slide on the right (stacked on narrow
 * screens, the preview first). «Saqlash» is the only thing that writes: the texts and settings, then
 * the pictures. A picture that is chosen, removed or made by AI waits here as a pending picture
 * (shown in the fields and the preview, counted as unsaved) and reaches the server with «Saqlash»;
 * «E’lon qilish» saves what is unsaved and makes the draft what the website shows. The slide the
 * server answers with is handed to the list (`onSlide`) and never re-seeds the form, so a picture
 * or the page's refresh leaves unsaved text alone.
 */
export function SlideEditor({
  slide,
  onClose,
  onSlide,
  onCloseAutoFocus,
  ai,
}: {
  slide: AdminHeroSlide;
  onClose: () => void;
  onSlide: (slide: AdminHeroSlide) => void;
  /** Where focus goes when what opened the editor is gone (the new-slide dialog). */
  onCloseAutoFocus?: (event: Event) => void;
  ai: SlideEditorAi;
}) {
  // React Hook Form re-registers fields during render; the compiler's
  // memoisation of `register(...)` calls would skip that (see ProductEditor).
  "use no memo";
  const copy = useCopy(heroSlidesCopy);
  const t = copy.editor;
  const schema = useLocalized(slideEditorSchemas);
  const toast = useToast();
  const idBase = useId();
  const formId = `${idBase}-form`;
  const formRef = useRef<HTMLFormElement>(null);
  const saveKey = useIdempotencyKey();
  const actionKey = useIdempotencyKey();
  const [busy, setBusy] = useState<Busy>(null);
  const inFlight = useRef(false);
  const [textLanguage, setTextLanguage] = useState<HeroLanguage>("uz");
  const [pictureErrors, setPictureErrors] = useState<Partial<Record<HeroImageShape, string>>>({});
  const setPictureError = (shape: HeroImageShape, message: string | null) =>
    setPictureErrors((current) => {
      const next = { ...current };
      if (message) next[shape] = message;
      else delete next[shape];
      return next;
    });
  const [formError, setFormError] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<"close" | "discard" | null>(null);
  /** Pictures chosen, removed or made by AI, not yet sent: they go out with «Saqlash». */
  const [pictures, setPictures] = useState<PendingPictures>({});
  /** The AI job per shape that «Saqlash» has just applied (its field forgets the finished job). */
  const [spentJobs, setSpentJobs] = useState<Partial<Record<HeroImageShape, string>>>({});
  const picturesRef = useRef(pictures);
  useEffect(() => {
    picturesRef.current = pictures;
  });
  // Leaving the editor (closed, or left through the page guard) drops what never got saved.
  useEffect(
    () => () => {
      for (const picture of Object.values(picturesRef.current)) releasePicture(picture);
    },
    [],
  );
  const resolver = useMemo(() => zodResolver(schema), [schema]);
  const {
    control,
    register,
    handleSubmit,
    setError,
    reset,
    getValues,
    setValue,
    formState: { errors },
  } = useForm<FormValues>({ resolver, defaultValues: fromSlide(slide), shouldFocusError: false });
  const benefits = useFieldArray({ control, name: "benefits" });
  const watched = useWatch({ control }) as FormValues;
  const errorsUi = useRhfReveal<FormValues>({
    formRef,
    labels: (name) => slideFieldLabel(copy, name),
    errors: withPicture(errors, pictureErrors),
    // A field of another language tab: show that tab first.
    beforeReveal: (target) => {
      const language = target.closest("[data-lang]")?.getAttribute("data-lang");
      if (language) setTextLanguage(language as HeroLanguage);
    },
  });

  // «AI bilan yozish»: the suggestions the person takes go into this form, never into the slide.
  const textAi = useHeroTextAi({
    slideId: slide.id,
    enabled: ai.texts,
    getValues: () => {
      const form = getValues();
      return {
        headline: form.headline,
        subtitle: form.subtitle,
        badge: form.badge,
        benefits: form.benefits,
      };
    },
    setValues: (next) => {
      const options = { shouldDirty: true, shouldValidate: true };
      setValue("headline", next.headline, options);
      setValue("subtitle", next.subtitle, options);
      setValue("badge", next.badge, options);
      benefits.replace(next.benefits);
    },
  });

  // Unsaved = what «Saqlash» would send against the slide as the server has it now. The baseline goes
  // through the same form round trip as the values (the pickers keep minutes, the server seconds).
  const baseline = toValues(fromSlide(slide));
  const formDirty = Object.keys(heroSlideChanges(baseline, toValues(watched))).length > 0;
  const dirty = formDirty || Object.keys(pictures).length > 0;
  const published = slide.status === "published";
  const draft: AdminHeroContent = {
    ...slide.draft,
    layout: watched.layout,
    tone: watched.tone,
    overlay: watched.overlay,
    headline: watched.headline,
    subtitle: watched.subtitle,
    badge: watched.badge,
    benefits: watched.benefits,
    image: previewImage("desktop", slide.draft.image, pictures.desktop),
    imageMobile: previewImage("mobile", slide.draft.imageMobile, pictures.mobile),
  };

  /** A new pending picture for `shape` (or none); the one it replaces gives its photo URL back. */
  const setPicture = (shape: HeroImageShape, next: PendingPicture | null) => {
    releasePicture(pictures[shape]);
    setPictureError(shape, null);
    setPictures((current) => pendingWith(current, shape, next));
  };

  /** Drops every pending picture (a discarded draft, a closed editor). */
  const dropPictures = () => {
    for (const picture of Object.values(pictures)) releasePicture(picture);
    setPictures({});
  };

  /** A picture request; the slide it answers with goes to the list at once, so a later refusal leaves it right. */
  const tracked = <T extends ActionResult<AdminHeroSlide>>(result: T): T => {
    if (result.ok) onSlide(result.data);
    return result;
  };
  const pictureActions: PictureActions = {
    upload: async (id, form, key) =>
      tracked(await runAction((csrf) => setHeroSlidePicture(id, form, key, csrf))),
    remove: async (id, shape, key) =>
      tracked(await runAction((csrf) => removeHeroSlidePicture(id, shape, key, csrf))),
    apply: async (jobId, id, key) =>
      tracked(await runAction((csrf) => applyHeroPicture(jobId, id, key, csrf))),
  };

  /** A refusal → under its field (and in the summary), or the form-level line. */
  const showFailure = (failure: ActionFailure, title: string, pictureShape?: HeroImageShape) => {
    const entries = Object.entries(failure.fieldErrors ?? {});
    const shown: Record<string, { type: string; message: string }> = {};
    const loose: string[] = [];
    for (const [path, message] of entries) {
      if (PICTURE_PATHS.has(path)) {
        // A picture request's refusal (the file goes up as `image` for both shapes) belongs to the
        // picture that failed; for the field PATCH and publish, `image` / `imageMobile` name theirs.
        const target: HeroImageShape =
          pictureShape ?? (path === "imageMobile" ? "mobile" : "desktop");
        setPictureError(target, message);
        shown[PICTURE_FIELD[target]] = { type: "server", message };
      } else if (FORM_PATH.test(path)) {
        setError(path as Path<FormValues>, { type: "server", message });
        shown[path] = { type: "server", message };
      } else if (!loose.includes(message)) {
        loose.push(message);
      }
    }
    // A picture request refused without a field of its own: its message sits under that picture.
    const unplaced = pictureShape && Object.keys(shown).length === 0;
    if (unplaced) {
      setPictureError(pictureShape, failure.error);
      shown[PICTURE_FIELD[pictureShape]] = { type: "server", message: failure.error };
    }
    const message = unplaced
      ? null
      : entries.length === 0
        ? failure.error
        : loose.join(" ") || null;
    setFormError(message);
    if (Object.keys(shown).length > 0) errorsUi.onInvalid(shown as FieldErrors<FormValues>);
    else toast({ tone: "danger", title, description: message ?? failure.error });
  };

  /** Writes what changed, then the pending pictures; the slide as saved, or `null` when refused. */
  const save = async (form: FormValues): Promise<AdminHeroSlide | null> => {
    setFormError(null);
    const patch = heroSlideChanges(baseline, toValues(form));
    let saved = slide;
    if (Object.keys(patch).length > 0) {
      const result = saveKey.settle(
        await runAction((csrf) => updateHeroSlide(slide.id, patch, saveKey.key, csrf)),
      );
      if (!result.ok) {
        showFailure(result, copy.toast.notSaved);
        return null;
      }
      errorsUi.clear();
      onSlide(result.data);
      reset(fromSlide(result.data));
      saved = result.data;
    }
    const finished = new Set<HeroImageShape>();
    const stored = await persistSlidePictures({
      slideId: slide.id,
      pending: pictures,
      actions: pictureActions,
      onDone: (shape) => {
        const done = pictures[shape];
        finished.add(shape);
        releasePicture(done);
        if (done?.kind === "ai") {
          forgetSceneJob(heroPictureStoreKey(slide.id, shape));
          setSpentJobs((current) => ({ ...current, [shape]: done.jobId }));
        }
        setPictures((current) => pendingWith(current, shape, null));
      },
    });
    if (!stored.ok) {
      // The run stops at the first refusal: the first pending picture not yet saved is the one.
      const failed = SHAPES.find((shape) => pictures[shape] && !finished.has(shape));
      showFailure(stored, copy.toast.notSaved, failed);
      return null;
    }
    setPictureErrors({});
    if (stored.data) {
      onSlide(stored.data);
      saved = stored.data;
    }
    return saved;
  };

  const guarded = async (kind: Exclude<Busy, null>, run: () => Promise<void>) => {
    // Synchronous re-entry guard: React Hook Form's submit handler is re-entrant.
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(kind);
    try {
      await run();
    } finally {
      inFlight.current = false;
      setBusy(null);
    }
  };

  const onSubmit = (event: FormEvent<HTMLFormElement>) =>
    handleSubmit(
      (form) =>
        guarded("save", async () => {
          const saved = await save(form);
          if (saved) toast({ tone: "success", title: copy.toast.saved });
        }),
      (fieldErrors) => errorsUi.onInvalid(withPicture(fieldErrors, {})),
    )(event);

  const transition = async (
    action: "publish" | "unpublish" | "discard",
    done: string,
    failed: string,
  ): Promise<AdminHeroSlide | null> => {
    const result = actionKey.settle(
      await runAction((csrf) => transitionHeroSlide(slide.id, action, actionKey.key, csrf)),
    );
    if (!result.ok) {
      showFailure(result, failed);
      return null;
    }
    setPictureErrors({});
    errorsUi.clear();
    onSlide(result.data);
    toast({ tone: "success", title: done });
    return result.data;
  };

  // The page-level guard for the unsaved edits (in-app links, Back, closing the tab); the dialog's
  // own close question stays. Off while any request is in flight. "Save and leave" is «Saqlash».
  const saveAndLeave = () =>
    new Promise<boolean>((resolve) => {
      let settled = false;
      const finish = (ok: boolean) => {
        if (settled) return;
        settled = true;
        resolve(ok);
      };
      handleSubmit(
        async (form) => {
          await guarded("save", async () => {
            const saved = await save(form);
            if (saved) toast({ tone: "success", title: copy.toast.saved });
            finish(Boolean(saved));
          });
          finish(false);
        },
        (fieldErrors) => {
          errorsUi.onInvalid(withPicture(fieldErrors, {}));
          finish(false);
        },
      )().catch(() => finish(false));
    });
  useUnsavedGuard(dirty && busy === null, { onSave: saveAndLeave });

  // «E’lon qilish» publishes the saved draft: what is unsaved is saved first.
  const publish = () =>
    void handleSubmit(
      (form) =>
        guarded("publish", async () => {
          setPictureErrors({});
          if (!(await save(form))) return;
          await transition("publish", copy.toast.published, copy.toast.notPublished);
        }),
      (fieldErrors) => errorsUi.onInvalid(withPicture(fieldErrors, {})),
    )();

  const unpublish = () =>
    void guarded("unpublish", async () => {
      await transition("unpublish", copy.toast.unpublished, copy.toast.failed);
    });

  const discard = () => {
    // The server holds nothing to throw away (the unsaved changes are local, pending pictures
    // included): no request, the editor goes back to the saved draft.
    if (!slide.hasChanges) {
      setFormError(null);
      dropPictures();
      setPictureErrors({});
      errorsUi.clear();
      reset(fromSlide(slide));
      setConfirm(null);
      toast({ tone: "success", title: copy.toast.discarded });
      return;
    }
    void guarded("discard", async () => {
      const result = await transition("discard", copy.toast.discarded, copy.toast.failed);
      if (!result) return;
      setFormError(null);
      dropPictures();
      reset(fromSlide(result));
      setConfirm(null);
    });
  };

  const requestClose = () => {
    if (busy) return;
    if (dirty) setConfirm("close");
    else onClose();
  };

  const languageName = (language: HeroLanguage) => copy.languages.names[language];
  const state = heroSlideState(slide);
  const working = busy !== null;
  const waiting = working ? t.closeBusy : null;
  const benefitsError =
    (errors.benefits as { message?: string } | undefined)?.message ??
    errors.benefits?.root?.message;
  const productChanged = watched.productId !== slide.product.id;
  // Both AI calls read the saved slide: its product's data, and the layout the picture is made for.
  const pictureAi = {
    available: ai.pictures,
    templates: ai.templates,
    blocked:
      productChanged || watched.layout !== slide.draft.layout ? copy.ai.picture.saveFirst : null,
    productId: slide.product.id,
    layout: slide.draft.layout,
  };

  const textField = (
    field: "headline" | "subtitle" | "badge",
    language: HeroLanguage,
    max: number,
    hint: string | undefined,
  ) => {
    const value = watched[field]?.[language] ?? "";
    const label = copy.texts.field(copy.texts[field], languageName(language));
    return (
      <Field
        label={label}
        name={`${field}.${language}`}
        error={errors[field]?.[language]?.message}
        hint={hint}
        aside={<span className={counterClass}>{copy.texts.counter(value.length, max)}</span>}
      >
        {(c) =>
          field === "subtitle" ? (
            <TextArea
              {...c}
              {...register(`${field}.${language}`)}
              lang={language}
              rows={2}
              maxLength={max}
            />
          ) : (
            <TextInput
              {...c}
              {...register(`${field}.${language}`)}
              lang={language}
              autoComplete="off"
              maxLength={max}
            />
          )
        }
      </Field>
    );
  };

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) requestClose();
      }}
      title={t.title}
      description={t.description(slide.product.name)}
      onCloseAutoFocus={onCloseAutoFocus}
      className="top-4 max-h-[calc(100dvh_-_32px)] w-[calc(100%-24px)] max-w-[1360px] sm:w-[calc(100%-48px)]"
      bodyClassName="gap-5 p-4 sm:p-6"
    >
      <div
        className="flex flex-wrap items-center gap-2"
        data-slide-status={state}
        data-slide-id={slide.id}
        data-slide-dirty={dirty ? "" : undefined}
      >
        {heroSlideBadges(slide).map((badge) => (
          <Badge key={badge} tone={STATE_TONE[badge]}>
            {badge === "changes" ? t.hasChanges : copy.state[badge]}
          </Badge>
        ))}
        {dirty ? (
          <Badge tone="gold" dot={false}>
            {t.unsaved}
          </Badge>
        ) : null}
        <span className="min-w-0 basis-full text-body-sm text-ink-muted sm:basis-auto">
          {copy.stateHint[state]}
        </span>
      </div>

      <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.08fr)]">
        <form
          id={formId}
          ref={formRef}
          noValidate
          onSubmit={onSubmit}
          aria-label={t.form}
          className="order-2 flex min-w-0 flex-col gap-5 xl:order-1"
        >
          <FormErrorSummary errors={errorsUi.summary} onSelect={errorsUi.select} />

          <section className={sectionClass} aria-labelledby={`${idBase}-product`}>
            <h3 id={`${idBase}-product`} className={sectionTitleClass}>
              {t.sections.product}
            </h3>
            <div className="flex flex-col gap-2" data-field="productId">
              <Controller
                control={control}
                name="productId"
                render={({ field, fieldState }) => (
                  <>
                    <ProductPicker
                      value={field.value || null}
                      onChange={(product) => {
                        if (product) field.onChange(product.id);
                      }}
                      error={fieldState.error?.message}
                      describedBy={`${idBase}-product-hint`}
                    />
                    {fieldState.error ? (
                      <p className="m-0 flex items-start gap-1.5 text-body-sm font-semibold text-ink">
                        <Icon
                          name="alert-circle"
                          size={16}
                          className="mt-px shrink-0 text-danger"
                        />
                        {fieldState.error.message}
                      </p>
                    ) : null}
                  </>
                )}
              />
              <p id={`${idBase}-product-hint`} className="m-0 text-body-sm text-ink-muted">
                {productChanged
                  ? t.productPending
                  : slide.product.visible
                    ? t.productHint
                    : t.productHidden}
              </p>
            </div>
          </section>

          <section className={sectionClass} aria-labelledby={`${idBase}-look`}>
            <h3 id={`${idBase}-look`} className={sectionTitleClass}>
              {t.sections.look}
            </h3>
            <Controller
              control={control}
              name="layout"
              render={({ field }) => <LayoutPicker value={field.value} onChange={field.onChange} />}
            />
            <div className="flex flex-col gap-2" data-field="tone">
              <span className="text-label text-ink">{copy.tone.label}</span>
              <Controller
                control={control}
                name="tone"
                render={({ field }) => (
                  <SegmentedControl<HeroTone>
                    label={copy.tone.label}
                    value={field.value}
                    className="self-start"
                    onChange={field.onChange}
                    options={HERO_TONES.map((value) => ({
                      value,
                      label: copy.tone.names[value],
                    }))}
                  />
                )}
              />
              <p className="m-0 text-body-sm text-ink-muted">{copy.tone.hint}</p>
            </div>
            <Controller
              control={control}
              name="overlay"
              render={({ field }) => (
                <Field
                  label={copy.overlay.label}
                  name="overlay"
                  hint={copy.overlay.hint}
                  aside={
                    <output className={counterClass}>{copy.overlay.value(field.value)}</output>
                  }
                >
                  {(c) => (
                    <input
                      {...c}
                      ref={field.ref}
                      type="range"
                      min={0}
                      max={100}
                      step={5}
                      value={field.value}
                      aria-valuetext={copy.overlay.value(field.value)}
                      onChange={(event) => field.onChange(Number(event.target.value))}
                      onBlur={field.onBlur}
                      className="h-6 w-full accent-gold-ink"
                    />
                  )}
                </Field>
              )}
            />
          </section>

          <section className={sectionClass} aria-labelledby={`${idBase}-pictures`}>
            <h3 id={`${idBase}-pictures`} className={sectionTitleClass}>
              {t.sections.pictures}
            </h3>
            <PictureField
              slideId={slide.id}
              shape="desktop"
              image={slide.draft.image}
              pending={pictures.desktop}
              onPending={(next) => setPicture("desktop", next)}
              spentJobId={spentJobs.desktop}
              error={pictureErrors.desktop}
              disabled={working}
              onErrorClear={() => setPictureError("desktop", null)}
              ai={pictureAi}
            />
            <PictureField
              slideId={slide.id}
              shape="mobile"
              image={slide.draft.imageMobile}
              error={pictureErrors.mobile}
              onErrorClear={() => setPictureError("mobile", null)}
              pending={pictures.mobile}
              onPending={(next) => setPicture("mobile", next)}
              spentJobId={spentJobs.mobile}
              disabled={working}
              ai={pictureAi}
            />
          </section>

          <section className={sectionClass} aria-labelledby={`${idBase}-texts`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 id={`${idBase}-texts`} className={sectionTitleClass}>
                {t.sections.texts}
              </h3>
              <SegmentedControl<HeroLanguage>
                label={copy.languages.label}
                size="sm"
                value={textLanguage}
                onChange={setTextLanguage}
                options={HERO_LANGUAGES.map((value) => ({ value, label: languageName(value) }))}
              />
            </div>
            <div className="flex flex-col gap-2 rounded-md bg-surface px-3 py-3" data-ai-text="">
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  data-ai-text-start=""
                  busy={textAi.running}
                  disabledReason={
                    !ai.texts ? copy.ai.text.off : productChanged ? copy.ai.text.saveFirst : waiting
                  }
                  onClick={() => textAi.start()}
                >
                  <Icon name="sparkles" size={16} className="text-gold-ink" />
                  {textAi.running ? copy.ai.text.running : copy.ai.text.button}
                </Button>
                {textAi.pending && !textAi.reviewing ? (
                  <Button variant="ghost" size="sm" onClick={textAi.openReview}>
                    {copy.ai.text.open}
                  </Button>
                ) : null}
              </div>
              <p className="m-0 text-caption font-normal text-ink-muted">{copy.ai.text.hint}</p>
              <p
                role="status"
                aria-live="polite"
                className={cn(
                  "m-0 text-caption font-semibold text-ink",
                  !textAi.running && !(textAi.pending && !textAi.reviewing) && "sr-only",
                )}
              >
                {textAi.running
                  ? copy.ai.text.running
                  : textAi.pending && !textAi.reviewing
                    ? copy.ai.text.ready
                    : ""}
              </p>
              {textAi.error && !textAi.reviewing ? (
                <p
                  role="alert"
                  data-ai-text-error=""
                  className="m-0 flex items-start gap-1.5 text-body-sm font-semibold text-ink"
                >
                  <Icon name="alert-circle" size={16} className="mt-px shrink-0 text-danger" />
                  <span>
                    <span className="sr-only">{copy.ai.text.failed}: </span>
                    {textAi.error}
                  </span>
                </p>
              ) : null}
            </div>
            {HERO_LANGUAGES.map((language) => (
              <div
                key={language}
                data-lang={language}
                hidden={language !== textLanguage}
                className={cn("flex-col gap-4", language === textLanguage && "flex")}
              >
                {textField(
                  "headline",
                  language,
                  HERO_HEADLINE_MAX,
                  language === "uz" ? copy.texts.headlineRequired : copy.languages.fallback,
                )}
                {textField(
                  "subtitle",
                  language,
                  HERO_SUBTITLE_MAX,
                  language === "uz" ? undefined : copy.languages.fallback,
                )}
                {textField(
                  "badge",
                  language,
                  HERO_BADGE_MAX,
                  language === "uz" ? copy.texts.badgeHint : copy.languages.fallback,
                )}
              </div>
            ))}

            <div className="flex flex-col gap-3" data-field="benefits">
              <div className="flex flex-col gap-1">
                <h4 className="m-0 text-label text-ink">{t.sections.benefits}</h4>
                <p className="m-0 text-body-sm text-ink-muted">{copy.benefits.hint}</p>
              </div>
              {benefits.fields.length === 0 ? (
                <p className="m-0 text-body-sm text-ink-muted">{copy.benefits.empty}</p>
              ) : null}
              {benefits.fields.map((row, index) => (
                <fieldset
                  key={row.id}
                  data-benefit={index}
                  className="m-0 flex min-w-0 flex-col gap-3 rounded-md border border-line p-3"
                >
                  <legend className="sr-only">{copy.benefits.item(index + 1)}</legend>
                  <div className="flex items-start justify-between gap-2">
                    <Controller
                      control={control}
                      name={`benefits.${index}.icon`}
                      render={({ field }) => (
                        <div
                          role="radiogroup"
                          aria-label={copy.benefits.icon(index + 1)}
                          data-field={`benefits.${index}.icon`}
                          className="flex min-w-0 flex-wrap gap-1"
                        >
                          {HERO_BENEFIT_ICONS.map((icon: HeroBenefitIcon) => (
                            <label
                              key={icon}
                              title={copy.benefits.icons[icon]}
                              className="relative flex size-9 cursor-pointer items-center justify-center rounded-md border border-transparent text-ink-muted transition-colors duration-150 hover:bg-gold-soft hover:text-ink has-[:checked]:border-ink has-[:checked]:bg-gold-soft has-[:checked]:text-ink has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-gold-ink"
                            >
                              <input
                                type="radio"
                                name={`${idBase}-icon-${row.id}`}
                                value={icon}
                                checked={field.value === icon}
                                onChange={() => field.onChange(icon)}
                                aria-label={copy.benefits.icons[icon]}
                                className="sr-only"
                              />
                              <BenefitIcon name={icon} />
                            </label>
                          ))}
                        </div>
                      )}
                    />
                    <IconButton
                      size="sm"
                      aria-label={copy.benefits.remove(index + 1)}
                      onClick={() => benefits.remove(index)}
                      className="shrink-0 hover:text-danger"
                    >
                      <Icon name="trash" size={18} />
                    </IconButton>
                  </div>
                  {HERO_LANGUAGES.map((language) => {
                    const value = watched.benefits?.[index]?.text?.[language] ?? "";
                    return (
                      <div
                        key={language}
                        data-lang={language}
                        hidden={language !== textLanguage}
                        className={cn(language === textLanguage && "block")}
                      >
                        <Field
                          label={copy.benefits.text(index + 1, languageName(language))}
                          name={`benefits.${index}.text.${language}`}
                          error={errors.benefits?.[index]?.text?.[language]?.message}
                          aside={
                            <span className={counterClass}>
                              {copy.texts.counter(value.length, HERO_BENEFIT_MAX)}
                            </span>
                          }
                        >
                          {(c) => (
                            <TextInput
                              {...c}
                              {...register(`benefits.${index}.text.${language}`)}
                              lang={language}
                              autoComplete="off"
                              maxLength={HERO_BENEFIT_MAX}
                            />
                          )}
                        </Field>
                      </div>
                    );
                  })}
                </fieldset>
              ))}
              {benefitsError ? (
                <p
                  role="alert"
                  className="m-0 flex items-start gap-1.5 text-body-sm font-semibold text-ink"
                >
                  <Icon name="alert-circle" size={16} className="mt-px shrink-0 text-danger" />
                  {benefitsError}
                </p>
              ) : null}
              <Button
                variant="dashed"
                size="sm"
                className="self-start"
                disabledReason={benefits.fields.length >= HERO_BENEFITS_MAX && copy.benefits.full}
                onClick={() => {
                  const used = new Set(watched.benefits?.map((benefit) => benefit.icon));
                  benefits.append({
                    icon: HERO_BENEFIT_ICONS.find((icon) => !used.has(icon)) ?? "droplet",
                    text: { uz: "", ru: "", en: "" },
                  });
                }}
              >
                <Icon name="plus" size={16} className="text-gold-ink" />
                {copy.benefits.add}
              </Button>
            </div>
          </section>

          <section className={sectionClass} aria-labelledby={`${idBase}-schedule`}>
            <h3 id={`${idBase}-schedule`} className={sectionTitleClass}>
              {t.sections.schedule}
            </h3>
            <p className="m-0 text-body-sm text-ink-muted">{t.scheduleHint}</p>
            <div className="grid gap-4 sm:grid-cols-2">
              <div data-field="startsAt">
                <Field label={t.startsAt} error={errors.startsAt?.message} hint={t.startsAtHint}>
                  {(c) => <FormDateTimePicker {...c} control={control} name="startsAt" />}
                </Field>
              </div>
              <div data-field="endsAt">
                <Field label={t.endsAt} error={errors.endsAt?.message} hint={t.endsAtHint}>
                  {(c) => <FormDateTimePicker {...c} control={control} name="endsAt" />}
                </Field>
              </div>
            </div>
          </section>

          {formError ? (
            <p
              role="alert"
              className="m-0 flex items-start gap-1.5 text-body-sm font-semibold text-ink"
            >
              <Icon name="alert-circle" size={16} className="mt-px shrink-0 text-danger" />
              {formError}
            </p>
          ) : null}
        </form>

        <div className="order-1 min-w-0 self-start xl:sticky xl:top-0 xl:order-2">
          <SlidePreview slide={slide} draft={draft} />
        </div>
      </div>

      <div
        data-editor-actions=""
        className="z-10 -mx-4 -mb-4 flex flex-wrap items-center justify-end gap-2 border-t border-line bg-surface-raised px-4 py-3 sm:sticky sm:-bottom-6 sm:-mx-6 sm:-mb-6 sm:px-6"
      >
        <Button
          variant="outline"
          disabledReason={waiting}
          onClick={requestClose}
          className="mr-auto"
        >
          {t.close}
        </Button>
        {published ? (
          <>
            <Button
              variant="ghost"
              busy={busy === "unpublish"}
              disabledReason={busy !== "unpublish" && waiting}
              onClick={unpublish}
            >
              {busy === "unpublish" ? t.unpublishing : copy.actions.unpublish}
            </Button>
            <Button
              variant="ghost"
              disabledReason={waiting ?? (!slide.hasChanges && !dirty && t.nothingToDiscard)}
              onClick={() => setConfirm("discard")}
            >
              {copy.actions.discard}
            </Button>
          </>
        ) : null}
        <Button
          type="submit"
          form={formId}
          variant="secondary"
          busy={busy === "save"}
          disabledReason={busy !== "save" && (waiting ?? (!dirty && t.nothingToSave))}
        >
          <Icon name="check" size={18} />
          {busy === "save" ? t.saving : t.save}
        </Button>
        <Button
          busy={busy === "publish"}
          disabledReason={
            busy !== "publish" &&
            (waiting ?? (published && !slide.hasChanges && !dirty && t.nothingToPublish))
          }
          onClick={publish}
        >
          <Icon name="globe" size={18} />
          {busy === "publish"
            ? t.publishing
            : published
              ? copy.actions.publishChanges
              : copy.actions.publish}
        </Button>
      </div>

      {ai.texts ? <AiTextReview ai={textAi} /> : null}

      <AlertDialog
        open={confirm === "discard"}
        onOpenChange={(open) => {
          if (!open && busy !== "discard") setConfirm(null);
        }}
        title={copy.discard.title}
        description={<p className="m-0 text-[14px] leading-5 text-ink">{copy.discard.lead}</p>}
      >
        <div className="mt-1.5 flex flex-wrap justify-end gap-2">
          <AlertDialogCancel asChild>
            <Button
              variant="outline"
              disabledReason={busy === "discard" && copy.discard.cancelBusy}
            >
              {copy.discard.cancel}
            </Button>
          </AlertDialogCancel>
          <Button variant="destructive" busy={busy === "discard"} onClick={discard}>
            {busy === "discard" ? copy.discard.busy : copy.discard.confirm}
          </Button>
        </div>
      </AlertDialog>

      <AlertDialog
        open={confirm === "close"}
        onOpenChange={(open) => {
          if (!open) setConfirm(null);
        }}
        title={copy.close.title}
        description={<p className="m-0 text-[14px] leading-5 text-ink">{copy.close.lead}</p>}
      >
        <div className="mt-1.5 flex flex-wrap justify-end gap-2">
          <AlertDialogCancel asChild>
            <Button variant="outline">{copy.close.stay}</Button>
          </AlertDialogCancel>
          <Button
            variant="destructive"
            onClick={() => {
              setConfirm(null);
              dropPictures();
              onClose();
            }}
          >
            {copy.close.leave}
          </Button>
        </div>
      </AlertDialog>
    </Dialog>
  );
}
