import type { AttributeKind, CatalogAttribute } from "@/domain/attribute";

import { ATTRIBUTE_SEED } from "./attributes-seed";
import { PRODUCTS } from "./catalog";

/**
 * Mock brands, skin types and concerns: the seeds with `productCount` derived from the catalog,
 * so the two fixtures never disagree.
 */

function countOf(kind: AttributeKind, id: number): number {
  return PRODUCTS.filter((product) =>
    kind === "brands"
      ? product.brandId === id
      : (kind === "skin-types" ? product.skinTypeIds : product.concernIds).includes(id),
  ).length;
}

export const ATTRIBUTES: Record<AttributeKind, ReadonlyArray<CatalogAttribute>> = {
  brands: build("brands"),
  "skin-types": build("skin-types"),
  concerns: build("concerns"),
};

function build(kind: AttributeKind): CatalogAttribute[] {
  return ATTRIBUTE_SEED[kind].map(([slug, uz, ru, en], position) => ({
    id: position + 1,
    slug,
    name: { uz, ru, en },
    position,
    isActive: true,
    productCount: countOf(kind, position + 1),
  }));
}

/** The three lists in the shape the product editor takes. */
export const ATTRIBUTE_OPTIONS = {
  brands: ATTRIBUTES.brands,
  skinTypes: ATTRIBUTES["skin-types"],
  concerns: ATTRIBUTES.concerns,
};
