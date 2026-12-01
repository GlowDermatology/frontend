import { describe, expect, it } from "vitest";

import { mockCalendar } from "./shop-calendar";

const input = {
  specialistId: 1,
  serviceId: 1,
  locationId: 1,
  from: "2026-12-02",
  to: "2026-12-31",
  today: "2026-12-02",
  now: new Date("2026-12-02T03:00:00Z"),
};

describe("mockCalendar", () => {
  it("is stable, covers the range and marks Sundays off", () => {
    const calendar = mockCalendar(input);
    expect(mockCalendar(input)).toEqual(calendar);
    expect(calendar.days).toHaveLength(30);
    const sunday = calendar.days.find((day) => day.date === "2026-12-06");
    expect(sunday).toMatchObject({ status: "off", freeCount: 0, firstSlot: null });
    const open = calendar.days.filter((day) => day.status === "available");
    expect(open.length).toBeGreaterThan(0);
    for (const day of open) {
      expect(day.freeCount).toBeGreaterThan(0);
      expect(day.firstSlot).toMatch(/^\d{2}:\d{2}$/);
    }
  });

  it("answers next_free as the first free time", () => {
    const calendar = mockCalendar(input);
    const first = calendar.days.find((day) => day.status === "available");
    expect(calendar.nextFree).toMatchObject({ date: first?.date, time: first?.firstSlot });
  });

  it("clamps the days to today and the horizon", () => {
    const calendar = mockCalendar({ ...input, from: "2026-11-25", to: "2027-02-10" });
    expect(calendar.days[0]?.date).toBe("2026-12-02");
    expect(calendar.days.length).toBeLessThanOrEqual(31);
  });
});
