import {
  HERO_CROP_MIN_WIDTH,
  HERO_SHAPE_RATIO,
  emptyHeroContent,
  heroPublishProblems,
  storedBenefits,
  type AdminHeroContent,
  type AdminHeroProduct,
  type AdminHeroSlide,
  type HeroImageShape,
  type HeroSlideAction,
  type HeroSlideIssue,
  type HeroSlidePatch,
  type HeroSlideStatus,
} from "@/domain/hero-admin";
import { HERO_BENEFITS_MAX, type HeroImage, type HeroLayout, type HeroTone } from "@/domain/hero";
import { productDisplayName, type Product } from "@/domain/product";
import { NO_RENDITIONS, type ShopProductCard } from "@/domain/shop";

import type { ActionResult } from "../types";
import { PRODUCTS } from "./catalog";
import { delay } from "./delay";

/**
 * Mock implementation of `src/data/hero-slides.ts` and `.actions.ts` (contract §2.22): the slides live
 * for the server's lifetime and follow the backend's rules: every edit writes the draft, `publish`
 * copies it over the live copy (and needs the 5:4 picture and the Uzbek headline), `discard` takes the
 * draft back, a published slide cannot be deleted, an archived one leaves the order and a restored one
 * joins it last. No bytes are kept: an uploaded picture is answered with the demo's own picture in the
 * shape asked for. The messages are the backend's Uzbek ones.
 */

export const MOCK_HERO_PICTURE = "/mock/scene-candidate.webp";

const PICTURES: Record<HeroImageShape, HeroImage> = {
  desktop: { src: MOCK_HERO_PICTURE, width: 2000, height: 1600 },
  mobile: { src: MOCK_HERO_PICTURE, width: 1200, height: 1500 },
};

interface Row {
  id: number;
  status: HeroSlideStatus;
  position: number;
  startsAt: string | null;
  endsAt: string | null;
  publishedAt: string | null;
  archivedAt: string | null;
  updatedAt: string;
  productId: string;
  draft: AdminHeroContent;
  live: AdminHeroContent | null;
}

const STAFF = "Demo administrator";

let rows: Row[] = [];
let nextId = 1;
/** A clock that only moves forward, so «newest first» is stable within a millisecond. */
let tick = Date.parse("2026-11-01T09:00:00+05:00");
const now = () => new Date((tick += 1000)).toISOString();

const clone = (content: AdminHeroContent): AdminHeroContent => ({
  ...content,
  image: content.image ? { ...content.image } : null,
  imageMobile: content.imageMobile ? { ...content.imageMobile } : null,
  headline: { ...content.headline },
  subtitle: { ...content.subtitle },
  badge: { ...content.badge },
  benefits: content.benefits.map((benefit) => ({ icon: benefit.icon, text: { ...benefit.text } })),
});

const same = (a: AdminHeroContent, b: AdminHeroContent | null) =>
  b !== null && JSON.stringify(a) === JSON.stringify(b);

const visible = (product: Product) => product.status === "active";

function cardOf(product: Product): ShopProductCard {
  const image = product.mainImageUrl ?? null;
  return {
    id: Number(product.id),
    segment: product.slug || product.id,
    hasSlug: Boolean(product.slug),
    name: productDisplayName(product),
    volume: product.volume,
    price: product.price,
    promo: product.promo,
    category: null,
    image,
    imageThumb: image,
    imageMedium: image,
    imageUrl: null,
    renditions: NO_RENDITIONS,
    available: product.stock,
    inStock: product.stock > 0,
    brand: null,
    sku: null,
    contentLanguage: "uz",
    oldPrice: null,
    updatedAt: null,
  };
}

function productOf(id: string): AdminHeroProduct {
  const product = PRODUCTS.find((row) => row.id === id);
  if (!product) {
    return { id, name: `#${id}`, price: 0, imageUrl: null, visible: false, card: null };
  }
  const shown = visible(product);
  return {
    id: product.id,
    name: productDisplayName(product),
    price: product.price,
    imageUrl: product.mainImageUrl ?? null,
    visible: shown,
    card: shown ? cardOf(product) : null,
  };
}

function issueOf(row: Row, at: number): HeroSlideIssue | null {
  if (row.status !== "published") return null;
  const product = PRODUCTS.find((entry) => entry.id === row.productId);
  if (!product || !visible(product)) return "product_hidden";
  if (row.startsAt && Date.parse(row.startsAt) > at) return "scheduled";
  if (row.endsAt && Date.parse(row.endsAt) <= at) return "ended";
  return null;
}

function view(row: Row): AdminHeroSlide {
  const issue = issueOf(row, Date.now());
  return {
    id: String(row.id),
    status: row.status,
    position: row.position,
    startsAt: row.startsAt,
    endsAt: row.endsAt,
    publishedAt: row.publishedAt,
    updatedAt: row.updatedAt,
    createdBy: STAFF,
    updatedBy: STAFF,
    product: productOf(row.productId),
    draft: clone(row.draft),
    live: row.live ? clone(row.live) : null,
    hasChanges: row.live !== null && !same(row.draft, row.live),
    showing: row.status === "published" && issue === null,
    issue,
  };
}

const working = () =>
  rows.filter((row) => row.status !== "archived").sort((a, b) => a.position - b.position);

const lastPosition = () => working().reduce((max, row) => Math.max(max, row.position), 0) + 1;

function seed(): void {
  rows = [];
  nextId = 1;
  const shown = PRODUCTS.filter(visible);
  const [first, second] = [shown[0], shown[1]];
  if (first) {
    const draft: AdminHeroContent = {
      ...emptyHeroContent("editorial_left", "espresso"),
      image: { ...PICTURES.desktop },
      headline: { uz: "Teringiz uchun kundalik parvarish", ru: "", en: "" },
      subtitle: { uz: "Dermatologlar tavsiya qilgan vositalar", ru: "", en: "" },
      badge: { uz: "Yangi", ru: "", en: "" },
      benefits: [{ icon: "droplet", text: { uz: "Chuqur namlaydi", ru: "", en: "" } }],
    };
    const at = now();
    rows.push({
      id: nextId++,
      status: "published",
      position: 1,
      startsAt: null,
      endsAt: null,
      publishedAt: at,
      archivedAt: null,
      updatedAt: at,
      productId: first.id,
      draft,
      live: clone(draft),
    });
  }
  if (second) {
    rows.push({
      id: nextId++,
      status: "draft",
      position: 2,
      startsAt: null,
      endsAt: null,
      publishedAt: null,
      archivedAt: null,
      updatedAt: now(),
      productId: second.id,
      draft: emptyHeroContent("clinical", "ivory"),
      live: null,
    });
  }
}
seed();

type Result = ActionResult<AdminHeroSlide>;

const refuse = (fieldErrors: Record<string, string>): Result => ({
  ok: false,
  error: "Maydonlarni tekshiring.",
  code: "validation_error",
  fieldErrors,
});

const conflict = (code: string, error: string): Result => ({ ok: false, error, code });

const notFound = (): Result => ({ ok: false, error: "Slayd topilmadi.", code: "not_found" });

const find = (id: string) => rows.find((row) => String(row.id) === id) ?? null;

function touch(row: Row): Result {
  row.updatedAt = now();
  return { ok: true, data: view(row) };
}

export async function getHeroSlides(archived: boolean): Promise<AdminHeroSlide[]> {
  await delay(150);
  if (!archived) return working().map(view);
  return rows
    .filter((row) => row.status === "archived")
    .sort((a, b) => Date.parse(b.archivedAt ?? "") - Date.parse(a.archivedAt ?? ""))
    .map(view);
}

export async function createHeroSlide(
  productId: string,
  layout: HeroLayout,
  tone: HeroTone,
): Promise<Result> {
  await delay(300);
  const product = PRODUCTS.find((row) => row.id === productId);
  if (!product || !visible(product)) return refuse({ productId: "Mahsulot topilmadi." });
  const row: Row = {
    id: nextId++,
    status: "draft",
    position: lastPosition(),
    startsAt: null,
    endsAt: null,
    publishedAt: null,
    archivedAt: null,
    updatedAt: now(),
    productId,
    draft: emptyHeroContent(layout, tone),
    live: null,
  };
  rows.push(row);
  return { ok: true, data: view(row) };
}

export async function updateHeroSlide(id: string, patch: HeroSlidePatch): Promise<Result> {
  await delay(300);
  const row = find(id);
  if (!row) return notFound();
  if (patch.benefits && patch.benefits.length > HERO_BENEFITS_MAX) {
    return refuse({ benefits: `Ko‘pi bilan ${HERO_BENEFITS_MAX} ta.` });
  }
  if (patch.productId !== undefined) {
    const product = PRODUCTS.find((entry) => entry.id === patch.productId);
    if (!product || !visible(product)) return refuse({ productId: "Mahsulot topilmadi." });
  }
  const startsAt = patch.startsAt !== undefined ? patch.startsAt : row.startsAt;
  const endsAt = patch.endsAt !== undefined ? patch.endsAt : row.endsAt;
  if (startsAt && endsAt && Date.parse(endsAt) <= Date.parse(startsAt)) {
    return refuse({ endsAt: "Tugash vaqti boshlanishidan keyin bo‘lishi kerak." });
  }
  const draft = row.draft;
  if (patch.layout !== undefined) draft.layout = patch.layout;
  if (patch.tone !== undefined) draft.tone = patch.tone;
  if (patch.overlay !== undefined) draft.overlay = patch.overlay;
  for (const field of ["headline", "subtitle", "badge"] as const) {
    if (patch[field]) draft[field] = { ...draft[field], ...patch[field] };
  }
  if (patch.benefits) draft.benefits = storedBenefits(patch.benefits);
  if (patch.productId !== undefined) row.productId = patch.productId;
  row.startsAt = startsAt;
  row.endsAt = endsAt;
  return touch(row);
}

/**
 * `PUT …/picture/`: the crop is checked as the backend checks it when the photo's size is known
 * (`size`, which the demo's editor sends along); the stored picture is the demo's own.
 */
export async function setHeroSlidePicture(
  id: string,
  shape: HeroImageShape,
  image: File | null,
  crop: ReadonlyArray<number> | null,
  size: { width: number; height: number } | null = null,
): Promise<Result> {
  await delay(500);
  const row = find(id);
  if (!row) return notFound();
  if (!image || image.size === 0) return refuse({ image: "Rasm tanlang." });
  if (crop) {
    const [x, y, w, h] = crop as [number, number, number, number];
    const inside = w > 0 && h > 0 && x >= -0.002 && y >= -0.002 && x + w <= 1.002 && y + h <= 1.002;
    if (!inside) return refuse({ crop: "Kesim rasm ichida bo‘lishi kerak." });
    if (size) {
      const ratio = (w * size.width) / (h * size.height);
      if (Math.abs(ratio - HERO_SHAPE_RATIO[shape]) > 0.02 * HERO_SHAPE_RATIO[shape]) {
        return refuse({ crop: "Kesim shakli noto‘g‘ri." });
      }
      if (w * size.width < HERO_CROP_MIN_WIDTH[shape]) {
        return refuse({
          image: "Kesilgan qism juda kichik: kattaroq rasm yoki kengroq kesim tanlang.",
        });
      }
    }
  }
  if (shape === "desktop") row.draft.image = { ...PICTURES.desktop };
  else row.draft.imageMobile = { ...PICTURES.mobile };
  return touch(row);
}

/** The demo's AI picture used for a slide (`mock/hero-ai.ts`): its draft picture of that shape. */
export function putMockHeroPicture(id: string, shape: HeroImageShape): AdminHeroSlide | null {
  const row = find(id);
  if (!row) return null;
  if (shape === "desktop") row.draft.image = { ...PICTURES.desktop };
  else row.draft.imageMobile = { ...PICTURES.mobile };
  row.updatedAt = now();
  return view(row);
}

/** A slide as the demo has it now (`null` when it is gone). */
export function peekMockHeroSlide(id: string): AdminHeroSlide | null {
  const row = find(id);
  return row ? view(row) : null;
}

export async function removeHeroSlidePicture(id: string, shape: HeroImageShape): Promise<Result> {
  await delay(300);
  const row = find(id);
  if (!row) return notFound();
  if (shape === "desktop") row.draft.image = null;
  else row.draft.imageMobile = null;
  return touch(row);
}

export async function transitionHeroSlide(id: string, action: HeroSlideAction): Promise<Result> {
  await delay(300);
  const row = find(id);
  if (!row) return notFound();
  if (action === "publish") {
    if (row.status === "archived") {
      return conflict("hero_slide_archived", "Arxivdagi slaydni avval tiklang.");
    }
    const problems = heroPublishProblems(row.draft);
    if (problems.length > 0) {
      const messages = {
        image: "E’lon qilish uchun 5:4 rasm kerak.",
        "headline.uz": "O‘zbekcha sarlavha kerak.",
      } as const;
      return refuse(Object.fromEntries(problems.map((name) => [name, messages[name]])));
    }
    row.live = clone(row.draft);
    row.status = "published";
    row.publishedAt = now();
    return touch(row);
  }
  if (action === "unpublish" || action === "discard") {
    if (row.status !== "published" || !row.live) {
      return conflict("hero_slide_not_published", "Slayd e’lon qilinmagan.");
    }
    if (action === "unpublish") row.status = "draft";
    else row.draft = clone(row.live);
    return touch(row);
  }
  if (action === "archive") {
    row.status = "archived";
    row.archivedAt = now();
    return touch(row);
  }
  // restore: a draft again, last in the order
  if (row.status === "archived") {
    row.status = "draft";
    row.archivedAt = null;
    row.position = lastPosition();
  }
  return touch(row);
}

export async function deleteHeroSlide(id: string): Promise<ActionResult<{ id: string }>> {
  await delay(300);
  const row = find(id);
  if (!row) return { ok: false, error: "Slayd topilmadi.", code: "not_found" };
  if (row.status === "published") {
    return {
      ok: false,
      error: "E’lon qilingan slayd o‘chirilmaydi: avval saytdan oling.",
      code: "hero_slide_published",
    };
  }
  rows = rows.filter((entry) => entry !== row);
  return { ok: true, data: { id } };
}

export async function reorderHeroSlides(ids: string[]): Promise<ActionResult<AdminHeroSlide[]>> {
  await delay(300);
  const current = working();
  const known = new Set(current.map((row) => String(row.id)));
  if (
    ids.length !== current.length ||
    new Set(ids).size !== ids.length ||
    ids.some((id) => !known.has(id))
  ) {
    return {
      ok: false,
      error: "Maydonlarni tekshiring.",
      code: "validation_error",
      fieldErrors: { ids: "Ro‘yxat o‘zgargan: sahifani yangilang." },
    };
  }
  ids.forEach((id, index) => {
    find(id)!.position = index + 1;
  });
  return { ok: true, data: working().map(view) };
}

/** Test hook: the demo's first two slides again. */
export function resetHeroSlides(): void {
  seed();
}
