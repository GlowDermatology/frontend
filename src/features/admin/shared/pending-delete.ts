import type { ToastDismissReason } from "@/components/ui/toast-queue";

/**
 * Deferred deletes with an undo window (banners, categories): the row is hidden at once, a toast
 * offers the undo for `UNDO_WINDOW_MS`, and the real DELETE is sent only when the toast goes
 * away for any reason but its action. Pure parts only: the reducer over the hidden keys, the
 * dismiss decision and the body of the `pagehide` beacon (`POST /admin/pending-deletes`).
 */

export const UNDO_WINDOW_MS = 8_000;

/** Where the `pagehide` beacon goes (`app/admin/(panel)/pending-deletes/route.ts`). */
export const PENDING_DELETES_PATH = "/admin/pending-deletes";

/** Keys of the rows hidden while their delete is pending, in the order they were deleted. */
export type HiddenKeys = ReadonlyArray<string>;

export type PendingAction = { type: "hide"; key: string } | { type: "restore"; key: string };

/** `hide` adds a key once; `restore` removes it. Returns the same array when nothing changes. */
export function pendingReducer(state: HiddenKeys, action: PendingAction): HiddenKeys {
  if (action.type === "hide") {
    return state.includes(action.key) ? state : [...state, action.key];
  }
  return state.includes(action.key) ? state.filter((key) => key !== action.key) : state;
}

/** The rows that are not hidden, in their own order (so an undone row returns to its place). */
export function visibleRows<T>(
  rows: ReadonlyArray<T>,
  hidden: HiddenKeys,
  keyOf: (row: T) => string,
): ReadonlyArray<T> {
  return hidden.length === 0 ? rows : rows.filter((row) => !hidden.includes(keyOf(row)));
}

/** `action` (the undo) cancels the delete; a timeout, the close button and an eviction commit it. */
export function dismissOutcome(reason: ToastDismissReason): "undo" | "commit" {
  return reason === "action" ? "undo" : "commit";
}

/** What can be deleted through the undo window; the attribute kinds are keyed by slug, a customer tag by its id. */
export const PENDING_KINDS = [
  "banner",
  "category",
  "brand",
  "skin-type",
  "concern",
  "customer-tag",
] as const;
export type PendingKind = (typeof PENDING_KINDS)[number];

export interface PendingDeleteItem {
  kind: PendingKind;
  /** The banner id or the category slug. */
  id: string;
}

/** At most this many deletes in one beacon (more cannot be pending inside one undo window). */
export const MAX_BEACON_ITEMS = 20;

export function buildBeaconBody(csrf: string, items: ReadonlyArray<PendingDeleteItem>): string {
  return JSON.stringify({ csrf, items });
}

/** A beacon body, or `null` when it is not exactly the shape `buildBeaconBody` writes. */
export function parseBeaconBody(text: string): { csrf: string; items: PendingDeleteItem[] } | null {
  if (text.length === 0 || text.length > 8_192) return null;
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return null;
  }
  if (typeof value !== "object" || value === null) return null;
  const { csrf, items } = value as { csrf?: unknown; items?: unknown };
  if (typeof csrf !== "string" || csrf.length === 0 || csrf.length > 256) return null;
  if (!Array.isArray(items) || items.length === 0 || items.length > MAX_BEACON_ITEMS) return null;
  const parsed: PendingDeleteItem[] = [];
  for (const item of items as unknown[]) {
    if (typeof item !== "object" || item === null) return null;
    const { kind, id } = item as { kind?: unknown; id?: unknown };
    if (!(PENDING_KINDS as ReadonlyArray<unknown>).includes(kind)) return null;
    if (typeof id !== "string" || id.length === 0 || id.length > 64) return null;
    parsed.push({ kind: kind as PendingKind, id });
  }
  return { csrf, items: parsed };
}
