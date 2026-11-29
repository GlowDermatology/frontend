/**
 * Hero slides as the admin panel edits them (admin contract §2.22, «Bosh sahifa» → «Karusel»). A slide
 * is for one product and keeps two copies of its content: `draft` (what staff edit) and `live` (what the
 * website shows; `null` until the first publish). The dates, the order and the product belong to the
 * slide itself. Pure and framework-free: the editor, the preview, the mock source and the mappers share
 * these types and rules.
 */

import { clampCrop, cropZoom, largestCropWidth, zoomCrop, type Crop, type ImageSize } from "./crop";
import {
  HERO_BENEFITS_MAX,
  HERO_DESKTOP_RATIO,
  HERO_MOBILE_RATIO,
  type HeroBenefitIcon,
  type HeroImage,
  type HeroLayout,
  type HeroSlide,
  type HeroTone,
} from "./hero";
import { NO_RENDITIONS, type ShopProductCard } from "./shop";

export const HERO_SLIDE_STATUSES = ["draft", "published", "archived"] as const;
export type HeroSlideStatus = (typeof HERO_SLIDE_STATUSES)[number];

/** Why a published slide is not on the landing now. */
export const HERO_SLIDE_ISSUES = ["scheduled", "ended", "product_hidden"] as const;
export type HeroSlideIssue = (typeof HERO_SLIDE_ISSUES)[number];

export const HERO_IMAGE_SHAPES = ["desktop", "mobile"] as const;
export type HeroImageShape = (typeof HERO_IMAGE_SHAPES)[number];

/** What `POST hero-slides/{id}/{action}/` takes. */
export const HERO_SLIDE_ACTIONS = [
  "publish",
  "unpublish",
  "discard",
  "archive",
  "restore",
] as const;
export type HeroSlideAction = (typeof HERO_SLIDE_ACTIONS)[number];

export const HERO_LANGUAGES = ["uz", "ru", "en"] as const;
export type HeroLanguage = (typeof HERO_LANGUAGES)[number];
export type HeroTexts = Record<HeroLanguage, string>;

/** The longest texts the server stores. */
export const HERO_HEADLINE_MAX = 60;
export const HERO_SUBTITLE_MAX = 120;
export const HERO_BADGE_MAX = 24;
export const HERO_BENEFIT_MAX = 48;
export { HERO_BENEFITS_MAX };

/** A picture may weigh this much (5 MiB), in any of `HERO_IMAGE_TYPES`. */
export const HERO_IMAGE_MAX_BYTES = 5 * 1024 * 1024;

/** Width / height of each picture, and the narrowest crop of the photo the server keeps (px). */
export const HERO_SHAPE_RATIO: Record<HeroImageShape, number> = {
  desktop: HERO_DESKTOP_RATIO,
  mobile: HERO_MOBILE_RATIO,
};
export const HERO_CROP_MIN_WIDTH: Record<HeroImageShape, number> = { desktop: 1000, mobile: 640 };

export interface AdminHeroBenefit {
  icon: HeroBenefitIcon;
  text: HeroTexts;
}

/** One copy of a slide's content (the draft or the live one). */
export interface AdminHeroContent {
  /** The 5:4 picture (computers and tablets); `null` = none yet. */
  image: HeroImage | null;
  /** The optional 4:5 picture for phones. */
  imageMobile: HeroImage | null;
  layout: HeroLayout;
  tone: HeroTone;
  /** 0–100. */
  overlay: number;
  headline: HeroTexts;
  subtitle: HeroTexts;
  badge: HeroTexts;
  benefits: AdminHeroBenefit[];
}

export interface AdminHeroProduct {
  id: string;
  /** The Uzbek name. */
  name: string;
  price: number;
  imageUrl: string | null;
  /** Customers can see the product now. */
  visible: boolean;
  /** The product as customers see it now (the preview's price and stock); `null` when they cannot. */
  card: ShopProductCard | null;
}

export interface AdminHeroSlide {
  id: string;
  status: HeroSlideStatus;
  position: number;
  startsAt: string | null;
  endsAt: string | null;
  publishedAt: string | null;
  updatedAt: string;
  createdBy: string | null;
  updatedBy: string | null;
  product: AdminHeroProduct;
  draft: AdminHeroContent;
  live: AdminHeroContent | null;
  /** The draft differs from what the website shows. */
  hasChanges: boolean;
  /** On the landing now. */
  showing: boolean;
  issue: HeroSlideIssue | null;
}

export const EMPTY_HERO_TEXTS: HeroTexts = { uz: "", ru: "", en: "" };

/** What a new slide starts with. */
export function emptyHeroContent(layout: HeroLayout, tone: HeroTone): AdminHeroContent {
  return {
    image: null,
    imageMobile: null,
    layout,
    tone,
    overlay: 70,
    headline: { ...EMPTY_HERO_TEXTS },
    subtitle: { ...EMPTY_HERO_TEXTS },
    badge: { ...EMPTY_HERO_TEXTS },
    benefits: [],
  };
}

/** The one state a list row shows, most telling first. */
export type HeroSlideState =
  "archived" | "draft" | "product_hidden" | "scheduled" | "ended" | "changes" | "published";

export function heroSlideState(
  slide: Pick<AdminHeroSlide, "status" | "issue" | "hasChanges">,
): HeroSlideState {
  if (slide.status === "archived") return "archived";
  if (slide.status === "draft") return "draft";
  if (slide.issue) return slide.issue;
  return slide.hasChanges ? "changes" : "published";
}

/** What `publish` would refuse a draft for (the server checks the same): the fields' names. */
export function heroPublishProblems(content: AdminHeroContent): Array<"image" | "headline.uz"> {
  const problems: Array<"image" | "headline.uz"> = [];
  if (!content.image) problems.push("image");
  if (!content.headline.uz.trim()) problems.push("headline.uz");
  return problems;
}

/** A text in `locale`, falling back to Uzbek as the website does. */
export function heroText(texts: HeroTexts, locale: HeroLanguage): string {
  return (texts[locale] || texts.uz || "").trim();
}

/** A product customers cannot see has no card: the preview draws this stand-in (name, price, photo). */
export function standInCard(product: AdminHeroProduct): ShopProductCard {
  const numeric = Number(product.id);
  return {
    id: Number.isFinite(numeric) ? numeric : 0,
    segment: product.id,
    hasSlug: false,
    name: product.name,
    volume: "",
    price: Math.max(0, Math.trunc(product.price)),
    promo: false,
    category: null,
    image: product.imageUrl,
    imageThumb: product.imageUrl,
    imageMedium: product.imageUrl,
    imageUrl: product.imageUrl,
    renditions: NO_RENDITIONS,
    available: 0,
    inStock: false,
    brand: null,
    sku: null,
    contentLanguage: null,
    oldPrice: null,
    updatedAt: null,
  };
}

/**
 * The storefront's slide for one copy of the content in one language: exactly what `HeroSlideView`
 * draws on the landing. Texts fall back to Uzbek; a benefit without a text is left out, as the website
 * leaves it out.
 */
export function previewSlide(
  slide: Pick<AdminHeroSlide, "id" | "product">,
  content: AdminHeroContent,
  locale: HeroLanguage,
): HeroSlide {
  const product = slide.product.card ?? standInCard(slide.product);
  const benefits = content.benefits
    .map((benefit) => ({ icon: benefit.icon, text: heroText(benefit.text, locale) }))
    .filter((benefit) => benefit.text)
    .slice(0, HERO_BENEFITS_MAX);
  return {
    key: `slide-${slide.id}`,
    product,
    layout: content.layout,
    tone: content.tone,
    overlay: content.overlay,
    desktop: content.image,
    mobile: content.imageMobile,
    badge: heroText(content.badge, locale) || null,
    brand: product.brand,
    headline: heroText(content.headline, locale),
    subtitle: heroText(content.subtitle, locale) || null,
    benefits,
  };
}

/** Whether a photo of `size` is large enough for `shape` at all. */
export function heroPhotoFits(shape: HeroImageShape, size: ImageSize): boolean {
  return largestCropWidth(HERO_SHAPE_RATIO[shape], size) >= HERO_CROP_MIN_WIDTH[shape];
}

/**
 * `crop` made one the server stores for `shape`: its exact ratio, inside the photo, and never closer
 * than the narrowest crop the server keeps (`crop_too_small` otherwise). The shared cropper allows
 * closer crops (its floor is the product renditions'), so the hero editor passes every change here.
 */
export function heroCrop(shape: HeroImageShape, crop: Crop, size: ImageSize): Crop {
  const ratio = HERO_SHAPE_RATIO[shape];
  const valid = clampCrop(ratio, crop, size);
  // A pixel over the floor, so rounding the shares to 5 decimals never drops under it.
  const closest = largestCropWidth(ratio, size) / (HERO_CROP_MIN_WIDTH[shape] + 1);
  if (closest <= 1) return zoomCrop(ratio, valid, 1, size);
  return cropZoom(ratio, valid, size) > closest ? zoomCrop(ratio, valid, closest, size) : valid;
}

/** What «Saqlash» may change: the draft's looks and texts, and the slide's own product and dates. */
export interface HeroSlideValues {
  layout: HeroLayout;
  tone: HeroTone;
  overlay: number;
  headline: HeroTexts;
  subtitle: HeroTexts;
  badge: HeroTexts;
  benefits: AdminHeroBenefit[];
  productId: string;
  /** ISO instants; `null` = no bound. */
  startsAt: string | null;
  endsAt: string | null;
}

/** The body of a save: only what differs (text leaves are merged, `benefits` replaces the list). */
export interface HeroSlidePatch {
  layout?: HeroLayout;
  tone?: HeroTone;
  overlay?: number;
  headline?: Partial<HeroTexts>;
  subtitle?: Partial<HeroTexts>;
  badge?: Partial<HeroTexts>;
  benefits?: AdminHeroBenefit[];
  productId?: string;
  startsAt?: string | null;
  endsAt?: string | null;
}

export function heroSlideValues(slide: AdminHeroSlide): HeroSlideValues {
  const { draft } = slide;
  return {
    layout: draft.layout,
    tone: draft.tone,
    overlay: draft.overlay,
    headline: { ...draft.headline },
    subtitle: { ...draft.subtitle },
    badge: { ...draft.badge },
    benefits: draft.benefits.map((benefit) => ({ icon: benefit.icon, text: { ...benefit.text } })),
    productId: slide.product.id,
    startsAt: slide.startsAt,
    endsAt: slide.endsAt,
  };
}

function changedTexts(before: HeroTexts, after: HeroTexts): Partial<HeroTexts> | null {
  const changed: Partial<HeroTexts> = {};
  for (const language of HERO_LANGUAGES) {
    if (before[language].trim() !== after[language].trim()) {
      changed[language] = after[language].trim();
    }
  }
  return Object.keys(changed).length > 0 ? changed : null;
}

/** Benefits as the server keeps them: trimmed, and one without an Uzbek text is dropped. */
export function storedBenefits(benefits: ReadonlyArray<AdminHeroBenefit>): AdminHeroBenefit[] {
  return benefits
    .map((benefit) => ({
      icon: benefit.icon,
      text: { uz: benefit.text.uz.trim(), ru: benefit.text.ru.trim(), en: benefit.text.en.trim() },
    }))
    .filter((benefit) => benefit.text.uz);
}

/** Two optional instants are the same moment (offset spelling aside). */
function sameInstant(a: string | null, b: string | null): boolean {
  if (a === null || b === null) return a === b;
  return Date.parse(a) === Date.parse(b);
}

/**
 * What a save changes against the slide as it was loaded. An unchanged product is never resent: the
 * server re-checks a sent `product_id`, so a slide whose product was hidden since could not be edited.
 */
export function heroSlideChanges(before: HeroSlideValues, after: HeroSlideValues): HeroSlidePatch {
  const patch: HeroSlidePatch = {};
  if (before.layout !== after.layout) patch.layout = after.layout;
  if (before.tone !== after.tone) patch.tone = after.tone;
  if (before.overlay !== after.overlay) patch.overlay = after.overlay;
  for (const field of ["headline", "subtitle", "badge"] as const) {
    const changed = changedTexts(before[field], after[field]);
    if (changed) patch[field] = changed;
  }
  const benefits = storedBenefits(after.benefits);
  if (JSON.stringify(storedBenefits(before.benefits)) !== JSON.stringify(benefits)) {
    patch.benefits = benefits;
  }
  if (before.productId !== after.productId) patch.productId = after.productId;
  if (!sameInstant(before.startsAt, after.startsAt)) patch.startsAt = after.startsAt;
  if (!sameInstant(before.endsAt, after.endsAt)) patch.endsAt = after.endsAt;
  return patch;
}

/** Every badge a row shows: the status first, then why it is not showing and whether it has changes. */
export function heroSlideBadges(
  slide: Pick<AdminHeroSlide, "status" | "issue" | "hasChanges">,
): HeroSlideState[] {
  if (slide.status !== "published") return [slide.status];
  return [
    "published",
    ...(slide.issue ? [slide.issue] : []),
    ...(slide.hasChanges ? (["changes"] as const) : []),
  ];
}

/** What a slide is called in the panel: its Uzbek headline, else its product. */
export function heroSlideName(slide: Pick<AdminHeroSlide, "draft" | "product">): string {
  return slide.draft.headline.uz.trim() || slide.product.name;
}
