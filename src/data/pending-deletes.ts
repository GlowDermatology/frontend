import "server-only";

import { ATTRIBUTE_SLUG_PATTERN } from "@/domain/attribute";
import { CATEGORY_SLUG_PATTERN } from "@/domain/category";

import { guardAction, sessionToken } from "./action-guard";
import { apiDeleteAttribute } from "./api/attributes";
import { apiDeleteCustomerTag } from "./api/customer-crm";
import { apiDeleteBanner, apiDeleteCategory } from "./api/catalog";
import { toActionResult } from "./api/mappers";
import * as mockAttributes from "./mock/attributes.actions";
import * as mockCustomerCrm from "./mock/customer-crm";
import * as mockBanners from "./mock/banners.actions";
import * as mockCategories from "./mock/categories.actions";
import { dataSource } from "./source";
import type { ActionResult } from "./types";

/**
 * The deletes a closing tab could not send itself (`/admin/pending-deletes`, fed by the undo
 * toast's `pagehide` beacon). The same checks and calls as `deleteBanner` / `deleteCategory`
 * (`guardAction`: staff session plus the double-submit token), minus `refresh()`, which only works
 * inside a Server Action; nobody is waiting for a re-render here. This module is not a
 * `"use server"` file, so it is not callable from the browser.
 */

const NOT_FOUND = { ok: false, error: "not_found", code: "not_found" } as const;

export async function deletePendingBanner(id: string, csrf: string): Promise<ActionResult<null>> {
  const guard = await guardAction(csrf);
  if (!guard.ok) return guard;
  if ((await dataSource()) === "api") {
    if (!/^\d{1,18}$/.test(id)) return NOT_FOUND;
    try {
      await apiDeleteBanner(sessionToken(guard.session), id);
      return { ok: true, data: null };
    } catch (error) {
      return toActionResult(error);
    }
  }
  const result = await mockBanners.deleteBanner(id);
  return result.ok ? { ok: true, data: null } : result;
}

/** The attribute kind a pending-delete kind stands for (`brand` → `brands`). */
const ATTRIBUTE_OF = { brand: "brands", "skin-type": "skin-types", concern: "concerns" } as const;
export type PendingAttributeKind = keyof typeof ATTRIBUTE_OF;

export async function deletePendingAttribute(
  kind: PendingAttributeKind,
  slug: string,
  csrf: string,
): Promise<ActionResult<null>> {
  const guard = await guardAction(csrf);
  if (!guard.ok) return guard;
  if (!ATTRIBUTE_SLUG_PATTERN.test(slug)) return NOT_FOUND;
  const attributeKind = ATTRIBUTE_OF[kind];
  if ((await dataSource()) === "api") {
    try {
      await apiDeleteAttribute(sessionToken(guard.session), attributeKind, slug);
      return { ok: true, data: null };
    } catch (error) {
      return toActionResult(error);
    }
  }
  const result = await mockAttributes.deleteAttribute(attributeKind, slug);
  return result.ok ? { ok: true, data: null } : result;
}

export async function deletePendingCustomerTag(
  id: string,
  csrf: string,
): Promise<ActionResult<null>> {
  const guard = await guardAction(csrf);
  if (!guard.ok) return guard;
  if (!/^d{1,18}$/.test(id)) return NOT_FOUND;
  if ((await dataSource()) === "api") {
    try {
      await apiDeleteCustomerTag(sessionToken(guard.session), Number(id));
      return { ok: true, data: null };
    } catch (error) {
      return toActionResult(error);
    }
  }
  return mockCustomerCrm.removeTag(Number(id)) ? { ok: true, data: null } : NOT_FOUND;
}

export async function deletePendingCategory(
  slug: string,
  csrf: string,
): Promise<ActionResult<null>> {
  const guard = await guardAction(csrf);
  if (!guard.ok) return guard;
  if (!CATEGORY_SLUG_PATTERN.test(slug)) return NOT_FOUND;
  if ((await dataSource()) === "api") {
    try {
      await apiDeleteCategory(sessionToken(guard.session), slug);
      return { ok: true, data: null };
    } catch (error) {
      return toActionResult(error);
    }
  }
  const result = await mockCategories.deleteCategory(slug);
  return result.ok ? { ok: true, data: null } : result;
}
