import { describe, expect, it } from "vitest";

import { bookingCopy } from "../copy/booking";
import {
  calendarByDate,
  calendarRange,
  chipAriaLabel,
  chipDescription,
  chipKind,
  HORIZON_DAYS,
  isChipBlocked,
  nearestSelection,
  stripDays,
  type ChipKind,
} from "./calendar";

const day = (status: "available" | "full" | "off", freeCount = 0) => ({
  date: "2026-12-04",
  status,
  freeCount,
  firstSlot: status === "available" ? "10:30" : null,
});

describe("chip state", () => {
  it("is plain without calendar data and follows the status otherwise", () => {
    expect(chipKind(undefined)).toBe("plain");
    expect(chipKind(day("available", 5))).toBe("available");
    expect(chipKind(day("full"))).toBe("full");
    expect(chipKind(day("off"))).toBe("off");
  });

  it("blocks only full and day-off chips", () => {
    const kinds: ChipKind[] = ["plain", "available", "full", "off"];
    expect(kinds.map(isChipBlocked)).toEqual([false, false, true, true]);
  });

  it("describes each kind in every language", () => {
    for (const locale of ["uz", "ru", "en"] as const) {
      const copy = bookingCopy[locale].booking.calendar;
      expect(chipDescription("plain", 0, copy)).toEqual({ badge: null, status: null });
      expect(chipDescription("available", 5, copy)).toEqual({
        badge: null,
        status: copy.freeTimes(5),
      });
      expect(chipDescription("full", 0, copy)).toEqual({
        badge: copy.full,
        status: copy.fullAria,
      });
      expect(chipDescription("off", 0, copy)).toEqual({ badge: copy.off, status: copy.offAria });
    }
  });

  it("puts the free count into the accessible name", () => {
    const copy = bookingCopy.en.booking.calendar;
    const { status } = chipDescription("available", 5, copy);
    expect(chipAriaLabel("Thu 4 Dec", status)).toBe("Thu 4 Dec, 5 free times");
    expect(chipAriaLabel("Thu 4 Dec", chipDescription("available", 1, copy).status)).toBe(
      "Thu 4 Dec, 1 free time",
    );
    expect(chipAriaLabel("Thu 4 Dec", chipDescription("full", 0, copy).status)).toBe(
      "Thu 4 Dec, fully booked",
    );
    expect(chipAriaLabel("Thu 4 Dec", null)).toBe("Thu 4 Dec");
  });

  it("declines the Russian count", () => {
    const copy = bookingCopy.ru.booking.calendar;
    expect(copy.freeTimes(1)).toBe("1 свободное время");
    expect(copy.freeTimes(3)).toBe("3 свободных времени");
    expect(copy.freeTimes(5)).toBe("5 свободных времён");
  });

  it("indexes the calendar by date", () => {
    const byDate = calendarByDate({
      specialistId: 1,
      locationId: 1,
      serviceId: 1,
      durationMin: 30,
      days: [day("full")],
      nextFree: null,
    });
    expect(byDate.get("2026-12-04")?.status).toBe("full");
    expect(calendarByDate(null).size).toBe(0);
  });
});

describe("strip range", () => {
  it("covers today and the next 29 days", () => {
    const days = stripDays("2026-12-02");
    expect(days).toHaveLength(HORIZON_DAYS);
    expect(days[0]).toBe("2026-12-02");
    expect(days.at(-1)).toBe("2026-12-31");
    expect(calendarRange("2026-12-02")).toEqual({ from: "2026-12-02", to: "2026-12-31" });
  });
});

describe("nearestSelection", () => {
  const days = stripDays("2026-12-02");
  const nextFree = (date: string, time = "10:30") => ({
    nextFree: { date, startAt: `${date}T${time}:00+05:00`, time },
  });

  it("selects the day and time of next_free", () => {
    expect(nearestSelection(nextFree("2026-12-04"), days)).toEqual({
      date: "2026-12-04",
      time: "10:30",
    });
  });

  it("is null without a calendar, without a free time, or beyond the strip", () => {
    expect(nearestSelection(null, days)).toBeNull();
    expect(nearestSelection({ nextFree: null }, days)).toBeNull();
    expect(nearestSelection(nextFree("2027-02-01"), days)).toBeNull();
  });
});
