import { rangeDays, type DashboardRange } from "@/domain/dashboard";

/**
 * Change of a KPI against the window just before it. Pure: the cards build the text from the copy.
 *
 * - `percent`: `(current − previous) / |previous|`, one decimal, for counts and money;
 * - `points`: the difference of two rates (percent − percent), one decimal, for the no-show rate.
 *
 * With no base (`previous` 0, or both 0) there is nothing honest to show: `direction: "none"`, and
 * the card prints a neutral "—".
 */
export type DeltaDirection = "up" | "down" | "flat" | "none";

export interface Delta {
  direction: DeltaDirection;
  /** Absolute size of the change (never negative); `null` for `none`. */
  value: number | null;
  unit: "percent" | "points";
}

const round1 = (n: number) => Math.round(n * 10) / 10;

function build(diff: number, unit: Delta["unit"]): Delta {
  const value = round1(Math.abs(diff));
  // A change that rounds to 0.0 is "no change", not an arrow.
  return { direction: value === 0 ? "flat" : diff > 0 ? "up" : "down", value, unit };
}

export function computeDelta(current: number, previous: number): Delta {
  if (previous === 0 || !Number.isFinite(current) || !Number.isFinite(previous)) {
    return { direction: "none", value: null, unit: "percent" };
  }
  return build(((current - previous) / Math.abs(previous)) * 100, "percent");
}

/** Difference of two rates in percentage points; `null` rates (no base) give `none`. */
export function computePointsDelta(current: number | null, previous: number | null): Delta {
  if (current === null || previous === null) {
    return { direction: "none", value: null, unit: "points" };
  }
  return build(current - previous, "points");
}

/** `noShow / booked` as a percentage; `null` when nothing was booked. */
export function noShowRate(noShow: number, booked: number): number | null {
  return booked > 0 ? round1((noShow / booked) * 100) : null;
}

export type DeltaTone = "good" | "bad" | "neutral";

/** Whether the change is good news; `lowerIsBetter` flips it (cancellations, no-shows). */
export function deltaTone(delta: Delta, lowerIsBetter = false): DeltaTone {
  if (delta.direction === "none" || delta.direction === "flat") return "neutral";
  return (delta.direction === "up") !== lowerIsBetter ? "good" : "bad";
}

/** Length in days of the window before the shown one (`today` → 1, i.e. yesterday). */
export function previousWindowDays(
  range: DashboardRange | "custom",
  from: string,
  to: string,
): number {
  if (range === "today") return 1;
  if (range === "week") return 7;
  if (range === "month") return 30;
  return Math.max(1, rangeDays(from, to));
}
