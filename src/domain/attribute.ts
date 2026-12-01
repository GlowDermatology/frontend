import type { ContentLanguage } from "./product";
import { CATEGORY_SLUG_PATTERN, isReservedCategorySlug, moveItem, suggestSlug } from "./category";

/**
 * Catalog attributes (backend B2): brands, skin types and concerns. The three kinds share one
 * shape and one set of rules (`admin/<kind>/`), so the admin handles them with one implementation
 * parameterised by `AttributeKind`.
 */

export const ATTRIBUTE_KINDS = ["brands", "skin-types", "concerns"] as const;
export type AttributeKind = (typeof ATTRIBUTE_KINDS)[number];

export const DEFAULT_ATTRIBUTE_KIND: AttributeKind = "brands";

/** `?kind=` of the attributes page; anything unknown is the default tab. */
export function parseAttributeKind(value: string | undefined): AttributeKind {
  const found = ATTRIBUTE_KINDS.find((kind) => kind === value);
  return found ?? DEFAULT_ATTRIBUTE_KIND;
}

export type AttributeName = Record<ContentLanguage, string>;

export interface CatalogAttribute {
  /** The id products reference (`brand_id`, `skin_type_ids`, `concern_ids`). */
  id: number;
  slug: string;
  name: AttributeName;
  position: number;
  isActive: boolean;
  /** Every product that has it, whatever its status. */
  productCount: number;
}

/** What a product carries: one optional brand and two sets of attribute ids. */
export interface ProductAttributes {
  brandId: number | null;
  skinTypeIds: number[];
  concernIds: number[];
}

/** The API refuses more than this many skin types or concerns on one product. */
export const MAX_PRODUCT_ATTRIBUTES = 20;

/** Slug rule of the attributes (`^[a-z0-9-]{2,40}$`, not `order` / `none`): the categories'. */
export const ATTRIBUTE_SLUG_PATTERN = CATEGORY_SLUG_PATTERN;
export const isReservedAttributeSlug = isReservedCategorySlug;

/** The slug the dialog suggests from the Uzbek name (see `suggestSlug`). */
export const suggestAttributeSlug = suggestSlug;

/** Moves one row, returning the new array (the list's drag and arrow reordering). */
export const moveAttribute = moveItem;

/** Body of `PUT <kind>/order/`: every current slug once, in the new order. */
export function orderPayload(items: ReadonlyArray<Pick<CatalogAttribute, "slug">>): string[] {
  return items.map((item) => item.slug);
}

/** Rows with `position` set from their place in the array (the mock's and the list's answer). */
export function withPositions<T extends { position: number }>(items: ReadonlyArray<T>): T[] {
  return items.map((item, position) => ({ ...item, position }));
}

/** Whether a list needs the shared pagination: only past one 100-row page. */
export const ATTRIBUTES_PAGE_SIZE = 100;
export function needsPagination(count: number): boolean {
  return count > ATTRIBUTES_PAGE_SIZE;
}

/** The uz label of an attribute id, or `null` when the list does not know it. */
export function attributeLabel(
  items: ReadonlyArray<CatalogAttribute>,
  id: number | null,
): string | null {
  if (id === null) return null;
  const found = items.find((item) => item.id === id);
  return found ? found.name.uz || found.slug : null;
}

/** Adds the id when absent (up to `MAX_PRODUCT_ATTRIBUTES`), removes it when present. */
export function toggleId(ids: ReadonlyArray<number>, id: number): number[] {
  if (ids.includes(id)) return ids.filter((existing) => existing !== id);
  return ids.length >= MAX_PRODUCT_ATTRIBUTES ? [...ids] : [...ids, id];
}

/** The same set regardless of order (the PATCH sends a set only when it changed). */
export function sameIds(a: ReadonlyArray<number>, b: ReadonlyArray<number>): boolean {
  if (a.length !== b.length) return false;
  const set = new Set(a);
  return b.every((id) => set.has(id));
}
