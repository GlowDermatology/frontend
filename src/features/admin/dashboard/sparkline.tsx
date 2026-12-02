import { monotonePath, niceMax, seriesPoints } from "./chart-math";

const WIDTH = 96;
const HEIGHT = 28;
const PAD = 2;

/**
 * A tiny trend line of a period's buckets: a fixed-size SVG (never stretched), the same monotone
 * curve as the charts, no axes. Hidden when there are fewer than two buckets to draw.
 */
export function Sparkline({ values, label }: { values: ReadonlyArray<number>; label: string }) {
  if (values.length < 2) return null;
  const max = Math.max(...values);
  const points = seriesPoints(
    values,
    max > 0 ? niceMax(max) : 1,
    WIDTH - PAD * 2,
    HEIGHT - PAD * 2,
  ).map((p) => ({ x: p.x + PAD, y: p.y + PAD }));
  return (
    <svg
      role="img"
      aria-label={label}
      width={WIDTH}
      height={HEIGHT}
      viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
      className="shrink-0 overflow-visible"
    >
      <path
        d={monotonePath(points)}
        fill="none"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="stroke-gold-ink"
      />
    </svg>
  );
}
