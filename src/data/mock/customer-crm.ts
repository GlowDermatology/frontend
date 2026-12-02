import {
  CUSTOMER_APPOINTMENTS_PAGE_SIZE,
  tagsWithPositions,
  type CustomerAppointmentRow,
  type CustomerNote,
  type CustomerTag,
} from "@/domain/customer-crm";

import { paginate, type Page } from "../types";
import { APPOINTMENTS, SPECIALISTS } from "./appointments";

/**
 * Mock of the customer CRM (backend B5): the staff tags, each customer's tag set and notes, and the
 * appointment history derived from the appointment fixtures. Unlike most mock mutations these are
 * kept in memory (until the server restarts), so adding a note or a tag can be tried end to end in
 * the demo. One note is another staff member's, so the "not yours" refusal can be seen too.
 */

/** The signed-in staff member of the demo. */
export const MOCK_STAFF = { id: 1, name: "Admin" } as const;

const SEED_TAGS: ReadonlyArray<Omit<CustomerTag, "position">> = [
  { id: 1, slug: "vip", name: { uz: "VIP", ru: "VIP", en: "VIP" }, color: "gold" },
  {
    id: 2,
    slug: "allergy",
    name: { uz: "Allergiya", ru: "Аллергия", en: "Allergy" },
    color: "red",
  },
  {
    id: 3,
    slug: "wholesale",
    name: { uz: "Ulgurji", ru: "Опт", en: "Wholesale" },
    color: "blue",
  },
  {
    id: 4,
    slug: "blogger",
    name: { uz: "Bloger", ru: "Блогер", en: "Blogger" },
    color: "purple",
  },
  {
    id: 5,
    slug: "regular",
    name: { uz: "Doimiy", ru: "Постоянный", en: "Regular" },
    color: "green",
  },
];

let tags: CustomerTag[] = tagsWithPositions(SEED_TAGS.map((tag) => ({ ...tag, position: 0 })));
let nextTagId = SEED_TAGS.length + 1;
const assigned = new Map<string, number[]>([["5", [1, 5]]]);

let notes: Array<CustomerNote & { customerId: string }> = [
  {
    customerId: "5",
    id: 1,
    body: "Retinoidga sezgir teri: yangi mahsulotlarni sinab ko‘rishdan oldin ogohlantiring.",
    author: { id: 2, name: "Nodira Rahimova" },
    canEdit: false,
    createdAt: "2026-10-12T11:30:00+05:00",
    updatedAt: "2026-10-12T11:30:00+05:00",
  },
];
let nextNoteId = 2;

export function listTags(): CustomerTag[] {
  return tags.map((tag) => ({ ...tag, name: { ...tag.name } }));
}

export function tagBySlug(slug: string): CustomerTag | null {
  return tags.find((tag) => tag.slug === slug) ?? null;
}

export function tagById(id: number): CustomerTag | null {
  return tags.find((tag) => tag.id === id) ?? null;
}

export function createTag(values: Pick<CustomerTag, "slug" | "name" | "color">): CustomerTag {
  const tag: CustomerTag = { id: nextTagId++, position: tags.length, ...values };
  tags = [...tags, tag];
  return tag;
}

export function patchTag(
  id: number,
  values: Pick<CustomerTag, "name" | "color">,
): CustomerTag | null {
  const before = tagById(id);
  if (!before) return null;
  const next = { ...before, ...values };
  tags = tags.map((tag) => (tag.id === id ? next : tag));
  return next;
}

export function removeTag(id: number): boolean {
  if (!tagById(id)) return false;
  tags = tagsWithPositions(tags.filter((tag) => tag.id !== id));
  for (const [customer, ids] of assigned)
    assigned.set(
      customer,
      ids.filter((x) => x !== id),
    );
  return true;
}

/** `slugs` must be exactly the current set; `null` when it is not. */
export function reorderTags(slugs: string[]): CustomerTag[] | null {
  const current = new Set(tags.map((tag) => tag.slug));
  if (slugs.length !== current.size || !slugs.every((slug) => current.has(slug))) return null;
  tags = tagsWithPositions(slugs.map((slug) => tagBySlug(slug)!));
  return listTags();
}

export function customerTagIds(customerId: string): number[] {
  return assigned.get(customerId) ?? [];
}

/** The customer's tags in display order. */
export function customerTags(customerId: string): CustomerTag[] {
  const ids = customerTagIds(customerId);
  return tags.filter((tag) => ids.includes(tag.id));
}

/** Replaces the set; an unknown id is `null` (the API's 400 `does_not_exist`). */
export function setCustomerTags(customerId: string, ids: number[]): CustomerTag[] | null {
  if (ids.some((id) => !tagById(id))) return null;
  assigned.set(customerId, [...new Set(ids)]);
  return customerTags(customerId);
}

export function customersWithTag(slug: string): Set<string> {
  const tag = tagBySlug(slug);
  const result = new Set<string>();
  if (!tag) return result;
  for (const [customer, ids] of assigned) if (ids.includes(tag.id)) result.add(customer);
  return result;
}

const strip = (row: CustomerNote & { customerId: string }): CustomerNote => ({
  id: row.id,
  body: row.body,
  author: row.author,
  canEdit: row.canEdit,
  createdAt: row.createdAt,
  updatedAt: row.updatedAt,
});

export function listNotes(customerId: string, page: number, pageSize: number): Page<CustomerNote> {
  const rows = notes
    .filter((note) => note.customerId === customerId)
    .map(strip)
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt) || b.id - a.id);
  return paginate(rows, page, pageSize);
}

export function createNote(customerId: string, body: string, now: string): CustomerNote {
  const note = {
    customerId,
    id: nextNoteId++,
    body,
    author: { id: MOCK_STAFF.id, name: MOCK_STAFF.name },
    canEdit: true,
    createdAt: now,
    updatedAt: now,
  };
  notes = [...notes, note];
  return strip(note);
}

export type NoteOutcome =
  { ok: true; note: CustomerNote } | { ok: false; reason: "not_found" | "forbidden" };

export function updateNote(customerId: string, id: number, body: string, now: string): NoteOutcome {
  const before = notes.find((note) => note.customerId === customerId && note.id === id);
  if (!before) return { ok: false, reason: "not_found" };
  if (!before.canEdit) return { ok: false, reason: "forbidden" };
  const next = { ...before, body, updatedAt: now };
  notes = notes.map((note) => (note === before ? next : note));
  return { ok: true, note: strip(next) };
}

export function removeNote(customerId: string, id: number): "ok" | "not_found" | "forbidden" {
  const before = notes.find((note) => note.customerId === customerId && note.id === id);
  if (!before) return "not_found";
  if (!before.canEdit) return "forbidden";
  notes = notes.filter((note) => note !== before);
  return "ok";
}

const numericId = (id: string) => Number(id.replace(/\D/g, "")) || 0;

/** The customer's appointments of the fixtures, newest start first, as the API pages them. */
export function listAppointments(
  customerId: string,
  page: number,
  pageSize = CUSTOMER_APPOINTMENTS_PAGE_SIZE,
): Page<CustomerAppointmentRow> {
  const rows = APPOINTMENTS.filter((a) => a.customer.id === customerId)
    .map((a): CustomerAppointmentRow => {
      const specialist = SPECIALISTS.find((s) => s.id === a.specialistId);
      return {
        id: numericId(a.id),
        start: a.start,
        end: a.end,
        status: a.status,
        specialist: { id: numericId(a.specialistId), name: specialist?.name ?? "" },
        service: { id: numericId(a.serviceId), name: a.service },
        location: { id: numericId(a.location.id), name: a.location.name },
        price: a.price,
      };
    })
    .sort((a, b) => Date.parse(b.start) - Date.parse(a.start) || b.id - a.id);
  return paginate(rows, page, pageSize);
}
