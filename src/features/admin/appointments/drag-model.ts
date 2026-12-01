import {
  formatMinutes,
  holdsSlot,
  minutesOfDay,
  tashkentMinutes,
  tashkentStart,
  visitActions,
  type Specialist,
  type BookingMeta,
} from "@/domain/appointment";
import { toLocalIsoDate } from "@/lib/format";

import type { DayAppointment } from "@/data/appointments";

import type { Span, TimeWindow } from "./layout";

/**
 * Pure geometry and rules of dragging a visit to a new time (day board: across specialists;
 * week board: across days). Kept free of React and the DOM so it is unit-tested
 * (`drag-model.test.ts`); the pointer plumbing lives in `use-visit-drag.ts`.
 */

/** Pointer travel before a press becomes a drag, px (below it the click opens the details). */
export const DRAG_THRESHOLD_PX = 6;
/** Touch: how long a still finger must rest before the visit lifts (so scrolling still works). */
export const LONG_PRESS_MS = 300;
/** The drag step when the booking step is finer than this (a 5-minute step is hard to hit). */
export const DRAG_STEP_MIN = 15;

/** Why a drop is refused (`null` = fine). `same` is the original slot: a no-op, not an error. */
export type DropReason =
  | "same"
  | "outside"
  | "past"
  | "day_off"
  | "outside_hours"
  | "blocked"
  | "overlap"
  | "own_column"
  | "no_service"
  | "no_clinic"
  | "other_clinic";

/** One drop target: a specialist's column (day board) or a day (week board). */
export interface DragColumn {
  /** Specialist id (day board) or ISO date (week board). */
  key: string;
  /** `YYYY-MM-DD` of the column. */
  date: string;
  /** The specialist who would own the visit once dropped there. */
  specialistId: string;
  /** Working hours that day, `null` = not working. */
  workingHours: { start: string; end: string } | null;
  /** Breaks and held time. */
  blocks: ReadonlyArray<Span>;
  /** Held visits in the column, to avoid overlapping. */
  busy: ReadonlyArray<{ id: string; from: number; to: number }>;
  /** That specialist's clinic of the day (`null` = none scheduled). */
  locationId: string | null;
}

/** The dragged visit, reduced to what the rules need. */
export interface DragVisit {
  id: string;
  specialistId: string;
  /** `YYYY-MM-DD` of its start (Tashkent). */
  date: string;
  /** Start, minutes since midnight. */
  startMin: number;
  durationMin: number;
  locationId: string;
  serviceId: string;
  /** Service name, used to find the matching service of another specialist. */
  service: string;
}

export interface DropTarget {
  date: string;
  /** "HH:MM" */
  time: string;
  specialistId: string;
  /** Start and end, minutes since midnight (the ghost). */
  from: number;
  to: number;
  /** The column the ghost sits in. */
  columnKey: string;
  /** Clinic and service to send (the visit's own unless the specialist changes). */
  locationId: string;
  serviceId: string | null;
  valid: boolean;
  /** `valid` is false and this is the original slot: nothing to confirm, nothing to warn about. */
  noop: boolean;
  reason: DropReason | null;
}

/** The drag step: the booking step, raised to a multiple that is at least `DRAG_STEP_MIN`. */
export function dragStep(slotStepMin: number | undefined): number {
  const base = slotStepMin && slotStepMin > 0 ? slotStepMin : DRAG_STEP_MIN;
  return base >= DRAG_STEP_MIN ? base : base * Math.ceil(DRAG_STEP_MIN / base);
}

/** Snaps minutes to the step grid (nearest). */
export function snapMinutes(minutes: number, step: number): number {
  return Math.round(minutes / step) * step;
}

/**
 * The start (minutes) of a block whose top edge is at `blockTopPx` in a column whose body starts
 * at `columnTopPx` (same coordinate space), snapped to `step`. `padPx` is the visit's own inset
 * inside its column (the grids draw a block 1–2px below its start line).
 */
export function minuteAt(
  blockTopPx: number,
  columnTopPx: number,
  frame: TimeWindow,
  hourPx: number,
  step: number,
  padPx = 0,
): number {
  const raw = frame.start + ((blockTopPx - columnTopPx - padPx) * 60) / hourPx;
  return snapMinutes(raw, step);
}

export interface ColumnRect {
  key: string;
  left: number;
  right: number;
}

/**
 * The column under `x`; outside every column → the nearest one when within `slackPx` of it,
 * else `null` (the pointer left the board).
 */
export function columnAt(
  columns: ReadonlyArray<ColumnRect>,
  x: number,
  slackPx = 0,
): string | null {
  let best: { key: string; gap: number } | null = null;
  for (const column of columns) {
    const gap = x < column.left ? column.left - x : x > column.right ? x - column.right : 0;
    if (gap === 0) return column.key;
    if (!best || gap < best.gap) best = { key: column.key, gap };
  }
  return best && best.gap <= slackPx ? best.key : null;
}

/** What the visit panel lets the user do: only a visit whose "reschedule" is allowed can move. */
export function canDragVisit(
  visit: Pick<DayAppointment, "status" | "start"> & {
    allowedActions?: DayAppointment["allowedActions"];
  },
  workspace: "admin" | "specialist",
  nowMs: number,
): boolean {
  return visitActions(visit, workspace, nowMs).has("reschedule");
}

/** The dragged visit as the rules see it. */
export function dragVisitOf(visit: DayAppointment): DragVisit {
  const startMin = tashkentMinutes(visit.start);
  return {
    id: visit.id,
    specialistId: visit.specialistId,
    date: toLocalIsoDate(visit.start),
    startMin,
    durationMin: Math.max(
      1,
      visit.durationMin || Math.round((Date.parse(visit.end) - Date.parse(visit.start)) / 60000),
    ),
    locationId: visit.location.id,
    serviceId: visit.serviceId,
    service: visit.service,
  };
}

/** A specialist's column of a loaded schedule (the visits that hold time are the `busy` list). */
export function columnOf(
  key: string,
  date: string,
  specialist: Specialist | undefined,
  specialistId: string,
  appointments: ReadonlyArray<
    Pick<DayAppointment, "id" | "specialistId" | "status" | "start" | "end">
  >,
): DragColumn {
  const working = specialist !== undefined && specialist.working !== false;
  return {
    key,
    date,
    specialistId,
    workingHours: working ? specialist.workingHours : null,
    blocks: working
      ? specialist.blocks.map((b) => ({ from: minutesOfDay(b.start), to: minutesOfDay(b.end) }))
      : [],
    busy: appointments
      .filter(
        (a) =>
          a.specialistId === specialistId &&
          holdsSlot(a.status) &&
          toLocalIsoDate(a.start) === date,
      )
      .map((a) => ({ id: a.id, from: tashkentMinutes(a.start), to: tashkentMinutes(a.end) })),
    locationId: working ? (specialist.location?.id ?? null) : null,
  };
}

interface EvaluateOptions {
  visit: DragVisit;
  column: DragColumn;
  /** Proposed start, minutes (already snapped). */
  minute: number;
  workspace: "admin" | "specialist";
  /** The current instant, ms. */
  nowMs: number;
  /** Services per specialist, to keep the visit's service across specialists (admin). */
  meta?: Pick<BookingMeta, "specialists">;
}

/**
 * Where a drop would land and whether the backend would take it, checked like it does (§2.9):
 * not in the past, inside the target specialist's working hours, clear of breaks and of other
 * held visits (the dragged one excluded). The duration is always the visit's own. A specialist
 * may move only their own visits and only inside their own column.
 */
export function evaluateDrop(options: EvaluateOptions): DropTarget {
  const { visit, column, minute, workspace, nowMs, meta } = options;
  const from = minute;
  const to = minute + visit.durationMin;
  const sameSpecialist = column.specialistId === visit.specialistId;
  const base = {
    date: column.date,
    time: formatMinutes(Math.max(0, Math.min(minute, 24 * 60 - 1))),
    specialistId: column.specialistId,
    from,
    to,
    columnKey: column.key,
    locationId: visit.locationId,
    serviceId: null as string | null,
  };
  const refuse = (reason: DropReason): DropTarget => ({
    ...base,
    valid: false,
    noop: false,
    reason,
  });

  if (sameSpecialist && column.date === visit.date && minute === visit.startMin) {
    return { ...base, valid: false, noop: true, reason: "same" };
  }
  if (workspace === "specialist" && !sameSpecialist) return refuse("own_column");
  if (from < 0 || to > 24 * 60) return refuse("outside");
  if (Date.parse(tashkentStart(column.date, base.time)) < nowMs) return refuse("past");
  if (!column.workingHours) return refuse("day_off");
  const open = minutesOfDay(column.workingHours.start);
  const close = minutesOfDay(column.workingHours.end);
  if (from < open || to > close) return refuse("outside_hours");
  if (column.blocks.some((b) => from < b.to && b.from < to)) return refuse("blocked");
  if (column.busy.some((b) => b.id !== visit.id && from < b.to && b.from < to)) {
    return refuse("overlap");
  }

  let locationId = visit.locationId;
  let serviceId: string | null = null;
  if (!sameSpecialist) {
    // Another specialist: the clinic is theirs, and the visit keeps its service and duration
    // only when they offer a service of the same name and length (else the backend re-snapshots).
    if (!column.locationId) return refuse("no_clinic");
    locationId = column.locationId;
    const target = meta?.specialists.find((s) => s.id === column.specialistId);
    const service = target?.services.find(
      (s) => s.name === visit.service && s.durationMin === visit.durationMin,
    );
    if (!service) return refuse("no_service");
    serviceId = service.id;
  } else if (
    workspace === "specialist" &&
    column.locationId &&
    column.locationId !== visit.locationId
  ) {
    // Another clinic of the day needs the customer's agreement: the move dialog asks for it.
    return refuse("other_clinic");
  }
  return { ...base, locationId, serviceId, valid: true, noop: false, reason: null };
}
