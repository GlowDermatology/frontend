import {
  clampOverlay,
  isHeroBenefitIcon,
  isHeroLayout,
  isHeroTone,
  type HeroSlide,
} from "@/domain/hero";
import { HERO_LANGUAGES, type HeroLanguage } from "@/domain/hero-admin";

/**
 * The messages between the slide editor and its preview frame (`/admin/home/slides/preview`, an
 * `<iframe>` of the same origin). Both sides accept a message only from their own origin and from the
 * window they expect; anything else, and anything that is not one of these shapes, is ignored.
 *
 * - frame → editor `ready`: the frame listens; the editor answers with the state.
 * - editor → frame `state`: the slide to draw, the storefront language, the frame's shape and the theme.
 *   The price block is built inside the frame from the slide's product (`slidePrice`): it holds markup,
 *   which a message cannot carry.
 * - frame → editor `size`: the drawn height (a phone slide is as tall as its content).
 */

export const HERO_PREVIEW_PATH = "/admin/home/slides/preview";

export const PREVIEW_THEMES = ["light", "dark"] as const;
export type PreviewTheme = (typeof PREVIEW_THEMES)[number];

export interface PreviewState {
  type: "gd-hero-preview:state";
  slide: HeroSlide;
  locale: HeroLanguage;
  /** `--gd-hero-aspect` of the frame (`"5 / 4"`); `null` = the storefront's default (3:2, phones: none). */
  aspect: string | null;
  theme: PreviewTheme;
  /** The storefront's page gutter around the slide (a phone shows the page, not the slide alone). */
  gutter: boolean;
}

export type PreviewReport =
  { type: "gd-hero-preview:ready" } | { type: "gd-hero-preview:size"; height: number };

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

const optionalText = (value: unknown) => value === null || typeof value === "string";

function isPicture(value: unknown): boolean {
  return (
    value === null ||
    (isRecord(value) &&
      typeof value.src === "string" &&
      typeof value.width === "number" &&
      typeof value.height === "number")
  );
}

/** A `state` message the frame may draw: every field it reads has the shape it expects. */
export function isPreviewState(data: unknown): data is PreviewState {
  if (!isRecord(data) || data.type !== "gd-hero-preview:state") return false;
  const { slide } = data;
  if (!isRecord(slide) || !isRecord(slide.product)) return false;
  const { product } = slide;
  return (
    (HERO_LANGUAGES as ReadonlyArray<unknown>).includes(data.locale) &&
    (PREVIEW_THEMES as ReadonlyArray<unknown>).includes(data.theme) &&
    (data.aspect === null ||
      (typeof data.aspect === "string" && /^\d+ \/ \d+$/.test(data.aspect))) &&
    typeof data.gutter === "boolean" &&
    isHeroLayout(slide.layout) &&
    isHeroTone(slide.tone) &&
    typeof slide.overlay === "number" &&
    clampOverlay(slide.overlay) === slide.overlay &&
    typeof slide.headline === "string" &&
    optionalText(slide.subtitle) &&
    optionalText(slide.badge) &&
    optionalText(slide.brand) &&
    isPicture(slide.desktop) &&
    isPicture(slide.mobile) &&
    Array.isArray(slide.benefits) &&
    slide.benefits.every(
      (benefit) =>
        isRecord(benefit) && isHeroBenefitIcon(benefit.icon) && typeof benefit.text === "string",
    ) &&
    typeof product.id === "number" &&
    typeof product.name === "string" &&
    typeof product.price === "number" &&
    typeof product.available === "number" &&
    isRecord(product.renditions)
  );
}

export function isPreviewReport(data: unknown): data is PreviewReport {
  if (!isRecord(data)) return false;
  if (data.type === "gd-hero-preview:ready") return true;
  return (
    data.type === "gd-hero-preview:size" &&
    typeof data.height === "number" &&
    Number.isFinite(data.height) &&
    data.height >= 0
  );
}
