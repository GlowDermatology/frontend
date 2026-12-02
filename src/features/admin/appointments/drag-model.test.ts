import { describe, expect, it } from "vitest";

import type { DayAppointment } from "@/data/appointments";

import {
  canDragVisit,
  columnAt,
  columnOf,
  dragStep,
  dragVisitOf,
  evaluateDrop,
  minuteAt,
  snapMinutes,
  type DragColumn,
  type DragVisit,
} from "./drag-model";

const NOW = Date.parse("2026-10-26T08:00:00+05:00");
const DATE = "2026-10-27";
const FRAME = { start: 9 * 60, end: 18 * 60 };

const visit: DragVisit = {
  id: "a1",
  specialistId: "s1",
  date: DATE,
  startMin: 10 * 60,
  durationMin: 45,
  locationId: "l1",
  serviceId: "sv1",
  service: "Peeling",
};

const column = (patch: Partial<DragColumn> = {}): DragColumn => ({
  key: "s1",
  date: DATE,
  specialistId: "s1",
  workingHours: { start: "09:00", end: "18:00" },
  blocks: [{ from: 13 * 60, to: 14 * 60 }],
  busy: [
    { id: "a1", from: 10 * 60, to: 10 * 60 + 45 },
    { id: "b2", from: 15 * 60, to: 16 * 60 },
  ],
  locationId: "l1",
  ...patch,
});

const drop = (minute: number, patch: Partial<Parameters<typeof evaluateDrop>[0]> = {}) =>
  evaluateDrop({ visit, column: column(), minute, workspace: "admin", nowMs: NOW, ...patch });

describe("snapping and hit-testing", () => {
  it("snaps to the step grid", () => {
    expect(snapMinutes(607, 15)).toBe(600);
    expect(snapMinutes(608, 15)).toBe(615);
    expect(snapMinutes(0, 15)).toBe(0);
  });

  it("raises a fine booking step to a multiple of 15, keeps a coarser one", () => {
    expect(dragStep(5)).toBe(15);
    expect(dragStep(10)).toBe(20);
    expect(dragStep(15)).toBe(15);
    expect(dragStep(30)).toBe(30);
    expect(dragStep(undefined)).toBe(15);
  });

  it("turns a block's top edge into a snapped start minute", () => {
    // 88px per hour, column starts at y=100, block inset 2px: 09:00 + 150px ≈ 10:42 → 10:45.
    expect(minuteAt(100 + 2 + 150, 100, FRAME, 88, 15, 2)).toBe(10 * 60 + 45);
    expect(minuteAt(102, 100, FRAME, 88, 15, 2)).toBe(9 * 60);
    // Above the window: negative offsets give earlier minutes (refused later as outside hours).
    expect(minuteAt(50, 100, FRAME, 60, 15)).toBeLessThan(9 * 60);
  });

  it("finds the column under x, the nearest within the slack, else none", () => {
    const columns = [
      { key: "s1", left: 0, right: 200 },
      { key: "s2", left: 200, right: 400 },
    ];
    expect(columnAt(columns, 50)).toBe("s1");
    expect(columnAt(columns, 250)).toBe("s2");
    expect(columnAt(columns, 410, 24)).toBe("s2");
    expect(columnAt(columns, 450, 24)).toBeNull();
    expect(columnAt([], 10, 24)).toBeNull();
  });
});

describe("evaluateDrop", () => {
  it("accepts a free slot and keeps the duration", () => {
    const target = drop(11 * 60);
    expect(target).toMatchObject({ valid: true, reason: null, time: "11:00", from: 660, to: 705 });
    expect(target.to - target.from).toBe(visit.durationMin);
  });

  it("treats the original slot as a no-op", () => {
    expect(drop(10 * 60)).toMatchObject({ valid: false, noop: true, reason: "same" });
  });

  it("allows overlapping the visit's own old slot, refuses other visits and breaks", () => {
    expect(drop(10 * 60 + 15).valid).toBe(true);
    expect(drop(15 * 60 + 30)).toMatchObject({ valid: false, reason: "overlap" });
    expect(drop(14 * 60 + 30 + 0)).toMatchObject({ valid: false, reason: "overlap" });
    expect(drop(13 * 60 + 30)).toMatchObject({ valid: false, reason: "blocked" });
    // Touching is fine: 14:00–14:45 and 16:00–16:45.
    expect(drop(14 * 60).valid).toBe(true);
    expect(drop(16 * 60).valid).toBe(true);
  });

  it("refuses starts outside the working hours, including an end past closing", () => {
    expect(drop(8 * 60 + 45)).toMatchObject({ valid: false, reason: "outside_hours" });
    expect(drop(17 * 60 + 30)).toMatchObject({ valid: false, reason: "outside_hours" });
    expect(drop(17 * 60 + 15).valid).toBe(true);
    expect(drop(-30)).toMatchObject({ valid: false, reason: "outside" });
  });

  it("refuses a day off and the past", () => {
    expect(
      evaluateDrop({
        visit,
        column: column({ workingHours: null }),
        minute: 660,
        workspace: "admin",
        nowMs: NOW,
      }),
    ).toMatchObject({
      valid: false,
      reason: "day_off",
    });
    const later = Date.parse("2026-10-27T11:30:00+05:00");
    expect(drop(11 * 60, { nowMs: later })).toMatchObject({ valid: false, reason: "past" });
    expect(drop(11 * 60 + 30, { nowMs: later }).valid).toBe(true);
  });
});

describe("moving across columns", () => {
  const meta = {
    specialists: [
      { id: "s1", name: "A", role: "Dermatolog" as const, services: [] },
      {
        id: "s2",
        name: "B",
        role: "Kosmetolog" as const,
        services: [
          { id: "sv9", name: "Peeling", shortName: "P", durationMin: 45, price: 1 },
          { id: "sv8", name: "Laser", shortName: "L", durationMin: 30, price: 1 },
        ],
      },
    ],
    slotStepMin: 5,
  };
  const other = column({ key: "s2", specialistId: "s2", locationId: "l2", busy: [], blocks: [] });

  it("keeps the duration and the service, and takes the target's clinic", () => {
    const target = evaluateDrop({
      visit,
      column: other,
      minute: 660,
      workspace: "admin",
      nowMs: NOW,
      meta,
    });
    expect(target).toMatchObject({
      valid: true,
      specialistId: "s2",
      locationId: "l2",
      serviceId: "sv9",
      columnKey: "s2",
    });
    expect(target.to - target.from).toBe(45);
  });

  it("refuses a specialist without a matching service or clinic", () => {
    expect(
      evaluateDrop({
        visit: { ...visit, service: "Botox" },
        column: other,
        minute: 660,
        workspace: "admin",
        nowMs: NOW,
        meta,
      }),
    ).toMatchObject({ valid: false, reason: "no_service" });
    expect(
      evaluateDrop({
        visit: { ...visit, durationMin: 60 },
        column: other,
        minute: 660,
        workspace: "admin",
        nowMs: NOW,
        meta,
      }),
    ).toMatchObject({ valid: false, reason: "no_service" });
    expect(
      evaluateDrop({
        visit,
        column: { ...other, locationId: null },
        minute: 660,
        workspace: "admin",
        nowMs: NOW,
        meta,
      }),
    ).toMatchObject({ valid: false, reason: "no_clinic" });
  });

  it("checks the target specialist's own overlaps, not the old column's", () => {
    const busy = column({
      key: "s2",
      specialistId: "s2",
      locationId: "l2",
      busy: [{ id: "z", from: 660, to: 720 }],
      blocks: [],
    });
    expect(
      evaluateDrop({ visit, column: busy, minute: 660, workspace: "admin", nowMs: NOW, meta }),
    ).toMatchObject({
      valid: false,
      reason: "overlap",
    });
  });

  it("moves a visit to another day of the same specialist (week board), same clinic and service", () => {
    const tuesday = column({ key: "2026-10-28", date: "2026-10-28", busy: [], blocks: [] });
    const target = evaluateDrop({
      visit,
      column: tuesday,
      minute: 10 * 60,
      workspace: "admin",
      nowMs: NOW,
    });
    expect(target).toMatchObject({
      valid: true,
      noop: false,
      date: "2026-10-28",
      time: "10:00",
      serviceId: null,
      locationId: "l1",
    });
  });
});

describe("specialist workspace", () => {
  const own = column({ key: "2026-10-28", date: "2026-10-28", busy: [], blocks: [] });

  it("may move its own visit to another day or time", () => {
    expect(
      evaluateDrop({ visit, column: own, minute: 11 * 60, workspace: "specialist", nowMs: NOW })
        .valid,
    ).toBe(true);
  });

  it("may not move into another specialist's column", () => {
    const foreign = column({ key: "s2", specialistId: "s2" });
    expect(
      evaluateDrop({ visit, column: foreign, minute: 660, workspace: "specialist", nowMs: NOW }),
    ).toMatchObject({
      valid: false,
      reason: "own_column",
    });
  });

  it("sends a move to the day's other clinic to the dialog, which asks for the customer's agreement", () => {
    const elsewhere = column({ ...own, locationId: "l2" });
    expect(
      evaluateDrop({ visit, column: elsewhere, minute: 660, workspace: "specialist", nowMs: NOW }),
    ).toMatchObject({
      valid: false,
      reason: "other_clinic",
    });
    expect(
      evaluateDrop({ visit, column: elsewhere, minute: 660, workspace: "admin", nowMs: NOW }).valid,
    ).toBe(true);
  });

  it("drags only visits whose reschedule is allowed", () => {
    const confirmed = { status: "confirmed" as const, start: "2026-10-27T10:00:00+05:00" };
    expect(canDragVisit(confirmed, "admin", NOW)).toBe(true);
    expect(canDragVisit({ ...confirmed, status: "cancelled" }, "admin", NOW)).toBe(false);
    expect(canDragVisit({ ...confirmed, status: "attended" }, "admin", NOW)).toBe(false);
    expect(canDragVisit({ ...confirmed, allowedActions: ["attend"] }, "specialist", NOW)).toBe(
      false,
    );
    expect(
      canDragVisit({ ...confirmed, allowedActions: ["reschedule", "cancel"] }, "specialist", NOW),
    ).toBe(true);
    // Once started, a specialist can only mark attendance.
    expect(
      canDragVisit(
        { ...confirmed, allowedActions: ["reschedule", "attend"] },
        "specialist",
        Date.parse("2026-10-27T10:30:00+05:00"),
      ),
    ).toBe(false);
  });
});

describe("column and visit builders", () => {
  const appointment = (
    id: string,
    status: DayAppointment["status"],
    start: string,
    end: string,
    specialistId = "s1",
  ) => ({ id, status, start, end, specialistId }) as DayAppointment;

  it("builds a column from a specialist's schedule, counting only held visits of that day", () => {
    const specialist = {
      id: "s1",
      name: "A",
      role: "Dermatolog" as const,
      location: { id: "l1", name: "N", address: "x" },
      workingHours: { start: "09:00", end: "18:00" },
      blocks: [{ start: "13:00", end: "14:00", label: "Tanaffus", kind: "off" as const }],
    };
    const col = columnOf("s1", DATE, specialist, "s1", [
      appointment("a", "confirmed", "2026-10-27T10:00:00+05:00", "2026-10-27T10:45:00+05:00"),
      appointment("b", "cancelled", "2026-10-27T11:00:00+05:00", "2026-10-27T11:45:00+05:00"),
      appointment("c", "requested", "2026-10-28T11:00:00+05:00", "2026-10-28T11:45:00+05:00"),
      appointment("d", "confirmed", "2026-10-27T12:00:00+05:00", "2026-10-27T12:30:00+05:00", "s2"),
    ]);
    expect(col.busy).toEqual([{ id: "a", from: 600, to: 645 }]);
    expect(col.blocks).toEqual([{ from: 780, to: 840 }]);
    expect(col.locationId).toBe("l1");
    expect(
      columnOf("s1", DATE, { ...specialist, working: false }, "s1", []).workingHours,
    ).toBeNull();
    expect(columnOf("s1", DATE, undefined, "s1", []).workingHours).toBeNull();
  });

  it("reads the dragged visit's start, day and duration", () => {
    const v = dragVisitOf({
      ...appointment("a", "confirmed", "2026-10-27T10:30:00+05:00", "2026-10-27T11:15:00+05:00"),
      durationMin: 45,
      location: { id: "l1", name: "N", address: "x" },
      serviceId: "sv1",
      service: "Peeling",
    } as DayAppointment);
    expect(v).toMatchObject({ date: DATE, startMin: 630, durationMin: 45, locationId: "l1" });
  });
});
