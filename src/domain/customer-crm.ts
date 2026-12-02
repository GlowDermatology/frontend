import type { AppointmentStatus } from "./appointment";
import { CATEGORY_SLUG_PATTERN, isReservedCategorySlug, moveItem, suggestSlug } from "./category";

/**
 * Customer CRM (backend B5): staff tags, staff notes and the customer's appointment history.
 */

/* --- Tags --- */

export const CUSTOMER_TAG_COLORS = ["gold", "green", "blue", "red", "purple", "gray"] as const;
export type CustomerTagColor = (typeof CUSTOMER_TAG_COLORS)[number];

export interface CustomerTag {
  id: number;
  slug: string;
  name: { uz: string; ru: string; en: string };
  color: CustomerTagColor;
  position: number;
}

/** The API takes at most this many tags per customer (`PUT customers/{id}/tags/`). */
export const MAX_CUSTOMER_TAGS = 20;
/** `name` of a tag: `uz` 2..40 (required), `ru` / `en` ≤ 40. */
export const TAG_NAME_MAX = 40;
export const TAG_NAME_UZ_MIN = 2;

export const CUSTOMER_TAG_SLUG_PATTERN = CATEGORY_SLUG_PATTERN;
export const isReservedTagSlug = isReservedCategorySlug;
export const suggestTagSlug = suggestSlug;
export const moveTag = moveItem;

/**
 * Tailwind classes of a tag colour: the dot and the soft chip fill. Colours come from the `--gd-*`
 * tokens (gold, success, danger and the tag tokens), so both themes read well; the label stays in
 * ink on the chip and the dot carries the colour.
 */
export const TAG_COLOR_CLASSES: Readonly<Record<CustomerTagColor, { dot: string; soft: string }>> =
  {
    gold: { dot: "bg-gold", soft: "bg-gold-soft" },
    green: { dot: "bg-success", soft: "bg-success-soft" },
    blue: { dot: "bg-tag-blue", soft: "bg-tag-blue-soft" },
    red: { dot: "bg-danger", soft: "bg-danger-soft" },
    purple: { dot: "bg-tag-purple", soft: "bg-tag-purple-soft" },
    gray: { dot: "bg-tag-gray", soft: "bg-tag-gray-soft" },
  };

export function isTagColor(value: string): value is CustomerTagColor {
  return (CUSTOMER_TAG_COLORS as ReadonlyArray<string>).includes(value);
}

/** The classes of a colour; an unknown colour (a newer API) falls back to gray. */
export function tagColorClasses(color: string): { dot: string; soft: string } {
  return TAG_COLOR_CLASSES[isTagColor(color) ? color : "gray"];
}

/** The tag's name in the admin language, falling back to Uzbek (the required one). */
export function tagLabel(tag: Pick<CustomerTag, "name">, locale: "uz" | "ru" | "en"): string {
  return tag.name[locale].trim() || tag.name.uz;
}

/** Adds the id when absent (up to `MAX_CUSTOMER_TAGS`), removes it when present. */
export function toggleTagId(ids: ReadonlyArray<number>, id: number): number[] {
  if (ids.includes(id)) return ids.filter((item) => item !== id);
  return ids.length >= MAX_CUSTOMER_TAGS ? [...ids] : [...ids, id];
}

/** Whether two id sets hold the same tags, whatever the order. */
export function sameTagSet(a: ReadonlyArray<number>, b: ReadonlyArray<number>): boolean {
  return a.length === b.length && a.every((id) => b.includes(id));
}

/** Rows with `position` set from their place in the array. */
export function tagsWithPositions<T extends { position: number }>(items: ReadonlyArray<T>): T[] {
  return items.map((item, position) => ({ ...item, position }));
}

/** The tags of the list filter `customers/?tag=<slug>`: a slug as the API takes it, or nothing. */
export function parseTagSlug(value: string | undefined): string | undefined {
  return value && CUSTOMER_TAG_SLUG_PATTERN.test(value) ? value : undefined;
}

/* --- Notes --- */

export const NOTE_MAX = 2000;

export interface CustomerNote {
  id: number;
  body: string;
  author: { id: number; name: string } | null;
  /** The signed-in staff member may edit or delete it (its author, a manager, a superuser). */
  canEdit: boolean;
  createdAt: string;
  updatedAt: string;
}

/** Why a note body cannot be sent: empty after trimming, or over the limit. */
export function noteProblem(body: string): "empty" | "tooLong" | null {
  const trimmed = body.trim();
  if (trimmed.length === 0) return "empty";
  return trimmed.length > NOTE_MAX ? "tooLong" : null;
}

/** The edited flag: the note was changed after it was written. */
export function noteEdited(note: Pick<CustomerNote, "createdAt" | "updatedAt">): boolean {
  return Date.parse(note.updatedAt) - Date.parse(note.createdAt) > 1000;
}

/** Newest first (`created_at` desc, then id desc). */
export function sortNotes(notes: ReadonlyArray<CustomerNote>): CustomerNote[] {
  return [...notes].sort(
    (a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt) || b.id - a.id,
  );
}

export type NotesAction =
  | { type: "added"; note: CustomerNote }
  | { type: "updated"; note: CustomerNote }
  | { type: "removed"; id: number }
  | { type: "replace"; notes: CustomerNote[] };

/**
 * The notes timeline's state: an action's answer applied to the list (an added or updated note
 * replaces any row with its id, the list stays newest first, a removed id leaves it).
 */
export function notesReducer(
  state: ReadonlyArray<CustomerNote>,
  action: NotesAction,
): CustomerNote[] {
  switch (action.type) {
    case "added":
    case "updated":
      return sortNotes([...state.filter((n) => n.id !== action.note.id), action.note]);
    case "removed":
      return state.filter((n) => n.id !== action.id);
    case "replace":
      return sortNotes(action.notes);
  }
}

/** Whether the staff member may edit or delete the note: the server's `can_edit` is the rule. */
export function canEditNote(note: Pick<CustomerNote, "canEdit">): boolean {
  return note.canEdit;
}

/* --- Appointment history --- */

export interface CustomerAppointmentRow {
  id: number;
  start: string;
  end: string;
  status: AppointmentStatus;
  specialist: { id: number; name: string };
  service: { id: number; name: string };
  location: { id: number; name: string };
  price: number;
}

/** Page size of the card's appointments tab (`customers/{id}/appointments/`: 20 | 50). */
export const CUSTOMER_APPOINTMENTS_PAGE_SIZE = 20;
export const CUSTOMER_NOTES_PAGE_SIZE = 20;

/** The board's day view of an appointment's day (`start` is `…+05:00`, the Tashkent day). */
export function appointmentDayHref(start: string): string {
  return `/admin/appointments?date=${start.slice(0, 10)}`;
}
