import type { ShopCalendar, ShopCalendarDay } from "@/domain/shop-account";
import { addDays } from "@/lib/format";

/**
 * Pure rules of the booking calendar: the date strip's days, what each day chip
 * shows and says, and the "nearest free time" shortcut. The strip never blocks
 * booking: without calendar data a chip is `plain` and behaves as it always did.
 */

/** Days offered in the strip (today + 29). */
export const HORIZON_DAYS = 30;

export function stripDays(today: string): string[] {
  return Array.from({ length: HORIZON_DAYS }, (_, index) => addDays(today, index));
}

export function calendarRange(today: string): { from: string; to: string } {
  return { from: today, to: addDays(today, HORIZON_DAYS - 1) };
}

/** `plain` = no calendar data (loading failed or not loaded): the day is selectable as before. */
export type ChipKind = "plain" | "available" | "full" | "off";

export function chipKind(day: ShopCalendarDay | undefined): ChipKind {
  return day ? day.status : "plain";
}

/** Full and day-off chips stay focusable but cannot be picked (they explain themselves). */
export function isChipBlocked(kind: ChipKind): boolean {
  return kind === "full" || kind === "off";
}

export interface ChipCopy {
  freeTimes: (count: number) => string;
  full: string;
  off: string;
  fullAria: string;
  offAria: string;
}

/**
 * What a chip adds to its date: the visible `badge` ("Full", "Day off") and the
 * `status` the accessible name ends with ("5 free times", "full"). Available
 * days carry a dot instead of a badge.
 */
export function chipDescription(
  kind: ChipKind,
  freeCount: number,
  copy: ChipCopy,
): { badge: string | null; status: string | null } {
  if (kind === "available") return { badge: null, status: copy.freeTimes(freeCount) };
  if (kind === "full") return { badge: copy.full, status: copy.fullAria };
  if (kind === "off") return { badge: copy.off, status: copy.offAria };
  return { badge: null, status: null };
}

/** The accessible name of a chip: the date, then its status when the calendar knows one. */
export function chipAriaLabel(dateText: string, status: string | null): string {
  return status ? `${dateText}, ${status}` : dateText;
}

/**
 * The calendar's `next_free` as a selection, when its day is one of the strip's
 * (`null` = nothing free in the strip: the button is disabled with a reason).
 */
export function nearestSelection(
  calendar: Pick<ShopCalendar, "nextFree"> | null,
  days: ReadonlyArray<string>,
): { date: string; time: string } | null {
  const next = calendar?.nextFree;
  if (!next || !days.includes(next.date)) return null;
  return { date: next.date, time: next.time };
}

/** Index the calendar's days by date. */
export function calendarByDate(calendar: ShopCalendar | null): Map<string, ShopCalendarDay> {
  return new Map((calendar?.days ?? []).map((day) => [day.date, day]));
}
