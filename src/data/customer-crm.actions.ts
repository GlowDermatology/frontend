"use server";

import { z } from "zod";

import { customerCrmDataCopy } from "@/domain/copy/customer-crm";
import {
  tagsWithPositions,
  type CustomerAppointmentRow,
  type CustomerNote,
  type CustomerTag,
} from "@/domain/customer-crm";
import { getAdminLocale } from "@/lib/i18n/admin-locale";

import { apiMutation, fieldErrorsFrom, guardAction, sessionToken } from "./action-guard";
import {
  apiCreateCustomerNote,
  apiCreateCustomerTag,
  apiDeleteCustomerNote,
  apiDeleteCustomerTag,
  apiPatchCustomerNote,
  apiPatchCustomerTag,
  apiReorderCustomerTags,
  apiSetCustomerTags,
} from "./api/customer-crm";
import {
  customerTagCreateBody,
  customerTagPatchBody,
  mapCustomerNote,
  mapCustomerTag,
} from "./api/mappers/customer-crm";
import { toActionResult } from "./api/mappers/errors";
import { listCustomerAppointments, listCustomerNotes } from "./customer-crm";
import {
  customerCrmSchemas,
  type CustomerTagEditValues,
  type CustomerTagFormValues,
} from "./customer-crm.schema";
import * as mock from "./mock/customer-crm";
import { dataSource } from "./source";
import type { ActionResult, Page } from "./types";

/**
 * Customer CRM mutations and paged reads (backend B5). Every action starts with `guardAction`,
 * re-validates its input with the language's schema and answers `ActionResult`; the api branch
 * calls Django (a 403 `permission_denied` on another author's note comes back as the failure's
 * `error`), the mock branch keeps the demo's tags and notes in memory.
 */

async function parts() {
  const locale = await getAdminLocale();
  return { m: customerCrmDataCopy[locale], schemas: customerCrmSchemas[locale] };
}

const nowIso = () => new Date().toISOString();
const pageSchema = z.number().int().min(1).max(10_000);

/** The first issue's message as a failure on the note's `body` field. */
function bodyFailure(error: z.ZodError, fallback: string) {
  const message = error.issues[0]?.message ?? fallback;
  return { ok: false as const, error: message, fieldErrors: { body: message } };
}

/* --- Reads of the card's tabs --- */

export async function loadCustomerAppointments(
  customerId: string,
  page: number,
  csrf: string,
): Promise<ActionResult<Page<CustomerAppointmentRow>>> {
  const guard = await guardAction(csrf);
  if (!guard.ok) return guard;
  const { m, schemas } = await parts();
  const id = schemas.customerId.safeParse(customerId);
  const pageNo = pageSchema.safeParse(page);
  if (!id.success || !pageNo.success) {
    return { ok: false, error: m.customerNotFound, code: "not_found" };
  }
  try {
    const token = guard.session.mode === "api" ? sessionToken(guard.session) : undefined;
    const result = await listCustomerAppointments(id.data, pageNo.data, token);
    if (!result) return { ok: false, error: m.customerNotFound, code: "not_found" };
    return { ok: true, data: result };
  } catch (error) {
    return toActionResult(error);
  }
}

export async function loadCustomerNotes(
  customerId: string,
  page: number,
  csrf: string,
): Promise<ActionResult<Page<CustomerNote>>> {
  const guard = await guardAction(csrf);
  if (!guard.ok) return guard;
  const { m, schemas } = await parts();
  const id = schemas.customerId.safeParse(customerId);
  const pageNo = pageSchema.safeParse(page);
  if (!id.success || !pageNo.success) {
    return { ok: false, error: m.customerNotFound, code: "not_found" };
  }
  try {
    const token = guard.session.mode === "api" ? sessionToken(guard.session) : undefined;
    const result = await listCustomerNotes(id.data, pageNo.data, token);
    if (!result) return { ok: false, error: m.customerNotFound, code: "not_found" };
    return { ok: true, data: result };
  } catch (error) {
    return toActionResult(error);
  }
}

/* --- Notes --- */

export async function createCustomerNote(
  customerId: string,
  body: string,
  csrf: string,
): Promise<ActionResult<CustomerNote>> {
  const guard = await guardAction(csrf);
  if (!guard.ok) return guard;
  const { m, schemas } = await parts();
  const id = schemas.customerId.safeParse(customerId);
  if (!id.success) return { ok: false, error: m.customerNotFound, code: "not_found" };
  const parsed = schemas.note.safeParse(body);
  if (!parsed.success) return bodyFailure(parsed.error, m.noteRequired);
  if ((await dataSource()) === "api") {
    return apiMutation("createCustomerNote", async () => {
      try {
        const { data } = await apiCreateCustomerNote(
          sessionToken(guard.session),
          id.data,
          parsed.data,
        );
        return { ok: true, data: mapCustomerNote(data) };
      } catch (error) {
        return toActionResult(error);
      }
    });
  }
  return { ok: true, data: mock.createNote(id.data, parsed.data, nowIso()) };
}

export async function updateCustomerNote(
  customerId: string,
  noteId: number,
  body: string,
  csrf: string,
): Promise<ActionResult<CustomerNote>> {
  const guard = await guardAction(csrf);
  if (!guard.ok) return guard;
  const { m, schemas } = await parts();
  const id = schemas.customerId.safeParse(customerId);
  const nid = schemas.noteId.safeParse(noteId);
  if (!id.success || !nid.success) return { ok: false, error: m.noteNotFound, code: "not_found" };
  const parsed = schemas.note.safeParse(body);
  if (!parsed.success) return bodyFailure(parsed.error, m.noteRequired);
  if ((await dataSource()) === "api") {
    return apiMutation("updateCustomerNote", async () => {
      try {
        const { data } = await apiPatchCustomerNote(
          sessionToken(guard.session),
          id.data,
          nid.data,
          parsed.data,
        );
        return { ok: true, data: mapCustomerNote(data) };
      } catch (error) {
        return toActionResult(error);
      }
    });
  }
  const outcome = mock.updateNote(id.data, nid.data, parsed.data, nowIso());
  if (outcome.ok) return { ok: true, data: outcome.note };
  return outcome.reason === "forbidden"
    ? { ok: false, error: m.permissionDenied, code: "permission_denied" }
    : { ok: false, error: m.noteNotFound, code: "not_found" };
}

export async function deleteCustomerNote(
  customerId: string,
  noteId: number,
  csrf: string,
): Promise<ActionResult<{ id: number }>> {
  const guard = await guardAction(csrf);
  if (!guard.ok) return guard;
  const { m, schemas } = await parts();
  const id = schemas.customerId.safeParse(customerId);
  const nid = schemas.noteId.safeParse(noteId);
  if (!id.success || !nid.success) return { ok: false, error: m.noteNotFound, code: "not_found" };
  if ((await dataSource()) === "api") {
    return apiMutation("deleteCustomerNote", async () => {
      try {
        await apiDeleteCustomerNote(sessionToken(guard.session), id.data, nid.data);
        return { ok: true, data: { id: nid.data } };
      } catch (error) {
        return toActionResult(error);
      }
    });
  }
  const outcome = mock.removeNote(id.data, nid.data);
  if (outcome === "ok") return { ok: true, data: { id: nid.data } };
  return outcome === "forbidden"
    ? { ok: false, error: m.permissionDenied, code: "permission_denied" }
    : { ok: false, error: m.noteNotFound, code: "not_found" };
}

/* --- A customer's tags --- */

export async function setCustomerTags(
  customerId: string,
  tagIds: number[],
  csrf: string,
): Promise<ActionResult<CustomerTag[]>> {
  const guard = await guardAction(csrf);
  if (!guard.ok) return guard;
  const { m, schemas } = await parts();
  const id = schemas.customerId.safeParse(customerId);
  if (!id.success) return { ok: false, error: m.customerNotFound, code: "not_found" };
  const parsed = schemas.tagIds.safeParse(tagIds);
  if (!parsed.success) {
    return fieldErrorsFrom(parsed.error, parsed.error.issues[0]?.message ?? m.checkFields);
  }
  if ((await dataSource()) === "api") {
    return apiMutation("setCustomerTags", async () => {
      try {
        const { data } = await apiSetCustomerTags(
          sessionToken(guard.session),
          id.data,
          parsed.data,
        );
        return { ok: true, data: data.results.map(mapCustomerTag) };
      } catch (error) {
        return toActionResult(error);
      }
    });
  }
  const tags = mock.setCustomerTags(id.data, parsed.data);
  return tags ? { ok: true, data: tags } : { ok: false, error: m.tagNotFound, code: "not_found" };
}

/* --- Tag management (the settings page) --- */

export async function createCustomerTag(
  values: CustomerTagFormValues,
  csrf: string,
): Promise<ActionResult<CustomerTag>> {
  const guard = await guardAction(csrf);
  if (!guard.ok) return guard;
  const { m, schemas } = await parts();
  const parsed = schemas.tagForm.safeParse(values);
  if (!parsed.success) return fieldErrorsFrom(parsed.error, m.checkFields);
  if ((await dataSource()) === "api") {
    return apiMutation("createCustomerTag", async () => {
      try {
        const { data } = await apiCreateCustomerTag(
          sessionToken(guard.session),
          customerTagCreateBody(parsed.data),
        );
        return { ok: true, data: mapCustomerTag(data) };
      } catch (error) {
        return toActionResult(error);
      }
    });
  }
  if (mock.tagBySlug(parsed.data.slug)) {
    return { ok: false, error: m.checkFields, fieldErrors: { slug: m.valueTaken } };
  }
  return { ok: true, data: mock.createTag(parsed.data) };
}

export async function updateCustomerTag(
  tagId: number,
  values: CustomerTagEditValues,
  csrf: string,
): Promise<ActionResult<CustomerTag>> {
  const guard = await guardAction(csrf);
  if (!guard.ok) return guard;
  const { m, schemas } = await parts();
  const id = schemas.tagId.safeParse(tagId);
  if (!id.success) return { ok: false, error: m.tagNotFound, code: "not_found" };
  const parsed = schemas.tagEdit.safeParse(values);
  if (!parsed.success) return fieldErrorsFrom(parsed.error, m.checkFields);
  if ((await dataSource()) === "api") {
    return apiMutation("updateCustomerTag", async () => {
      try {
        const { data } = await apiPatchCustomerTag(
          sessionToken(guard.session),
          id.data,
          customerTagPatchBody(parsed.data),
        );
        return { ok: true, data: mapCustomerTag(data) };
      } catch (error) {
        return toActionResult(error);
      }
    });
  }
  const tag = mock.patchTag(id.data, parsed.data);
  return tag ? { ok: true, data: tag } : { ok: false, error: m.tagNotFound, code: "not_found" };
}

export async function deleteCustomerTag(
  tagId: number,
  csrf: string,
): Promise<ActionResult<{ id: number }>> {
  const guard = await guardAction(csrf);
  if (!guard.ok) return guard;
  const { m, schemas } = await parts();
  const id = schemas.tagId.safeParse(tagId);
  if (!id.success) return { ok: false, error: m.tagNotFound, code: "not_found" };
  if ((await dataSource()) === "api") {
    return apiMutation("deleteCustomerTag", async () => {
      try {
        await apiDeleteCustomerTag(sessionToken(guard.session), id.data);
        return { ok: true, data: { id: id.data } };
      } catch (error) {
        return toActionResult(error);
      }
    });
  }
  return mock.removeTag(id.data)
    ? { ok: true, data: { id: id.data } }
    : { ok: false, error: m.tagNotFound, code: "not_found" };
}

/** The complete new order (every current slug exactly once). */
export async function reorderCustomerTags(
  slugs: string[],
  csrf: string,
): Promise<ActionResult<CustomerTag[]>> {
  const guard = await guardAction(csrf);
  if (!guard.ok) return guard;
  const { m, schemas } = await parts();
  const parsed = z
    .array(schemas.tagSlug)
    .max(200)
    .refine((list) => new Set(list).size === list.length, { error: m.slugsRepeated })
    .safeParse(slugs);
  if (!parsed.success) return fieldErrorsFrom(parsed.error, m.checkFields);
  if ((await dataSource()) === "api") {
    return apiMutation("reorderCustomerTags", async () => {
      try {
        const { data } = await apiReorderCustomerTags(sessionToken(guard.session), parsed.data);
        return {
          ok: true,
          data: data.results.map(mapCustomerTag).sort((a, b) => a.position - b.position),
        };
      } catch (error) {
        return toActionResult(error);
      }
    });
  }
  const reordered = mock.reorderTags(parsed.data);
  return reordered
    ? { ok: true, data: tagsWithPositions(reordered) }
    : { ok: false, error: m.listMismatch, code: "mismatch" };
}
