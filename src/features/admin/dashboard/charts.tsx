"use client";

import type { Route } from "next";
import { useRouter } from "next/navigation";
import {
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
  type RefObject,
} from "react";

import type { SeriesPoint } from "@/domain/dashboard";
import { cn } from "@/lib/cn";
import { useCopy } from "@/lib/i18n/admin-context";
import { useFormat } from "@/lib/i18n/admin-hooks";

import {
  areaPath,
  bandCenter,
  bucketDay,
  monotonePath,
  niceMax,
  ordersBucketHref,
  seriesPoints,
} from "./chart-math";
import { dashboardCopy } from "./copy";
import { dashboardInsightsCopy } from "./insights-copy";

/** Height of every plot, in px. The width is measured, so nothing is ever stretched. */
const PLOT_HEIGHT = 220;
const TOP_PAD = 8;

interface DashboardChartsProps {
  series: SeriesPoint[];
  axisNote: string;
  axisLabels: [string, string, string];
}

/**
 * The dashboard's charts, hand-built SVG (no chart library): revenue as a smooth area, orders as a
 * smooth line, appointments as bars. Every plot is drawn at its measured pixel width, so strokes
 * and shapes keep their proportions; the axis texts are HTML. One hover / focus index is shared,
 * so inspecting a bucket shows it on all three charts. Enter (or a click) on a bucket opens the
 * orders (or the appointments board) of that day. The previous-period ghost line is not drawn:
 * the API sends only the previous window's totals, not its buckets, and none is invented here.
 */
export function DashboardCharts({ series, axisNote, axisLabels }: DashboardChartsProps) {
  const t = useCopy(dashboardCopy).charts;
  const ti = useCopy(dashboardInsightsCopy);
  const fmt = useFormat();
  const router = useRouter();
  const [active, setActive] = useState<number | null>(null);

  const revenueMax = niceMax(Math.max(0, ...series.map((p) => p.revenue)));
  const ordersPeak = Math.max(0, ...series.map((p) => p.orders));
  const ordersStep = ordersPeak < 10 ? 2 : 10;
  const ordersMax = Math.max(ordersStep, Math.ceil(ordersPeak / ordersStep) * ordersStep);
  const apptPeak = Math.max(0, ...series.map((p) => p.appointments));
  const apptMax = Math.max(2, Math.ceil(apptPeak / 2) * 2);
  const quiet = series.every((p) => p.orders === 0 && p.revenue === 0);
  const quietAppointments = series.every((p) => p.appointments === 0);
  const drawKey = `${series.length}:${series[0]?.start ?? ""}:${revenueMax}`;

  const openOrders = (index: number) => {
    const point = series[index];
    if (point) router.push(ordersBucketHref(point.start) as Route);
  };
  const openAppointments = (index: number) => {
    const point = series[index];
    if (point) router.push(`/admin/appointments?date=${bucketDay(point.start)}` as Route);
  };

  return (
    <>
      <div className="grid grid-cols-[repeat(auto-fit,minmax(min(440px,100%),1fr))] gap-4">
        <ChartCard
          id="rev-title"
          title={t.revenue}
          axisNote={axisNote}
          axisLabels={axisLabels}
          yLabels={[fmt.millions(revenueMax), fmt.millions(revenueMax / 2)]}
          empty={quiet ? t.empty : null}
        >
          {(width) => (
            <>
              <LinePlot
                key={`rev:${drawKey}`}
                values={series.map((p) => p.revenue)}
                max={revenueMax}
                width={width}
                active={active}
                withArea
                labelFor={(i) => series[i]?.label ?? ""}
                rows={(i) => {
                  const p = series[i];
                  return p
                    ? [
                        { key: "line", text: t.revenueValue(fmt.number(p.revenue)) },
                        { key: "plain", text: ti.charts.ordersInBucket(p.orders) },
                      ]
                    : [];
                }}
              />
              <PointStrip
                label={t.revenue}
                hint={ti.charts.hintOpen(t.revenue, ti.charts.targetOrders)}
                series={series}
                active={active}
                onActive={setActive}
                onOpen={openOrders}
                describe={(p) =>
                  ti.charts.openBucket(p.label, `${t.revenueValue(fmt.number(p.revenue))}`)
                }
              />
            </>
          )}
        </ChartCard>

        <ChartCard
          id="ord-title"
          title={t.orders}
          axisNote={axisNote}
          axisLabels={axisLabels}
          yLabels={[fmt.number(ordersMax), fmt.number(ordersMax / 2)]}
          empty={quiet ? t.empty : null}
        >
          {(width) => (
            <>
              <LinePlot
                key={`ord:${drawKey}`}
                values={series.map((p) => p.orders)}
                max={ordersMax}
                width={width}
                active={active}
                labelFor={(i) => series[i]?.label ?? ""}
                rows={(i) => {
                  const p = series[i];
                  return p ? [{ key: "line", text: t.ordersValue(p.orders) }] : [];
                }}
              />
              <PointStrip
                label={t.orders}
                hint={ti.charts.hintOpen(t.orders, ti.charts.targetOrders)}
                series={series}
                active={active}
                onActive={setActive}
                onOpen={openOrders}
                describe={(p) => ti.charts.openBucket(p.label, t.ordersValue(p.orders))}
              />
            </>
          )}
        </ChartCard>

        <ChartCard
          id="appt-title"
          title={ti.charts.appointments}
          axisNote={axisNote}
          axisLabels={axisLabels}
          yLabels={[fmt.number(apptMax), fmt.number(apptMax / 2)]}
          empty={quietAppointments ? ti.charts.appointmentsEmpty : null}
        >
          {(width) => (
            <>
              <BarPlot
                values={series.map((p) => p.appointments)}
                max={apptMax}
                width={width}
                active={active}
                labelFor={(i) => series[i]?.label ?? ""}
                valueText={(n) => ti.charts.appointmentsValue(n)}
              />
              <PointStrip
                label={ti.charts.appointments}
                hint={ti.charts.hintOpen(ti.charts.appointments, ti.charts.targetAppointments)}
                series={series}
                active={active}
                onActive={setActive}
                onOpen={openAppointments}
                describe={(p) =>
                  ti.charts.openBucket(p.label, ti.charts.appointmentsValue(p.appointments))
                }
              />
            </>
          )}
        </ChartCard>
      </div>

      {/* The same numbers as a table, for screen readers (the plots are drawings). */}
      <table className="sr-only">
        <caption>{ti.charts.tableCaption}</caption>
        <thead>
          <tr>
            <th scope="col">{ti.charts.colPeriod}</th>
            <th scope="col">{ti.charts.colRevenue}</th>
            <th scope="col">{ti.charts.colOrders}</th>
            <th scope="col">{ti.charts.colAppointments}</th>
          </tr>
        </thead>
        <tbody>
          {series.map((p, i) => (
            <tr key={`${i}:${p.start}`}>
              <th scope="row">{p.label}</th>
              <td>{fmt.number(p.revenue)}</td>
              <td>{fmt.number(p.orders)}</td>
              <td>{fmt.number(p.appointments)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}

/** The element's content width in px, kept current by a ResizeObserver (0 until measured). */
function useElementWidth(): [RefObject<HTMLDivElement | null>, number] {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => {
      if (entry) setWidth(Math.round(entry.contentRect.width));
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return [ref, width];
}

function ChartCard({
  id,
  title,
  axisNote,
  axisLabels,
  yLabels,
  empty,
  children,
}: {
  id: string;
  title: string;
  axisNote: string;
  axisLabels: [string, string, string];
  yLabels: [string, string];
  /** Shown over the plot when the period has nothing to draw. */
  empty: string | null;
  /** Draws into the plot at its measured width. */
  children: (width: number) => ReactNode;
}) {
  const [ref, width] = useElementWidth();
  return (
    <section
      aria-labelledby={id}
      className="flex flex-col gap-4 rounded-lg bg-surface-raised p-5 shadow-sm"
    >
      <div className="flex items-baseline justify-between gap-3">
        <h2 id={id} className="m-0 text-[16px] leading-[22px] font-bold text-ink">
          {title}
        </h2>
        <span className="text-caption font-normal text-ink-muted">{axisNote}</span>
      </div>
      <div className="relative pl-[52px]" style={{ height: PLOT_HEIGHT }}>
        <div aria-hidden="true" className="absolute top-0 right-0 left-[52px] h-px bg-line" />
        <div aria-hidden="true" className="absolute top-1/2 right-0 left-[52px] h-px bg-line" />
        <span
          aria-hidden="true"
          className="absolute -top-2 left-0 text-[11px] leading-4 text-ink-muted tabular-nums"
        >
          {yLabels[0]}
        </span>
        <span
          aria-hidden="true"
          className="absolute top-[calc(50%-8px)] left-0 text-[11px] leading-4 text-ink-muted tabular-nums"
        >
          {yLabels[1]}
        </span>
        <span
          aria-hidden="true"
          className="absolute -bottom-2 left-0 text-[11px] leading-4 text-ink-muted tabular-nums"
        >
          0
        </span>
        <div ref={ref} className="relative h-full border-b border-line-strong">
          {width > 0 && children(width)}
          {empty && (
            <span className="pointer-events-none absolute inset-0 flex items-center justify-center text-body-sm text-ink-muted">
              {empty}
            </span>
          )}
        </div>
      </div>
      <div
        aria-hidden="true"
        className="flex justify-between pl-[52px] text-[11px] leading-4 text-ink-muted tabular-nums"
      >
        <span>{axisLabels[0]}</span>
        <span>{axisLabels[1]}</span>
        <span>{axisLabels[2]}</span>
      </div>
    </section>
  );
}

interface TooltipRow {
  /** `line`: keyed with a short stroke in the series colour; `plain`: no key. */
  key: "line" | "plain";
  text: string;
}

/**
 * A smooth line (and, for the revenue, the gradient area under it). Drawn in: the stroke's
 * `pathLength` is 1 so one dash animation fits any width, and the area fades in; both are off
 * under `prefers-reduced-motion`. The crosshair, the 8px marker with its surface ring and the
 * readout follow the shared active index.
 */
function LinePlot({
  values,
  max,
  width,
  active,
  withArea,
  labelFor,
  rows,
}: {
  values: number[];
  max: number;
  width: number;
  active: number | null;
  withArea?: boolean;
  labelFor: (index: number) => string;
  rows: (index: number) => TooltipRow[];
}) {
  const gradient = `gd-area-${useId().replace(/:/g, "")}`;
  const height = PLOT_HEIGHT;
  const points = seriesPoints(values, max, width, height - TOP_PAD).map((p) => ({
    x: p.x,
    y: p.y + TOP_PAD,
  }));
  const current = active !== null ? points[active] : undefined;
  return (
    <>
      <svg
        aria-hidden="true"
        width={width}
        height={height}
        viewBox={`0 0 ${width} ${height}`}
        className="pointer-events-none absolute inset-0 overflow-visible"
      >
        {withArea && (
          <>
            <defs>
              <linearGradient id={gradient} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor="var(--gd-gold)" stopOpacity="0.38" />
                <stop offset="1" stopColor="var(--gd-gold)" stopOpacity="0" />
              </linearGradient>
            </defs>
            <path
              d={areaPath(points, height)}
              fill={`url(#${gradient})`}
              stroke="none"
              className="chart-fade"
            />
          </>
        )}
        <path
          d={monotonePath(points)}
          pathLength={1}
          fill="none"
          strokeWidth="2"
          strokeLinejoin="round"
          strokeLinecap="round"
          className="chart-draw stroke-gold-ink"
        />
        {current && active !== null && (
          <>
            <line
              x1={current.x}
              x2={current.x}
              y1={0}
              y2={height}
              strokeWidth="1"
              className="stroke-line-strong"
              opacity="0.5"
            />
            <circle
              cx={current.x}
              cy={current.y}
              r={5}
              strokeWidth="2"
              className="fill-gold-ink stroke-surface-raised"
            />
          </>
        )}
      </svg>
      {current && active !== null && (
        <ReadoutTooltip x={current.x} width={width} label={labelFor(active)} rows={rows(active)} />
      )}
    </>
  );
}

/** The path of a bar whose top corners (the data end) are rounded by `r`; the base stays square. */
function barPath(x: number, y: number, w: number, h: number, r: number): string {
  const radius = Math.max(0, Math.min(r, w / 2, h));
  return `M${x},${y + h}V${y + radius}Q${x},${y} ${x + radius},${y}H${x + w - radius}Q${x + w},${y} ${x + w},${y + radius}V${y + h}Z`;
}

/** Bars of one series: 4px rounded data ends on the baseline, a 2px gap between neighbours. */
function BarPlot({
  values,
  max,
  width,
  active,
  labelFor,
  valueText,
}: {
  values: number[];
  max: number;
  width: number;
  active: number | null;
  labelFor: (index: number) => string;
  valueText: (n: number) => string;
}) {
  const height = PLOT_HEIGHT;
  const count = values.length;
  const column = count > 0 ? width / count : 0;
  const barWidth = Math.max(1, Math.min(32, column * 0.72, column - 2));
  const scale = (value: number) => (value / max) * (height - TOP_PAD);
  const activeValue = active !== null ? values[active] : undefined;
  return (
    <>
      <svg
        aria-hidden="true"
        width={width}
        height={height}
        viewBox={`0 0 ${width} ${height}`}
        className="pointer-events-none absolute inset-0 overflow-visible"
      >
        {values.map((value, i) => {
          if (value <= 0) return null;
          const h = scale(value);
          return (
            <path
              key={i}
              d={barPath(bandCenter(i, count, width) - barWidth / 2, height - h, barWidth, h, 4)}
              className={cn(
                "chart-fade transition-colors duration-150",
                active === i ? "fill-gold-ink" : "fill-gold",
              )}
            />
          );
        })}
      </svg>
      {active !== null && activeValue !== undefined && (
        <ReadoutTooltip
          x={bandCenter(active, count, width)}
          width={width}
          label={labelFor(active)}
          rows={[{ key: "plain", text: valueText(activeValue) }]}
        />
      )}
    </>
  );
}

/** One readout for the active bucket: the label, then the values (value first, strong). */
function ReadoutTooltip({
  x,
  width,
  label,
  rows,
}: {
  x: number;
  width: number;
  label: string;
  rows: TooltipRow[];
}) {
  // Past the middle the readout opens to the left of the crosshair so it never leaves the plot.
  const left = x > width * 0.55;
  return (
    <span
      className="pointer-events-none absolute top-1 z-[2] flex animate-fade-in flex-col gap-0.5 rounded-md bg-surface-raised px-2.5 py-2 text-left whitespace-nowrap tabular-nums shadow-lg"
      style={left ? { right: width - x + 12 } : { left: x + 12 }}
    >
      <span className="text-[11px] leading-[14px] text-ink-muted">{label}</span>
      {rows.map((row, i) => (
        <span
          key={i}
          className="flex items-center gap-1.5 text-[13px] leading-[18px] font-bold text-ink"
        >
          {row.key === "line" && (
            <span aria-hidden="true" className="h-0.5 w-3 shrink-0 rounded-full bg-gold-ink" />
          )}
          {row.text}
        </span>
      ))}
    </span>
  );
}

interface PointStripProps {
  label: string;
  /** The group's name with the keyboard hint, e.g. "Tushum — strelkalar bilan ko‘ring, Enter …". */
  hint: string;
  series: SeriesPoint[];
  active: number | null;
  onActive: (index: number | null) => void;
  describe: (point: SeriesPoint) => string;
  /** Click or Enter on a bucket (the drill-down). */
  onOpen: (index: number) => void;
  className?: string;
}

/**
 * One focusable column per bucket over the plot, with a roving tab index: the chart is a single
 * tab stop and the arrow keys move between buckets, each announced by its label; hovering or
 * focusing a column drives the shared crosshair (it snaps to the nearest bucket, whatever the
 * pointer's exact x). Click or Enter opens the bucket's drill-down.
 */
function PointStrip({
  hint,
  series,
  active,
  onActive,
  describe,
  onOpen,
  className,
}: PointStripProps) {
  const refs = useRef<Array<HTMLButtonElement | null>>([]);
  const [focusIndex, setFocusIndex] = useState(0);

  const move = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const last = series.length - 1;
    const next =
      event.key === "ArrowRight"
        ? Math.min(last, index + 1)
        : event.key === "ArrowLeft"
          ? Math.max(0, index - 1)
          : event.key === "Home"
            ? 0
            : event.key === "End"
              ? last
              : null;
    if (next === null) return;
    event.preventDefault();
    setFocusIndex(next);
    refs.current[next]?.focus();
  };

  return (
    <div
      role="group"
      aria-label={hint}
      className={cn("absolute inset-0 flex items-stretch", className)}
    >
      {series.map((point, index) => (
        <button
          key={`${index}:${point.start}`}
          ref={(el) => {
            refs.current[index] = el;
          }}
          type="button"
          tabIndex={index === focusIndex ? 0 : -1}
          aria-label={describe(point)}
          onMouseEnter={() => onActive(index)}
          onMouseLeave={() => onActive(null)}
          onFocus={() => {
            setFocusIndex(index);
            onActive(index);
          }}
          onBlur={() => onActive(null)}
          onKeyDown={(event) => move(event, index)}
          onClick={() => onOpen(index)}
          data-active={active === index || undefined}
          className="relative min-w-0 flex-1 cursor-pointer p-0 focus-visible:outline-offset-[-2px]"
        />
      ))}
    </div>
  );
}
