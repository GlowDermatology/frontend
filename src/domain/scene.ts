import type { SceneBannerInfo } from "./banner-image";
import type { Crop, ProductBox, RenditionShape } from "./crop";
import type { JobState } from "./job";

/**
 * Product scenes (admin contract §2.20, backend f39170f): a new background around a saved product
 * photo — a studio template (colours) or an AI scene — or the AI's proposed 4:5 and square crops
 * of the photo (`fit`). The product itself is never redrawn. A job runs on the worker (queued →
 * running → succeeded / failed) and its candidate waits for staff to accept or discard it.
 */

export type SceneKind = "studio" | "ai_scene" | "fit";
export type SceneTemplateKind = Exclude<SceneKind, "fit">;
export type SceneOutcome = "pending" | "accepted" | "discarded" | "expired";

/** `GET scenes/status/`; a failed read is `SCENES_OFF` (every scene action hidden). */
export interface SceneStatus {
  enabled: boolean;
  /** AI templates may be used (studio ones need only `enabled`). */
  aiEnabled: boolean;
  /** Share of the product (%) a hand may hide for an AI scene to fill. */
  maxOccludedPct: number;
}

export const SCENES_OFF: SceneStatus = { enabled: false, aiEnabled: false, maxOccludedPct: 0 };

export interface SceneTemplate {
  id: string;
  key: string;
  kind: SceneTemplateKind;
  /** In the admin language (else Uzbek). */
  name: string;
  /** A studio template's colours (`#rrggbb`) for its swatch; AI templates have none. */
  colours: string[];
  /**
   * The card's 4:5 picture of the scene alone: an AI template's reference, a studio template's
   * background (an older AI template may still show a sample product until it gets a reference).
   */
  previewUrl: string | null;
  /** Every language's name, for the editor. */
  names: { uz: string; ru: string; en: string };
  /** An AI template's scene in the words staff typed (else the English text the AI reads). */
  text: string;
  /** An AI template's reference picture (the scene alone), or `null`. */
  referenceUrl: string | null;
  referenceSource: SceneReferenceSource;
  /** Made in the admin panel (not one of the seeded templates). */
  savedByStaff: boolean;
}

/** Where an AI template's reference came from (`""`: it has none). */
export type SceneReferenceSource = "upload" | "generated" | "";

/** A scene staff typed (`custom_prompt`) instead of picking a template: its job's template key. */
export const CUSTOM_SCENE_KEY = "custom";
/** The longest description staff may type (characters). */
export const CUSTOM_PROMPT_MAX = 400;
/** The shortest one worth sending. */
export const CUSTOM_PROMPT_MIN = 3;
/** A saved template's name, at most (characters). */
export const TEMPLATE_NAME_MAX = 60;

/** The description as the server keeps it: whitespace runs collapsed, trimmed. */
export function normalizeCustomPrompt(text: string): string {
  return text.split(/\s+/).filter(Boolean).join(" ");
}

/** A hero picture job's own facts (`SceneJob.hero`, kind `hero`). */
export interface SceneHeroInfo {
  slideId: string | null;
  shape: "desktop" | "mobile";
  /** The layout the picture was composed for. */
  layout: string;
  /** The product photo it was made from. */
  imageId: string | null;
}

/** What a succeeded job proposes (`SceneJob.result`). */
export interface SceneCandidate {
  /** The new 4:5 image; `null` for `fit` (the source itself is cropped). */
  url: string | null;
  /** The candidate with the parts drawn inside the product washed pink; `null` when none. */
  overlayUrl: string | null;
  productBox: ProductBox | null;
  /** Proposed shapes: of the candidate (scenes) or of the source photo (`fit`). */
  crops: Record<RenditionShape, Crop | null>;
  /** Share (%) of the product the model drew; above 0 staff must confirm they checked it. */
  generatedInsidePct: number;
  occludedPct: number;
}

export interface SceneJob {
  id: string;
  productId: string | null;
  sourceImageId: string | null;
  kind: SceneKind;
  /**
   * The template it was made from; `key` is `custom` for a scene staff typed (`customText`), and
   * `savedTemplateId` is set once that was saved as a template.
   */
  template: {
    key: string;
    name: string;
    customText: string | null;
    savedTemplateId: string | null;
  } | null;
  state: JobState;
  outcome: SceneOutcome;
  result: SceneCandidate | null;
  /** The failure, its message already in the admin language (the server's `Accept-Language`). */
  error: { code: string; message: string } | null;
  /** Codes: `hand_removed`, `product_partly_generated`, `product_floating`, `low_resolution`, … */
  warnings: string[];
  acceptedImageId: string | null;
  /** A banner image job's facts (§2.20.8); absent or `null` for a product photo's job. */
  banner?: SceneBannerInfo | null;
  /** A hero slide picture job's facts (§2.22); absent or `null` for every other job. */
  hero?: SceneHeroInfo | null;
  createdAt: string;
  finishedAt: string | null;
  expiresAt: string | null;
}

/** What starting a job asks for. */
export interface SceneRequest {
  kind: SceneKind;
  /** Required unless `fit` or `customPrompt`. */
  templateId?: string;
  /** `ai_scene` only, instead of a template: the scene in staff's own words (any language). */
  customPrompt?: string;
}

/** The request that made a job (for «Qayta urinish» after a reload), or `null` when unknown. */
export function requestOfJob(
  job: Pick<SceneJob, "kind" | "template">,
  templates: ReadonlyArray<SceneTemplate>,
): SceneRequest | null {
  if (job.kind === "fit") return { kind: "fit" };
  if (job.template?.key === CUSTOM_SCENE_KEY && job.template.customText) {
    return { kind: "ai_scene", customPrompt: job.template.customText };
  }
  const template = templates.find((entry) => entry.key === job.template?.key);
  return template ? { kind: template.kind, templateId: template.id } : null;
}

/**
 * A template save (§2.20.9): written at once (names, visibility, a removed picture), or a job
 * whose worker has the AI check the new text or picture and then saves (`job.template
 * .savedTemplateId` once it succeeded).
 */
export type SceneTemplateSave =
  { template: SceneTemplate; job: null } | { template: null; job: SceneJob };

/** The editor field a failed template save is about (`form`: the dialog's own message). */
export function templateSaveField(code: string): "text" | "reference" | "form" {
  if (code === "scene_custom_refused") return "text";
  if (code.startsWith("template_reference_")) return "reference";
  return "form";
}

export function isSceneJobActive(job: Pick<SceneJob, "state">): boolean {
  return job.state === "queued" || job.state === "running";
}

/** Succeeded, not reviewed yet and with a candidate: accept or discard. */
export function isSceneReviewable(job: Pick<SceneJob, "state" | "outcome" | "result">): boolean {
  return job.state === "succeeded" && job.outcome === "pending" && job.result !== null;
}

/** Part of the product was drawn by the model: accepting needs `acknowledge_generated`. */
export function needsAcknowledge(job: Pick<SceneJob, "result">): boolean {
  return (job.result?.generatedInsidePct ?? 0) > 0;
}

/**
 * Where a dialog stands with its job: `idle` (pick a template), `running`, `review` (a candidate),
 * `failed` (with the server's message), `expired` (the candidate is gone), `closed` (accepted or
 * discarded elsewhere).
 */
export type SceneView = "idle" | "running" | "review" | "failed" | "expired" | "closed";

export function sceneView(job: SceneJob | null, starting = false): SceneView {
  if (starting) return "running";
  if (!job) return "idle";
  if (isSceneJobActive(job)) return "running";
  if (job.state === "failed") return "failed";
  if (job.outcome === "expired") return "expired";
  if (isSceneReviewable(job)) return "review";
  if (job.state === "succeeded" && job.outcome === "pending") return "expired"; // no candidate left
  return "closed";
}

/** What the failure screen suggests for a failure code. */
export type SceneFailureHint = "retake" | "ai_template" | "rewrite" | null;

export function sceneFailureHint(code: string | undefined): SceneFailureHint {
  if (
    code === "scene_product_cut_off" ||
    code === "scene_hand_covers_product" ||
    // The AI scene provider (Bria) paints only the background: a finger's bite cannot be filled.
    code === "scene_occlusion_not_fillable"
  )
    return "retake";
  if (code === "scene_occlusion_needs_ai") return "ai_template";
  // A typed scene that asked for people, hands, text or brands: describe only the setting.
  if (code === "scene_custom_refused") return "rewrite";
  return null;
}

/**
 * Whether a job answers this request: a start answers 200 with the image's job already running,
 * which may be of another kind or template (a `fit` that gets a studio job must not load its
 * crops, which describe the candidate, not the source).
 */
export function jobMatches(
  job: Pick<SceneJob, "kind" | "template">,
  request: SceneRequest,
  templates: ReadonlyArray<SceneTemplate>,
): boolean {
  if (job.kind !== request.kind) return false;
  if (request.kind === "fit") return true;
  if (request.customPrompt !== undefined) {
    return (
      job.template?.key === CUSTOM_SCENE_KEY &&
      job.template.customText === normalizeCustomPrompt(request.customPrompt)
    );
  }
  const key = templates.find((template) => template.id === request.templateId)?.key;
  return key === undefined || job.template?.key === key;
}

/**
 * Whether a job is of the request's family: a scene (studio or AI) for a scene request, a `fit`
 * for a fit. The start answers 200 with the photo's queued or running job whatever its kind: a
 * job of the other family must not be tracked by the dialog that asked (a scene dialog would
 * accept a fit, a fit dialog would wait on a scene).
 */
export function sameSceneFamily(job: Pick<SceneJob, "kind">, request: SceneRequest): boolean {
  return (job.kind === "fit") === (request.kind === "fit");
}

/** The known warning codes (others are shown with a generic note). */
export const SCENE_WARNINGS = [
  "hand_removed",
  "product_partly_generated",
  "product_floating",
  "low_resolution",
  "straightened",
] as const;
export type SceneWarning = (typeof SCENE_WARNINGS)[number];

export function isKnownSceneWarning(code: string): code is SceneWarning {
  return (SCENE_WARNINGS as ReadonlyArray<string>).includes(code);
}
