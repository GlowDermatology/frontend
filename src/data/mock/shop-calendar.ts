import { formatMinutes, minutesOfDay, tashkentMinutes, tashkentStart } from "@/domain/appointment";
import type { ShopCalendar, ShopCalendarDay } from "@/domain/shop-account";
import { addDays } from "@/lib/format";

import { appointmentsOn, isClosedDay } from "./appointments";

/**
 * The storefront calendar for the mock data source, derived from the admin
 * mock's slot logic: Sundays are closed (`off`), the working day is 09:00-18:00
 * on a 30-minute grid, and a start is free when it is still ahead and does not
 * overlap one of the specialist's held visits of that day (seeded, so stable
 * per day). Mirrors `specialists/{id}/calendar/`: `full` = working, nothing free.
 */

const OPEN = "09:00";
const CLOSE = "18:00";
const STEP = 30;
/** Booking horizon of the API: `next_free` searches this many days from today. */
const HORIZON = 30;

function mockSpecialistKey(specialistId: number): string {
  return `s-${((specialistId - 1) % 3) + 1}`;
}

function freeStarts(day: string, specialistKey: string, durationMin: number, now: Date): string[] {
  const busy = appointmentsOn(day)
    .filter(
      (item) =>
        item.specialistId === specialistKey &&
        (item.status === "requested" || item.status === "confirmed"),
    )
    .map((item) => ({ from: tashkentMinutes(item.start), to: tashkentMinutes(item.end) }));
  const open = minutesOfDay(OPEN);
  const close = minutesOfDay(CLOSE);
  const starts: string[] = [];
  for (let start = open; start + durationMin <= close; start += STEP) {
    const end = start + durationMin;
    if (new Date(tashkentStart(day, formatMinutes(start))) <= now) continue;
    if (busy.some((item) => start < item.to && item.from < end)) continue;
    starts.push(formatMinutes(start));
  }
  return starts;
}

function dayOf(
  day: string,
  specialistKey: string,
  durationMin: number,
  now: Date,
): ShopCalendarDay {
  if (isClosedDay(day)) return { date: day, status: "off", freeCount: 0, firstSlot: null };
  const starts = freeStarts(day, specialistKey, durationMin, now);
  return starts.length === 0
    ? { date: day, status: "full", freeCount: 0, firstSlot: null }
    : { date: day, status: "available", freeCount: starts.length, firstSlot: starts[0] ?? null };
}

export function mockCalendar(input: {
  specialistId: number;
  serviceId: number;
  locationId: number;
  from: string;
  to: string;
  today: string;
  now?: Date;
  durationMin?: number;
}): ShopCalendar {
  const now = input.now ?? new Date();
  const durationMin = input.durationMin ?? 30;
  const key = mockSpecialistKey(input.specialistId);
  const days: ShopCalendarDay[] = [];
  for (let day = input.from; day <= input.to && days.length < 31; day = addDays(day, 1)) {
    if (day < input.today || day > addDays(input.today, HORIZON)) continue;
    days.push(dayOf(day, key, durationMin, now));
  }
  let nextFree: ShopCalendar["nextFree"] = null;
  for (let index = 0; index <= HORIZON && !nextFree; index += 1) {
    const day = addDays(input.today, index);
    const first = isClosedDay(day) ? undefined : freeStarts(day, key, durationMin, now)[0];
    if (first) nextFree = { date: day, startAt: tashkentStart(day, first), time: first };
  }
  return {
    specialistId: input.specialistId,
    locationId: input.locationId,
    serviceId: input.serviceId,
    durationMin,
    days,
    nextFree,
  };
}
