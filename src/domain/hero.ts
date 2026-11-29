/**
 * The landing's hero carousel: what one slide shows, whatever it was made from (a promotional slide staff
 * published, or a spotlight product when there is none). Three layers, kept apart on purpose:
 *
 * 1. photography (`desktop` 5:4, `mobile` 4:5): a picture with no text in it, or the product's own photo;
 * 2. the visual treatment (`layout`, `tone`, `overlay`): CSS only, from an allowlist;
 * 3. the content: real HTML, with the price, stock and cashback read from the product, never stored.
 */

import type { ShopProductCard } from "./shop";
import type { SpotlightReason } from "./shop-live";

/** Where the content sits and where the picture keeps its product. The CSS knows these names only. */
export const HERO_LAYOUTS = ["editorial_left", "editorial_right", "spotlight", "clinical"] as const;
export type HeroLayout = (typeof HERO_LAYOUTS)[number];

/** `espresso`: a warm dark veil and ivory text; `ivory`: a light veil and dark text. */
export const HERO_TONES = ["espresso", "ivory"] as const;
export type HeroTone = (typeof HERO_TONES)[number];

/** The icons a benefit may carry (`hero/benefit-icon.tsx` draws them). */
export const HERO_BENEFIT_ICONS = [
  "droplet",
  "leaf",
  "shield",
  "sparkles",
  "sun",
  "moon",
  "feather",
  "flask",
  "heart",
  "clock",
  "layers",
  "wind",
] as const;
export type HeroBenefitIcon = (typeof HERO_BENEFIT_ICONS)[number];

export const HERO_BENEFITS_MAX = 3;
export const HERO_OVERLAY_DEFAULT = 70;

/** The pictures' shapes: what the image models make and what the frames show. */
export const HERO_DESKTOP_RATIO = 5 / 4;
export const HERO_MOBILE_RATIO = 4 / 5;

export interface HeroImage {
  src: string;
  width: number;
  height: number;
}

export interface HeroBenefit {
  icon: HeroBenefitIcon;
  text: string;
}

export interface HeroSlide {
  /** Stable across renders: `slide-{id}` or `product-{id}`. */
  key: string;
  product: ShopProductCard;
  layout: HeroLayout;
  tone: HeroTone;
  /** 0–100: how strong the veil behind the text is. */
  overlay: number;
  /** The promotional picture (5:4); `null` = the product's own photo is shown. */
  desktop: HeroImage | null;
  /** Its phone composition (4:5); `null` = the desktop picture, cropped around the product. */
  mobile: HeroImage | null;
  badge: string | null;
  brand: string | null;
  headline: string;
  subtitle: string | null;
  benefits: ReadonlyArray<HeroBenefit>;
}

export function isHeroLayout(value: unknown): value is HeroLayout {
  return (HERO_LAYOUTS as ReadonlyArray<unknown>).includes(value);
}

export function isHeroTone(value: unknown): value is HeroTone {
  return (HERO_TONES as ReadonlyArray<unknown>).includes(value);
}

export function isHeroBenefitIcon(value: unknown): value is HeroBenefitIcon {
  return (HERO_BENEFIT_ICONS as ReadonlyArray<unknown>).includes(value);
}

/** How many slides the carousel shows at most. */
export const HERO_SLIDES_MAX = 8;

export function clampOverlay(value: number): number {
  return Number.isFinite(value)
    ? Math.min(100, Math.max(0, Math.round(value)))
    : HERO_OVERLAY_DEFAULT;
}

/**
 * A product name without its brand in front ("Ducray Keracnyl Serum" → "Keracnyl Serum"): the brand has
 * its own line above the headline. The name stays whole when nothing would be left of it.
 */
export function nameWithoutBrand(name: string, brand: string | null): string {
  const lead = brand?.trim();
  if (!lead) return name;
  if (name.toLocaleLowerCase().startsWith(lead.toLocaleLowerCase())) {
    const rest = name.slice(lead.length).replace(/^[\s·:,–—-]+/, "");
    if (rest.length >= 3) return rest;
  }
  return name;
}

/**
 * A spotlight product as a slide (no promotional slide is published): the product's own photo, its name as
 * the headline, and why it is shown as the badge.
 */
export function spotlightSlide(
  frame: { reason: SpotlightReason | null; product: ShopProductCard },
  labels: { reasons: Record<SpotlightReason, string>; volume: (volume: string) => string },
): HeroSlide {
  const { product } = frame;
  const facts = [
    product.category?.name ?? null,
    product.volume ? labels.volume(product.volume) : null,
  ].filter((fact): fact is string => Boolean(fact));
  return {
    key: `product-${product.id}`,
    product,
    layout: "editorial_left",
    tone: "espresso",
    overlay: 100,
    desktop: null,
    mobile: null,
    badge: frame.reason ? labels.reasons[frame.reason] : null,
    brand: product.brand,
    headline: nameWithoutBrand(product.name, product.brand),
    subtitle: facts.length ? facts.join(" · ") : null,
    benefits: [],
  };
}
