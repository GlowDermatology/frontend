import { describe, expect, it } from "vitest";

import { customerFilterParams, mapCustomerCard } from "@/data/api/mappers/customers";
import {
  customerTagCreateBody,
  customerTagPatchBody,
  mapCustomerAppointment,
  mapCustomerNote,
  mapCustomerTag,
} from "@/data/api/mappers/customer-crm";
import type { ApiCustomerCard, ApiCustomerNote, ApiCustomerTag } from "@/data/api/types";
import { customerCrmSchemas } from "@/data/customer-crm.schema";
import deletedFixture from "@/data/api/__fixtures__/customer-deleted.json";
import {
  CUSTOMER_TAG_COLORS,
  MAX_CUSTOMER_TAGS,
  NOTE_MAX,
  appointmentDayHref,
  canEditNote,
  noteEdited,
  noteProblem,
  notesReducer,
  parseTagSlug,
  sameTagSet,
  sortNotes,
  tagColorClasses,
  tagLabel,
  toggleTagId,
  type CustomerNote,
} from "@/domain/customer-crm";

import { customerListHref, hasActiveCustomerFilters, parseCustomerQuery } from "./query";

const note = (id: number, createdAt: string, patch: Partial<CustomerNote> = {}): CustomerNote => ({
  id,
  body: `note ${id}`,
  author: { id: 1, name: "Admin" },
  canEdit: true,
  createdAt,
  updatedAt: createdAt,
  ...patch,
});

describe("tag colours", () => {
  it("maps each of the six colours to a dot and a soft fill, all on tokens", () => {
    expect(CUSTOMER_TAG_COLORS).toHaveLength(6);
    for (const color of CUSTOMER_TAG_COLORS) {
      const { dot, soft } = tagColorClasses(color);
      expect(dot).toMatch(/^bg-(gold|success|danger|tag-(blue|purple|gray))$/);
      expect(soft).toMatch(/^bg-(gold-soft|success-soft|danger-soft|tag-(blue|purple|gray)-soft)$/);
    }
    expect(tagColorClasses("green").dot).toBe("bg-success");
    expect(tagColorClasses("red").soft).toBe("bg-danger-soft");
  });

  it("falls back to gray for a colour a newer API adds", () => {
    expect(tagColorClasses("teal")).toEqual(tagColorClasses("gray"));
  });

  it("labels a tag in the admin language, falling back to Uzbek", () => {
    const tag = { name: { uz: "Allergiya", ru: "Аллергия", en: "" } };
    expect(tagLabel(tag, "ru")).toBe("Аллергия");
    expect(tagLabel(tag, "en")).toBe("Allergiya");
    expect(tagLabel(tag, "uz")).toBe("Allergiya");
  });
});

describe("a customer's tag set", () => {
  it("toggles an id and stops at the limit", () => {
    expect(toggleTagId([1, 2], 3)).toEqual([1, 2, 3]);
    expect(toggleTagId([1, 2], 2)).toEqual([1]);
    const full = Array.from({ length: MAX_CUSTOMER_TAGS }, (_, i) => i + 1);
    expect(toggleTagId(full, 99)).toEqual(full);
  });

  it("compares sets whatever the order", () => {
    expect(sameTagSet([1, 2, 3], [3, 1, 2])).toBe(true);
    expect(sameTagSet([1, 2], [1, 2, 3])).toBe(false);
    expect(sameTagSet([], [])).toBe(true);
  });
});

describe("notes", () => {
  it("validates the body: trimmed, 1..2000", () => {
    expect(noteProblem("   ")).toBe("empty");
    expect(noteProblem("")).toBe("empty");
    expect(noteProblem(" ok ")).toBeNull();
    expect(noteProblem("x".repeat(NOTE_MAX))).toBeNull();
    expect(noteProblem("x".repeat(NOTE_MAX + 1))).toBe("tooLong");
    // Padding does not count against the limit.
    expect(noteProblem(`  ${"x".repeat(NOTE_MAX)}  `)).toBeNull();
  });

  it("keeps the timeline newest first and replaces by id", () => {
    const a = note(1, "2026-10-10T10:00:00+05:00");
    const b = note(2, "2026-10-12T10:00:00+05:00");
    const c = note(3, "2026-10-12T10:00:00+05:00");
    expect(sortNotes([a, b, c]).map((n) => n.id)).toEqual([3, 2, 1]);
    let state = notesReducer([], { type: "replace", notes: [a, b] });
    expect(state.map((n) => n.id)).toEqual([2, 1]);
    state = notesReducer(state, { type: "added", note: c });
    expect(state.map((n) => n.id)).toEqual([3, 2, 1]);
    state = notesReducer(state, { type: "updated", note: { ...b, body: "changed" } });
    expect(state.find((n) => n.id === 2)?.body).toBe("changed");
    expect(state).toHaveLength(3);
    // A repeated add never duplicates.
    expect(notesReducer(state, { type: "added", note: c })).toHaveLength(3);
    state = notesReducer(state, { type: "removed", id: 3 });
    expect(state.map((n) => n.id)).toEqual([2, 1]);
    expect(notesReducer(state, { type: "removed", id: 99 })).toEqual(state);
  });

  it("follows the server's can_edit for who may change a note", () => {
    expect(canEditNote(note(1, "2026-10-10T10:00:00+05:00"))).toBe(true);
    expect(canEditNote(note(2, "2026-10-10T10:00:00+05:00", { canEdit: false }))).toBe(false);
  });

  it("flags a note changed after it was written", () => {
    expect(noteEdited(note(1, "2026-10-10T10:00:00+05:00"))).toBe(false);
    expect(
      noteEdited(note(1, "2026-10-10T10:00:00+05:00", { updatedAt: "2026-10-10T10:05:00+05:00" })),
    ).toBe(true);
  });

  it("maps the API note, with and without an author", () => {
    const api: ApiCustomerNote = {
      id: 4,
      body: "hello",
      author: { id: 2, display_name: "Nodira" },
      can_edit: false,
      created_at: "2026-10-10T10:00:00+05:00",
      updated_at: "2026-10-10T10:00:00+05:00",
    };
    expect(mapCustomerNote(api)).toEqual({
      id: 4,
      body: "hello",
      author: { id: 2, name: "Nodira" },
      canEdit: false,
      createdAt: "2026-10-10T10:00:00+05:00",
      updatedAt: "2026-10-10T10:00:00+05:00",
    });
    expect(mapCustomerNote({ ...api, author: null }).author).toBeNull();
  });
});

describe("customer CRM schemas", () => {
  const en = customerCrmSchemas.en;

  it("accepts a note of 1..2000 trimmed characters and answers in the language", () => {
    expect(en.note.safeParse("  hi  ")).toMatchObject({ success: true, data: "hi" });
    const empty = en.note.safeParse("   ");
    expect(empty.success).toBe(false);
    expect(empty.error?.issues[0]?.message).toBe("Enter the note text.");
    expect(
      customerCrmSchemas.ru.note.safeParse("x".repeat(NOTE_MAX + 1)).error?.issues[0]?.message,
    ).toContain("2");
  });

  it("validates a tag like the API: uz 2..40, ru / en optional, a slug and a colour", () => {
    const valid = { slug: "vip", name: { uz: "VIP", ru: "", en: "" }, color: "gold" };
    expect(en.tagForm.safeParse(valid).success).toBe(true);
    expect(en.tagForm.safeParse({ ...valid, name: { ...valid.name, uz: "A" } }).success).toBe(
      false,
    );
    expect(en.tagForm.safeParse({ ...valid, slug: "Not Valid" }).success).toBe(false);
    expect(en.tagForm.safeParse({ ...valid, slug: "order" }).success).toBe(false);
    expect(en.tagForm.safeParse({ ...valid, color: "pink" }).success).toBe(false);
    expect(
      en.tagForm.safeParse({ ...valid, name: { ...valid.name, en: "x".repeat(41) } }).success,
    ).toBe(false);
    expect(en.tagEdit.safeParse({ name: valid.name, color: "red" }).success).toBe(true);
  });

  it("limits a customer to 20 tags", () => {
    expect(en.tagIds.safeParse(Array.from({ length: 20 }, (_, i) => i + 1)).success).toBe(true);
    expect(en.tagIds.safeParse(Array.from({ length: 21 }, (_, i) => i + 1)).success).toBe(false);
    expect(en.tagIds.safeParse([]).success).toBe(true);
  });
});

describe("customer CRM mappers", () => {
  const apiTag: ApiCustomerTag = {
    id: 3,
    slug: "vip",
    name: { uz: "VIP", ru: "VIP", en: "VIP" },
    color: "gold",
    position: 0,
  };

  it("maps a tag, and shows an unknown colour as gray", () => {
    expect(mapCustomerTag(apiTag)).toEqual(apiTag);
    expect(mapCustomerTag({ ...apiTag, color: "teal" as ApiCustomerTag["color"] }).color).toBe(
      "gray",
    );
  });

  it("builds the tag bodies: the slug only on create", () => {
    const form = { slug: "vip", name: { uz: "VIP", ru: "", en: "" }, color: "gold" as const };
    expect(customerTagCreateBody(form)).toEqual(form);
    expect(customerTagPatchBody(form)).toEqual({ color: "gold", name: form.name });
  });

  it("maps an appointment of the history", () => {
    expect(
      mapCustomerAppointment({
        id: 9,
        start: "2026-10-26T10:00:00+05:00",
        end: "2026-10-26T10:30:00+05:00",
        status: "attended",
        specialist: { id: 1, name: "Nodira" },
        service: { id: 2, name: "Consultation" },
        location: { id: 3, name: "Main" },
        price: 150_000,
      }),
    ).toMatchObject({
      id: 9,
      status: "attended",
      price: 150_000,
      service: { name: "Consultation" },
    });
    expect(appointmentDayHref("2026-10-26T10:00:00+05:00")).toBe(
      "/admin/appointments?date=2026-10-26",
    );
  });

  it("puts the tags on the customer card, none for an API without them", () => {
    const card = mapCustomerCard({
      ...deletedFixture,
      tags: [apiTag],
    } as unknown as ApiCustomerCard);
    expect(card.tags).toEqual([apiTag]);
    const legacy = { ...deletedFixture, tags: undefined } as unknown as ApiCustomerCard;
    expect(mapCustomerCard(legacy).tags).toEqual([]);
  });

  it("sends the tag filter to the list endpoint", () => {
    expect(customerFilterParams({ sort: "registered_desc", tag: "vip" }).tag).toBe("vip");
    expect(customerFilterParams({ sort: "registered_desc" }).tag).toBeUndefined();
  });
});

describe("customers list tag filter in the URL", () => {
  it("parses a valid slug and drops anything the API would refuse", () => {
    expect(parseTagSlug("vip")).toBe("vip");
    expect(parseTagSlug("long-term-2")).toBe("long-term-2");
    expect(parseTagSlug("")).toBeUndefined();
    expect(parseTagSlug("x")).toBeUndefined();
    expect(parseTagSlug("Has Space")).toBeUndefined();
    expect(parseTagSlug("a".repeat(41))).toBeUndefined();
    expect(parseTagSlug(undefined)).toBeUndefined();
    expect(parseCustomerQuery({ tag: "vip" }).tag).toBe("vip");
    expect(parseCustomerQuery({ tag: "%%" }).tag).toBeUndefined();
  });

  it("keeps the tag in the links and counts it as an active filter", () => {
    const query = parseCustomerQuery({ tag: "vip", page: "2" });
    expect(customerListHref(query)).toBe("/admin/customers?tag=vip&page=2");
    expect(hasActiveCustomerFilters(query)).toBe(true);
    expect(hasActiveCustomerFilters(parseCustomerQuery({}))).toBe(false);
  });
});
