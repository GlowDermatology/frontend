import { ORDER_STATUSES } from "@/domain/order";

/**
 * Geometry and links of the dashboard charts. Pure, so the curve, the scales and the drill-down
 * addresses are tested without a browser.
 */

export interface Point {
  x: number;
  y: number;
}

/** Round an axis maximum up to a "nice" value (1, 1.2, 1.5, 2, 2.5 … × 10ⁿ). */
export function niceMax(value: number): number {
  if (value <= 0) return 1;
  const power = Math.pow(10, Math.floor(Math.log10(value)));
  for (const step of [1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10]) {
    if (step * power >= value) return step * power;
  }
  return 10 * power;
}

/** A linear map from a domain to a range (a flat domain maps to the range's start). */
export function linearScale(
  [d0, d1]: readonly [number, number],
  [r0, r1]: readonly [number, number],
): (value: number) => number {
  const span = d1 - d0;
  return (value) => (span === 0 ? r0 : r0 + ((value - d0) / span) * (r1 - r0));
}

/** x of the centre of column `index` of `count` equal columns across `width`. */
export function bandCenter(index: number, count: number, width: number): number {
  return count <= 0 ? 0 : ((index + 0.5) / count) * width;
}

const f = (n: number) => String(Math.round(n * 100) / 100);

const sign = (n: number) => (n < 0 ? -1 : 1);

/** Tangent at an inner point (Steffen/Fritsch–Carlson limiter, as `curveMonotoneX` of d3-shape). */
function innerTangent(a: Point, b: Point, c: Point): number {
  const h0 = b.x - a.x;
  const h1 = c.x - b.x;
  const s0 = h0 ? (b.y - a.y) / h0 : 0;
  const s1 = h1 ? (c.y - b.y) / h1 : 0;
  const p = h0 + h1 ? (s0 * h1 + s1 * h0) / (h0 + h1) : 0;
  return (sign(s0) + sign(s1)) * Math.min(Math.abs(s0), Math.abs(s1), 0.5 * Math.abs(p)) || 0;
}

/** Tangent at an end point from its neighbour's tangent `t`. */
function endTangent(a: Point, b: Point, t: number): number {
  const h = b.x - a.x;
  return h ? (3 * ((b.y - a.y) / h) - t) / 2 : t;
}

/**
 * The monotone cubic curve through `points` (Fritsch–Carlson) as an SVG path starting with `M`.
 * It never overshoots the data: a flat run stays flat and a peak is the point itself, so the
 * smoothed line never invents a value. `x` must be increasing.
 */
export function monotonePath(points: ReadonlyArray<Point>): string {
  const n = points.length;
  if (n === 0) return "";
  const first = points[0]!;
  if (n === 1) return `M${f(first.x)},${f(first.y)}`;
  if (n === 2) {
    const last = points[1]!;
    return `M${f(first.x)},${f(first.y)}L${f(last.x)},${f(last.y)}`;
  }
  const t = new Array<number>(n).fill(0);
  for (let i = 1; i < n - 1; i++) t[i] = innerTangent(points[i - 1]!, points[i]!, points[i + 1]!);
  t[0] = endTangent(points[0]!, points[1]!, t[1]!);
  t[n - 1] = endTangent(points[n - 2]!, points[n - 1]!, t[n - 2]!);
  let d = `M${f(first.x)},${f(first.y)}`;
  for (let i = 0; i < n - 1; i++) {
    const a = points[i]!;
    const b = points[i + 1]!;
    const dx = (b.x - a.x) / 3;
    d += `C${f(a.x + dx)},${f(a.y + dx * t[i]!)},${f(b.x - dx)},${f(b.y - dx * t[i + 1]!)},${f(b.x)},${f(b.y)}`;
  }
  return d;
}

/** The area under a line: the line's path, down to `baseline` and back along the bottom. */
export function areaPath(points: ReadonlyArray<Point>, baseline: number): string {
  if (points.length === 0) return "";
  const first = points[0]!;
  const last = points[points.length - 1]!;
  return `${monotonePath(points)}L${f(last.x)},${f(baseline)}L${f(first.x)},${f(baseline)}Z`;
}

/** Points of a series across a plot: `values` as y in `[0, max]`, x at the column centres. */
export function seriesPoints(
  values: ReadonlyArray<number>,
  max: number,
  width: number,
  height: number,
): Point[] {
  const y = linearScale([0, max], [height, 0]);
  return values.map((value, i) => ({ x: bandCenter(i, values.length, width), y: y(value) }));
}

/** The calendar day (`YYYY-MM-DD`, Tashkent) of a bucket start such as `2026-10-24T09:00:00+05:00`. */
export function bucketDay(start: string): string {
  return start.slice(0, 10);
}

/**
 * The orders list of one bucket. The list filters whole days (`date_from` / `date_to`), so a day
 * bucket is that day and an hour bucket is the day it falls in (the hour itself cannot be
 * filtered).
 */
export function ordersBucketHref(start: string): string {
  const day = bucketDay(start);
  return `/admin/orders?date_from=${day}&date_to=${day}`;
}

/** The orders list of one status over the dashboard's window; an unknown status has no list. */
export function ordersStatusHref(status: string, from?: string, to?: string): string | null {
  if (!(ORDER_STATUSES as ReadonlyArray<string>).includes(status)) return null;
  const params = new URLSearchParams({ status });
  if (from) params.set("date_from", from);
  if (to) params.set("date_to", to);
  return `/admin/orders?${params.toString()}`;
}

/** The product editor of a top-products row. */
export function productHref(id: number): string {
  return `/admin/products/${id}`;
}
