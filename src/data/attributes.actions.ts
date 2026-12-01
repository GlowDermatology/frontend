"use server";

import { z } from "zod";

import type { AttributeKind, CatalogAttribute } from "@/domain/attribute";
import { catalogDataCopy, type CatalogDataCopy } from "@/domain/copy/catalog";
import { getAdminLocale } from "@/lib/i18n/admin-locale";
import type { Locale } from "@/lib/i18n/locales";

import { apiMutation, fieldErrorsFrom, guardAction, sessionToken } from "./action-guard";
import {
  apiCreateAttribute,
  apiDeleteAttribute,
  apiPatchAttribute,
  apiReorderAttributes,
} from "./api/attributes";
import {
  attributeCreateBody,
  attributePatchBody,
  mapAttribute,
  toActionResult,
} from "./api/mappers";
import {
  attributeSchemas,
  type AttributeEditValues,
  type AttributeFormValues,
} from "./attributes.schema";
import * as mock from "./mock/attributes.actions";
import { dataSource } from "./source";
import type { ActionResult } from "./types";

/**
 * Brand / skin type / concern mutations (backend B2): `POST <kind>/`, `PATCH <kind>/{slug}/` (the
 * slug is immutable and never sent), `DELETE <kind>/{slug}/` (a brand in use answers 409
 * `brand_in_use`: the server's message reaches the caller as the failure's `error`) and
 * `PUT <kind>/order/` with the exact set of slugs.
 */

async function localizedParts(): Promise<{
  m: CatalogDataCopy;
  schemas: (typeof attributeSchemas)[Locale];
}> {
  const locale = await getAdminLocale();
  return { m: catalogDataCopy[locale], schemas: attributeSchemas[locale] };
}

export async function createAttribute(
  kind: AttributeKind,
  values: AttributeFormValues,
  csrf: string,
): Promise<ActionResult<CatalogAttribute>> {
  const guard = await guardAction(csrf);
  if (!guard.ok) return guard;
  const { m, schemas } = await localizedParts();
  const parsedKind = schemas.kind.safeParse(kind);
  if (!parsedKind.success) return { ok: false, error: m.attributeNotFound, code: "not_found" };
  const parsed = schemas.form.safeParse(values);
  if (!parsed.success) return fieldErrorsFrom(parsed.error, m.checkFields);
  if ((await dataSource()) === "api") {
    return apiMutation("createAttribute", async () => {
      try {
        const { data } = await apiCreateAttribute(
          sessionToken(guard.session),
          parsedKind.data,
          attributeCreateBody(parsed.data),
        );
        return { ok: true, data: mapAttribute(data) };
      } catch (error) {
        return toActionResult(error);
      }
    });
  }
  return mock.createAttribute(parsedKind.data, parsed.data);
}

export async function updateAttribute(
  kind: AttributeKind,
  slug: string,
  values: AttributeEditValues,
  csrf: string,
): Promise<ActionResult<CatalogAttribute>> {
  const guard = await guardAction(csrf);
  if (!guard.ok) return guard;
  const { m, schemas } = await localizedParts();
  const parsedKind = schemas.kind.safeParse(kind);
  const parsedSlug = schemas.slug.safeParse(slug);
  if (!parsedKind.success || !parsedSlug.success) {
    return { ok: false, error: m.attributeNotFound, code: "not_found" };
  }
  const parsed = schemas.edit.safeParse(values);
  if (!parsed.success) return fieldErrorsFrom(parsed.error, m.checkFields);
  if ((await dataSource()) === "api") {
    return apiMutation("updateAttribute", async () => {
      try {
        const { data } = await apiPatchAttribute(
          sessionToken(guard.session),
          parsedKind.data,
          parsedSlug.data,
          attributePatchBody(parsed.data),
        );
        return { ok: true, data: mapAttribute(data) };
      } catch (error) {
        return toActionResult(error);
      }
    });
  }
  return mock.updateAttribute(parsedKind.data, parsedSlug.data, parsed.data);
}

export async function deleteAttribute(
  kind: AttributeKind,
  slug: string,
  csrf: string,
): Promise<ActionResult<{ slug: string }>> {
  const guard = await guardAction(csrf);
  if (!guard.ok) return guard;
  const { m, schemas } = await localizedParts();
  const parsedKind = schemas.kind.safeParse(kind);
  const parsedSlug = schemas.slug.safeParse(slug);
  if (!parsedKind.success || !parsedSlug.success) {
    return { ok: false, error: m.attributeNotFound, code: "not_found" };
  }
  if ((await dataSource()) === "api") {
    return apiMutation("deleteAttribute", async () => {
      try {
        await apiDeleteAttribute(sessionToken(guard.session), parsedKind.data, parsedSlug.data);
        return { ok: true, data: { slug: parsedSlug.data } };
      } catch (error) {
        return toActionResult(error);
      }
    });
  }
  return mock.deleteAttribute(parsedKind.data, parsedSlug.data);
}

/** The complete new order (every current slug exactly once). */
export async function reorderAttributes(
  kind: AttributeKind,
  slugs: string[],
  csrf: string,
): Promise<ActionResult<CatalogAttribute[]>> {
  const guard = await guardAction(csrf);
  if (!guard.ok) return guard;
  const { m, schemas } = await localizedParts();
  const parsedKind = schemas.kind.safeParse(kind);
  if (!parsedKind.success) return { ok: false, error: m.attributeNotFound, code: "not_found" };
  const parsed = z
    .array(schemas.slug)
    .max(200)
    .refine((list) => new Set(list).size === list.length, { error: m.slugsRepeated })
    .safeParse(slugs);
  if (!parsed.success) return fieldErrorsFrom(parsed.error, m.checkOrder);
  if ((await dataSource()) === "api") {
    return apiMutation("reorderAttributes", async () => {
      try {
        const { data } = await apiReorderAttributes(
          sessionToken(guard.session),
          parsedKind.data,
          parsed.data,
        );
        return {
          ok: true,
          data: data.results.map(mapAttribute).sort((a, b) => a.position - b.position),
        };
      } catch (error) {
        return toActionResult(error);
      }
    });
  }
  return mock.reorderAttributes(parsedKind.data, parsed.data);
}
