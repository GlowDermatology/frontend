"use server";

import { updateTag } from "next/cache";
import { z } from "zod";

import { HOME_SECTION_KEYS, type HomeSection } from "@/domain/home-section";
import { getAdminLocale } from "@/lib/i18n/admin-locale";

import {
  apiMutation,
  fieldErrorsFrom,
  guardAction,
  idempotencyKeySchemas,
  sessionToken,
} from "./action-guard";
import { apiPutHomeSection } from "./api/home-sections";
import { mapHomeSection, toActionResult } from "./api/mappers";
import { dataCopy } from "./copy";
import * as mock from "./mock/home-sections";
import { shopTags } from "./shop/tags";
import { dataSource } from "./source";
import type { ActionResult } from "./types";

/**
 * «Bosh sahifa» save (contract §2.21, `PUT home-sections/{key}/`): a section's picks in order, or
 * `[]` to make it automatic again. The server refuses a pick customers could not see (its message
 * names it, on `ids`). A save revalidates the storefront's `shop:home` reads, so the landing shows
 * the new choice at once instead of after its cache lifetime.
 */

/** The largest section (a rail, the categories); the server checks each section's own limit. */
const IDS_MAX = 12;

export async function saveHomeSection(
  key: string,
  ids: string[],
  idempotencyKey: string,
  csrf: string,
): Promise<ActionResult<HomeSection>> {
  const guard = await guardAction(csrf);
  if (!guard.ok) return guard;
  const locale = await getAdminLocale();
  const m = dataCopy[locale];
  const parsed = z
    .object({
      key: z.enum(HOME_SECTION_KEYS),
      ids: z.array(z.string().trim().min(1).max(160)).max(IDS_MAX),
      idempotencyKey: idempotencyKeySchemas[locale],
    })
    .safeParse({ key, ids, idempotencyKey });
  if (!parsed.success) return fieldErrorsFrom(parsed.error, m.invalidForm);
  const body = parsed.data;
  if ((await dataSource()) !== "api") return mock.saveHomeSection(body.key, body.ids);
  return apiMutation("saveHomeSection", async () => {
    try {
      const { data } = await apiPutHomeSection(
        sessionToken(guard.session),
        body.key,
        body.ids,
        body.idempotencyKey,
      );
      updateTag(shopTags.home);
      const section = mapHomeSection(data);
      return section
        ? { ok: true, data: section }
        : { ok: false, error: m.unexpected, code: "unexpected_error" };
    } catch (error) {
      return toActionResult(error);
    }
  });
}
