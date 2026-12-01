import "server-only";

import { cache } from "react";

import {
  ATTRIBUTES_PAGE_SIZE,
  type AttributeKind,
  type CatalogAttribute,
} from "@/domain/attribute";

import { apiListAttributes } from "./api/attributes";
import { mapAttribute } from "./api/mappers";
import { collectAllPages } from "./api/pages";
import { requireApiToken } from "./auth";
import * as mock from "./mock/attributes.queries";
import { dataSource } from "./source";

/**
 * Brands, skin types and concerns read seam (backend B2). Every kind is few rows and addressed by
 * slug, so the whole list is loaded (pages of 100, bounded), ordered by `position`, and shared per
 * render with React `cache()` between the attributes page, the product editor and the products
 * filter.
 */

/** `GET /api/v1/admin/<kind>/?page_size=100` (every page, ordered by position). */
export const getAttributes = cache(async (kind: AttributeKind): Promise<CatalogAttribute[]> => {
  if ((await dataSource()) === "api") {
    const token = await requireApiToken();
    const rows = await collectAllPages(
      async (page) =>
        (await apiListAttributes(token, kind, { page, page_size: ATTRIBUTES_PAGE_SIZE })).data,
      { pageSize: ATTRIBUTES_PAGE_SIZE, path: `${kind}/` },
    );
    return rows.map(mapAttribute).sort((a, b) => a.position - b.position);
  }
  return mock.getAttributes(kind);
});

/** The brands, skin types and concerns a product can carry, loaded together. */
export async function getProductAttributeOptions(): Promise<{
  brands: CatalogAttribute[];
  skinTypes: CatalogAttribute[];
  concerns: CatalogAttribute[];
}> {
  const [brands, skinTypes, concerns] = await Promise.all([
    getAttributes("brands"),
    getAttributes("skin-types"),
    getAttributes("concerns"),
  ]);
  return { brands, skinTypes, concerns };
}
