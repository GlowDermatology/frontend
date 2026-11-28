import { productDisplayName, type Product } from "@/domain/product";
import {
  HOME_SECTION_KEYS,
  homeSectionKind,
  type HomePickIssue,
  type HomeSection,
  type HomeSectionItem,
  type HomeSectionKey,
} from "@/domain/home-section";

import type { ActionResult } from "../types";
import { PRODUCTS } from "./catalog";
import { CATEGORIES } from "./categories";
import { MOCK_SPECIALISTS } from "./clinic";
import { delay } from "./delay";

/**
 * Mock implementation of `src/data/home-sections.ts` and `.actions.ts` (contract §2.21): the picks
 * live for the server's lifetime, the automatic choice follows the backend's rules on the demo
 * catalog (newest, on promo, the first products with a photo; every active category and published
 * specialist), and a save refuses what customers could not see, with the backend's messages.
 */

const LIMITS: Record<HomeSectionKey, number> = {
  spotlight: 6,
  new: 12,
  promo: 12,
  bestsellers: 12,
  categories: 12,
  specialists: 8,
};

const picks = new Map<HomeSectionKey, string[]>();

const visible = (product: Product) => product.status === "active";

function productItem(product: Product, issue: HomePickIssue | null): HomeSectionItem {
  return {
    id: product.id,
    name: productDisplayName(product),
    imageUrl: product.mainImageUrl ?? null,
    issue,
  };
}

function productIssue(key: HomeSectionKey, product: Product): HomePickIssue | null {
  if (!visible(product)) return "hidden";
  if (key === "spotlight" && !product.mainImageUrl) return "no_image";
  if (key === "promo" && !product.promo) return "not_promo";
  return null;
}

function automaticProducts(key: HomeSectionKey): Product[] {
  // The demo catalog has no creation dates: the highest ids stand in for the newest.
  const shown = [...PRODUCTS].filter(visible).sort((a, b) => Number(b.id) - Number(a.id));
  if (key === "promo") return shown.filter((product) => product.promo).slice(0, LIMITS.promo);
  if (key === "spotlight")
    return shown.filter((product) => product.mainImageUrl).slice(0, LIMITS.spotlight);
  if (key === "bestsellers") return [];
  return shown.slice(0, LIMITS.new);
}

function itemsOf(
  key: HomeSectionKey,
  ids: ReadonlyArray<string>,
  saved: boolean,
): HomeSectionItem[] {
  const kind = homeSectionKind(key);
  return ids.flatMap((id): HomeSectionItem[] => {
    if (kind === "categories") {
      const category = CATEGORIES.find((row) => row.slug === id);
      if (!category) return [];
      const issue = saved && !category.isActive ? "hidden" : null;
      return [{ id, name: category.name.uz, imageUrl: category.imageUrl, issue }];
    }
    if (kind === "specialists") {
      const specialist = MOCK_SPECIALISTS.find((row) => row.id === id);
      if (!specialist) return [];
      const issue = saved && !specialist.isActive ? "hidden" : null;
      return [{ id, name: specialist.name, imageUrl: specialist.photoUrl, issue }];
    }
    const product = PRODUCTS.find((row) => row.id === id);
    return product ? [productItem(product, saved ? productIssue(key, product) : null)] : [];
  });
}

function automaticIds(key: HomeSectionKey): string[] {
  const kind = homeSectionKind(key);
  if (kind === "categories") return CATEGORIES.filter((row) => row.isActive).map((row) => row.slug);
  if (kind === "specialists")
    return MOCK_SPECIALISTS.filter((row) => row.isActive).map((row) => row.id);
  return automaticProducts(key).map((product) => product.id);
}

function section(key: HomeSectionKey): HomeSection {
  const saved = picks.get(key) ?? [];
  return {
    key,
    manual: saved.length > 0,
    limit: LIMITS[key],
    picks: itemsOf(key, saved, true),
    automatic: itemsOf(key, automaticIds(key), false),
  };
}

export async function getHomeSections(): Promise<HomeSection[]> {
  await delay(150);
  return HOME_SECTION_KEYS.map(section);
}

export async function saveHomeSection(
  key: HomeSectionKey,
  ids: string[],
): Promise<ActionResult<HomeSection>> {
  await delay(400);
  const limit = LIMITS[key];
  const refuse = (message: string): ActionResult<HomeSection> => ({
    ok: false,
    error: "Maydonlarni tekshiring.",
    fieldErrors: { ids: message },
  });
  if (ids.length > limit) return refuse(`Ko‘pi bilan ${limit} ta.`);
  if (new Set(ids).size !== ids.length) return refuse("Har bir element bir marta tanlansin.");
  const items = itemsOf(key, ids, true);
  if (items.length !== ids.length) return refuse("Topilmadi.");
  const problem = items.find((item) => item.issue !== null);
  if (problem) {
    const messages: Record<HomePickIssue, string> = {
      hidden: `«${problem.name}» saytda ko‘rinmaydi.`,
      no_image: `«${problem.name}» rasmsiz: karuselga rasmi bor mahsulot qo‘ying.`,
      not_promo: `«${problem.name}» aksiyada emas.`,
    };
    return refuse(messages[problem.issue!]);
  }
  if (ids.length === 0) picks.delete(key);
  else picks.set(key, [...ids]);
  return { ok: true, data: section(key) };
}

/** Test hook: forget every pick. */
export function resetHomeSections(): void {
  picks.clear();
}
