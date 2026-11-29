import type { AssistantJob, AssistantKeyNote, AssistantSuggestion } from "@/domain/assistant";
import { catalogDataCopy } from "@/domain/copy/catalog";
import { sceneDataCopy } from "@/domain/copy/scenes";
import type { AdminHeroSlide, HeroImageShape, HeroLanguage } from "@/domain/hero-admin";
import {
  HERO_PART_MAX,
  heroTextTargets,
  parseHeroKey,
  type HeroPictureRequest,
  type HeroProductPhoto,
  type HeroTextPart,
} from "@/domain/hero-ai";
import { productDisplayName } from "@/domain/product";
import type { SceneJob, SceneOutcome } from "@/domain/scene";
import { copyFor } from "@/lib/i18n/admin-locale";

import { referenceNow } from "../config";
import type { ActionResult } from "../types";
import { PRODUCTS } from "./catalog";
import { delay } from "./delay";
import { MOCK_HERO_PICTURE, peekMockHeroSlide, putMockHeroPicture } from "./hero-slides";

/**
 * The demo's AI for hero slides (admin contract §2.22), no provider: deterministic jobs kept in memory
 * by a short id for the server's lifetime. A started job is `queued`, the first poll finds it `running`
 * and the second `succeeded`.
 *
 * - Texts: sample texts from the product's name (content, never translated with the admin language);
 *   the Uzbek badge carries an `unsupported_claim` warning, the third English benefit is `skipped`, and
 *   a suggestion equal to the form's value is `unchanged`, as the backend reports them. A product
 *   without a description, ingredients or directions answers `hero_text_no_facts`.
 * - Pictures: the demo's own picture (`/mock/scene-candidate.webp`); a typed scene that mentions a
 *   person fails like `scene_custom_refused`. Using one sets the slide's draft picture.
 */

const TEXT_PREFIX = "mock-hero-text-";
const PICTURE_PREFIX = "mock-hero-picture-";
const PEOPLE = /girl|woman|man\b|qiz|ayol|девушк|женщин|мужчин/i;
/** Polls until a job has finished. */
const POLLS_TO_FINISH = 2;

export const isMockHeroTextJob = (id: string) => id.startsWith(TEXT_PREFIX);
export const isMockHeroPictureJob = (id: string) => id.startsWith(PICTURE_PREFIX);

/* --- Texts --- */

interface TextJob {
  slideId: string;
  productId: string;
  languages: HeroLanguage[];
  keys: string[];
  current: Record<string, string>;
  polls: number;
  outcome: AssistantJob["outcome"];
  applied: string[];
}

const textJobs = new Map<string, TextJob>();
let count = 0;

const TEXTS: Record<HeroLanguage, Record<HeroTextPart, (name: string) => string>> = {
  uz: {
    headline: (name) => `${name}: har kungi parvarish`,
    subtitle: () => "Yengil tekstura, tez so‘riladi va yopishqoqlik qoldirmaydi",
    badge: () => "Dermatolog tavsiyasi",
    benefit1: () => "Terini namlaydi",
    benefit2: () => "Har kuni qo‘llash mumkin",
    benefit3: () => "Yengil tekstura",
  },
  ru: {
    headline: (name) => `${name}: уход на каждый день`,
    subtitle: () => "Лёгкая текстура быстро впитывается и не оставляет липкости",
    badge: () => "Новинка",
    benefit1: () => "Увлажняет кожу",
    benefit2: () => "Подходит для ежедневного ухода",
    benefit3: () => "Лёгкая текстура",
  },
  en: {
    headline: (name) => `${name}: everyday care`,
    subtitle: () => "A light texture that absorbs quickly and leaves no stickiness",
    badge: () => "New",
    benefit1: () => "Hydrates the skin",
    benefit2: () => "Made for daily use",
    benefit3: () => "A light texture",
  },
};
const ICONS = ["droplet", "sun", "feather"] as const;

function suggest(job: TextJob): { suggestions: AssistantSuggestion[]; notes: AssistantKeyNote[] } {
  const product = PRODUCTS.find((row) => row.id === job.productId);
  const name = product ? productDisplayName(product) : "";
  const suggestions: AssistantSuggestion[] = [];
  const notes: AssistantKeyNote[] = [];
  for (const key of job.keys) {
    const parsed = parseHeroKey(key);
    if (!parsed) continue;
    const current = job.current[key] ?? "";
    if (parsed.kind === "text" && parsed.language === "en" && parsed.part === "benefit3") {
      notes.push({ key, kind: "skipped", reason: "The product data says nothing more to add." });
      continue;
    }
    const max = parsed.kind === "icon" ? 24 : HERO_PART_MAX[parsed.part];
    const suggested =
      parsed.kind === "icon"
        ? ICONS[parsed.benefit - 1]!
        : TEXTS[parsed.language][parsed.part](name).slice(0, max);
    if (suggested === current) {
      notes.push({ key, kind: "unchanged", reason: "" });
      continue;
    }
    const claim = parsed.kind === "text" && parsed.language === "uz" && parsed.part === "badge";
    suggestions.push({
      key,
      current,
      suggested,
      warnings: claim ? ["unsupported_claim"] : [],
      origin: "ai",
      checked: !claim,
      maxLength: max,
    });
  }
  return { suggestions, notes };
}

function textJobView(id: string, job: TextJob): AssistantJob {
  const state = job.polls === 0 ? "queued" : job.polls < POLLS_TO_FINISH ? "running" : "succeeded";
  const now = referenceNow().toISOString();
  const answer = state === "succeeded" ? suggest(job) : null;
  return {
    id,
    productId: job.productId,
    mode: "hero",
    languages: job.languages,
    keys: job.keys,
    state,
    outcome: job.outcome,
    result: answer
      ? {
          suggestions: answer.suggestions,
          notes: { keys: answer.notes, dropped: 0, extracted: null },
        }
      : null,
    error: null,
    appliedKeys: job.applied,
    createdAt: now,
    finishedAt: state === "succeeded" ? now : null,
  };
}

export async function startHeroText(input: {
  slideId: string;
  languages: HeroLanguage[];
  parts: HeroTextPart[];
  current: Record<string, string>;
}): Promise<ActionResult<AssistantJob>> {
  await delay(300);
  const slide = peekMockHeroSlide(input.slideId);
  if (!slide) return { ok: false, error: "Slayd topilmadi.", code: "not_found" };
  const product = PRODUCTS.find((row) => row.id === slide.product.id);
  const facts = product
    ? (["shortDescription", "description", "ingredients", "usage"] as const).some((field) =>
        (["uz", "ru", "en"] as const).some((language) => product.texts[language][field].trim()),
      )
    : false;
  if (!facts) {
    return {
      ok: false,
      code: "hero_text_no_facts",
      error:
        "Mahsulotning tavsifi, tarkibi yoki qo‘llash usuli yozilmagan: AI yozadigan ma’lumot yo‘q. Avval mahsulot kartasini to‘ldiring.",
    };
  }
  // The job still running for that product is answered again (200), as the backend does.
  for (const [id, job] of textJobs) {
    if (job.productId === slide.product.id && job.polls < POLLS_TO_FINISH) {
      return { ok: true, data: textJobView(id, job) };
    }
  }
  const id = `${TEXT_PREFIX}${(count += 1)}`;
  const languages = input.languages.length > 0 ? input.languages : undefined;
  const parts = input.parts.length > 0 ? input.parts : undefined;
  const job: TextJob = {
    slideId: input.slideId,
    productId: slide.product.id,
    languages: languages ?? ["uz", "ru", "en"],
    keys: heroTextTargets(languages, parts),
    current: { ...input.current },
    polls: 0,
    outcome: "pending",
    applied: [],
  };
  textJobs.set(id, job);
  return { ok: true, data: textJobView(id, job) };
}

export async function getHeroTextJob(id: string): Promise<AssistantJob | null> {
  const job = textJobs.get(id);
  if (!job) return null;
  job.polls += 1;
  return textJobView(id, job);
}

export async function acceptHeroTextJob(
  id: string,
  keys: ReadonlyArray<string>,
): Promise<ActionResult<AssistantJob>> {
  const m = await copyFor(catalogDataCopy);
  const job = textJobs.get(id);
  if (!job) return { ok: false, error: m.jobNotFound, code: "not_found" };
  if (job.polls < POLLS_TO_FINISH || job.outcome !== "pending") {
    return { ok: false, error: m.jobClosed, code: "assistant_job_not_ready" };
  }
  const suggested = suggest(job).suggestions.map((suggestion) => suggestion.key);
  if (keys.some((key) => !suggested.includes(key))) {
    return { ok: false, error: m.checkFields, fieldErrors: { keys: m.checkFields } };
  }
  job.applied = [...keys];
  job.outcome =
    keys.length === 0 ? "discarded" : keys.length === suggested.length ? "applied" : "partial";
  return { ok: true, data: textJobView(id, job) };
}

/* --- Pictures --- */

interface PictureJob {
  request: HeroPictureRequest;
  layout: string;
  productId: string;
  polls: number;
  outcome: SceneOutcome;
}

const pictureJobs = new Map<string, PictureJob>();

async function pictureJobView(id: string, job: PictureJob): Promise<SceneJob> {
  const m = await copyFor(sceneDataCopy);
  const { request } = job;
  const refused = request.customPrompt !== undefined && PEOPLE.test(request.customPrompt);
  const state =
    job.polls === 0
      ? "queued"
      : job.polls < POLLS_TO_FINISH
        ? "running"
        : refused
          ? "failed"
          : "succeeded";
  const now = referenceNow();
  return {
    id,
    productId: job.productId,
    sourceImageId: request.imageId ?? null,
    kind: "ai_scene",
    template:
      request.customPrompt !== undefined
        ? {
            key: "custom",
            name: m.customName,
            customText: request.customPrompt,
            savedTemplateId: null,
          }
        : {
            key: request.templateId === "5" ? "spa" : "bathroom",
            name: request.templateId === "5" ? m.templates.spa : m.templates.bathroom,
            customText: null,
            savedTemplateId: null,
          },
    state,
    outcome: state === "succeeded" ? job.outcome : "pending",
    result:
      state === "succeeded" && job.outcome === "pending"
        ? {
            url: MOCK_HERO_PICTURE,
            overlayUrl: null,
            productBox: null,
            crops: { portrait: null, square: null },
            generatedInsidePct: 0,
            occludedPct: 0,
          }
        : null,
    error: state === "failed" ? { code: "scene_custom_refused", message: m.customRefused } : null,
    warnings: [],
    acceptedImageId: null,
    banner: null,
    hero: {
      slideId: request.slideId,
      shape: request.shape,
      layout: job.layout,
      imageId: request.imageId ?? null,
    },
    createdAt: now.toISOString(),
    finishedAt: state === "succeeded" || state === "failed" ? now.toISOString() : null,
    expiresAt:
      state === "succeeded" ? new Date(now.getTime() + 72 * 3_600_000).toISOString() : null,
  };
}

/** The photos of the demo product a slide's picture can be made from (its main one first). */
export async function getHeroProductPhotos(productId: string): Promise<HeroProductPhoto[]> {
  await delay(150);
  const product = PRODUCTS.find((row) => row.id === productId);
  if (!product) return [];
  return product.images
    .filter((image) => image.src)
    .map((image, index) => ({ id: image.id, url: image.src!, main: index === 0 }));
}

export async function startHeroPicture(
  request: HeroPictureRequest,
): Promise<ActionResult<SceneJob>> {
  await delay(300);
  const slide = peekMockHeroSlide(request.slideId);
  if (!slide) {
    return { ok: false, error: "Slayd topilmadi.", code: "hero_slide_unavailable" };
  }
  // The picture still being made for that slide and shape is answered again (200).
  for (const [id, job] of pictureJobs) {
    if (
      job.request.slideId === request.slideId &&
      job.request.shape === request.shape &&
      job.polls < POLLS_TO_FINISH
    ) {
      return { ok: true, data: await pictureJobView(id, job) };
    }
  }
  const id = `${PICTURE_PREFIX}${(count += 1)}`;
  const job: PictureJob = {
    request: { ...request },
    layout: slide.draft.layout,
    productId: slide.product.id,
    polls: 0,
    outcome: "pending",
  };
  pictureJobs.set(id, job);
  return { ok: true, data: await pictureJobView(id, job) };
}

export async function getHeroPictureJob(id: string): Promise<SceneJob | null> {
  const job = pictureJobs.get(id);
  if (!job) return null;
  job.polls += 1;
  return pictureJobView(id, job);
}

async function reviewable(id: string): Promise<ActionResult<PictureJob>> {
  const m = await copyFor(sceneDataCopy);
  const job = pictureJobs.get(id);
  if (!job) return { ok: false, error: m.jobNotFound, code: "not_found" };
  const view = await pictureJobView(id, job);
  if (view.state !== "succeeded" || view.outcome !== "pending") {
    return { ok: false, error: m.notReviewable, code: "scene_job_not_ready" };
  }
  return { ok: true, data: job };
}

export async function discardHeroPictureJob(id: string): Promise<ActionResult<SceneJob>> {
  const found = await reviewable(id);
  if (!found.ok) return found;
  found.data.outcome = "discarded";
  return { ok: true, data: await pictureJobView(id, found.data) };
}

/** «Shu rasmni ishlatish»: the slide's draft picture of the job's shape. */
export async function applyHeroPicture(id: string): Promise<ActionResult<AdminHeroSlide>> {
  await delay(300);
  const found = await reviewable(id);
  if (!found.ok) return found;
  const { slideId, shape } = found.data.request;
  const slide = putMockHeroPicture(slideId, shape as HeroImageShape);
  if (!slide) return { ok: false, error: "Slayd topilmadi.", code: "hero_slide_unavailable" };
  found.data.outcome = "accepted";
  return { ok: true, data: slide };
}

/** Test hook: forget every job. */
export function resetHeroAi(): void {
  textJobs.clear();
  pictureJobs.clear();
  count = 0;
}
