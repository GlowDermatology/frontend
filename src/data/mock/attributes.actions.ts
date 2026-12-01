import { type AttributeKind, type CatalogAttribute, withPositions } from "@/domain/attribute";
import { catalogDataCopy } from "@/domain/copy/catalog";
import { copyFor } from "@/lib/i18n/admin-locale";

import type { AttributeEditValues, AttributeFormValues } from "../attributes.schema";
import type { ActionResult } from "../types";
import { ATTRIBUTES } from "./attributes";
import { delay } from "./delay";

/**
 * Mock implementation of `src/data/attributes.actions.ts`: the answers the API gives (backend B2:
 * a taken slug, `not_found`, `brand_in_use` for a brand with products, `mismatch` for a wrong
 * order), computed from the seeds and not persisted.
 */

const bySlug = (kind: AttributeKind, slug: string) =>
  ATTRIBUTES[kind].find((row) => row.slug === slug) ?? null;

/** The API's 409 message for a brand in use (Uzbek); the mock answers in the admin language. */
export const BRAND_IN_USE_MESSAGE = catalogDataCopy.uz.brandInUse;

export async function createAttribute(
  kind: AttributeKind,
  values: AttributeFormValues,
): Promise<ActionResult<CatalogAttribute>> {
  await delay(400);
  if (bySlug(kind, values.slug)) {
    const m = await copyFor(catalogDataCopy);
    return { ok: false, error: m.checkFields, fieldErrors: { slug: m.valueTaken } };
  }
  const rows = ATTRIBUTES[kind];
  return {
    ok: true,
    data: {
      id: Math.max(0, ...rows.map((row) => row.id)) + 1,
      slug: values.slug,
      name: values.name,
      position: rows.length,
      isActive: values.isActive,
      productCount: 0,
    },
  };
}

export async function updateAttribute(
  kind: AttributeKind,
  slug: string,
  values: AttributeEditValues,
): Promise<ActionResult<CatalogAttribute>> {
  await delay(400);
  const before = bySlug(kind, slug);
  if (!before) {
    return {
      ok: false,
      error: (await copyFor(catalogDataCopy)).attributeNotFound,
      code: "not_found",
    };
  }
  return { ok: true, data: { ...before, name: values.name, isActive: values.isActive } };
}

export async function deleteAttribute(
  kind: AttributeKind,
  slug: string,
): Promise<ActionResult<{ slug: string }>> {
  await delay(300);
  const m = await copyFor(catalogDataCopy);
  const before = bySlug(kind, slug);
  if (!before) return { ok: false, error: m.attributeNotFound, code: "not_found" };
  // Skin types and concerns are detached from their products and then deleted.
  if (kind === "brands" && before.productCount > 0) {
    return { ok: false, error: m.brandInUse, code: "conflict" };
  }
  return { ok: true, data: { slug } };
}

/** `slugs` must be exactly the current set (`mismatch` otherwise); returns the reordered list. */
export async function reorderAttributes(
  kind: AttributeKind,
  slugs: string[],
): Promise<ActionResult<CatalogAttribute[]>> {
  await delay(200);
  const current = new Set(ATTRIBUTES[kind].map((row) => row.slug));
  const same = slugs.length === current.size && slugs.every((slug) => current.has(slug));
  if (!same) {
    return { ok: false, error: (await copyFor(catalogDataCopy)).listMismatch, code: "mismatch" };
  }
  return { ok: true, data: withPositions(slugs.map((slug) => bySlug(kind, slug)!)) };
}
