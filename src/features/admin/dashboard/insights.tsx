import Link from "next/link";
import type { Route } from "next";
import type { ReactNode } from "react";

import { Icon } from "@/components/ui/icon";
import type { AnalyticsSummary } from "@/domain/analytics";
import { bookingFunnelSteps, salesFunnelSteps } from "@/domain/analytics";
import type { AppointmentKpis, StatusCount, TopProduct } from "@/domain/dashboard";
import type { AdminFormatter } from "@/lib/format";
import { cn } from "@/lib/cn";

import { ordersStatusHref, productHref } from "./chart-math";
import { computeDelta, computePointsDelta, noShowRate } from "./delta";
import { deltaView } from "./delta-view";
import type { DashboardInsightsCopy } from "./insights-copy";
import { StatCard } from "./stat-card";

type Words = DashboardInsightsCopy;

const card =
  "flex min-w-0 flex-[1_1_320px] flex-col gap-4 rounded-lg bg-surface-raised p-5 shadow-sm";

function CardHeader({ id, title, note }: { id: string; title: string; note?: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <h2 id={id} className="m-0 text-[16px] leading-[22px] font-bold text-ink">
        {title}
      </h2>
      {note && <span className="text-caption font-normal text-ink-muted">{note}</span>}
    </div>
  );
}

function EmptyNote({ children }: { children: ReactNode }) {
  return <p className="m-0 py-6 text-center text-body-sm text-ink-muted">{children}</p>;
}

export interface RankedRow {
  key: string;
  label: string;
  /** The figure on the right (a count, an amount). */
  value: string;
  /** A second muted line under the label (a conversion, a quantity). */
  note?: string;
  /** 0–1 of the longest bar. */
  share: number;
  href?: Route;
  /** The full sentence a link or list item reads as. */
  aria: string;
  tone?: "gold" | "success" | "danger";
}

const FILL = { gold: "bg-gold", success: "bg-success", danger: "bg-danger" } as const;

/**
 * Ranked bars: a name, a figure and a bar per row, bars on one scale (the skill's answer to a
 * donut: part-to-whole read from bar lengths with the numbers beside them). A row with a `href`
 * is a link. Bars are thin with a 4px rounded data end, anchored to the left edge.
 */
export function RankedBars({ rows, label }: { rows: RankedRow[]; label: string }) {
  return (
    <ul aria-label={label} className="m-0 flex list-none flex-col gap-3 p-0">
      {rows.map((row) => {
        const body = (
          <>
            <span className="flex items-baseline justify-between gap-3">
              <span className="min-w-0 truncate text-body-sm font-semibold text-ink">
                {row.label}
              </span>
              <span className="shrink-0 text-body-sm font-bold text-ink tabular-nums">
                {row.value}
              </span>
            </span>
            {row.note && (
              <span className="text-caption font-normal text-ink-muted tabular-nums">
                {row.note}
              </span>
            )}
            <span aria-hidden="true" className="flex h-2 rounded-r-[4px] bg-line">
              <span
                className={cn("rounded-r-[4px]", FILL[row.tone ?? "gold"])}
                style={{ width: `${Math.max(row.share > 0 ? 1 : 0, row.share * 100)}%` }}
              />
            </span>
          </>
        );
        return (
          <li key={row.key}>
            {row.href ? (
              <Link
                href={row.href}
                aria-label={row.aria}
                className="-mx-2 flex flex-col gap-1 rounded-md px-2 py-1 text-ink no-underline transition-colors duration-150 hover:bg-surface"
              >
                {body}
              </Link>
            ) : (
              <div role="group" aria-label={row.aria} className="flex flex-col gap-1">
                {body}
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}

/** The five appointment KPIs with their change against the previous window. */
export function AppointmentKpiRow({
  current,
  previous,
  vs,
  t,
  fmt,
}: {
  current: AppointmentKpis;
  previous: AppointmentKpis;
  /** The worded comparison window ("vs previous 7 days"). */
  vs: string;
  t: Words;
  fmt: AdminFormatter;
}) {
  const rate = noShowRate(current.noShow, current.booked);
  const previousRate = noShowRate(previous.noShow, previous.booked);
  const change = (cur: number, prev: number, lowerIsBetter = false) =>
    deltaView(computeDelta(cur, prev), vs, t.delta, fmt, lowerIsBetter);
  return (
    <section aria-labelledby="appt-kpis-title" className="flex flex-col gap-3">
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="appt-kpis-title" className="m-0 text-[16px] leading-[22px] font-bold text-ink">
          {t.appointments.title}
        </h2>
        <Link
          href="/admin/appointments"
          className="text-[13px] leading-[18px] font-bold text-ink underline decoration-line-strong underline-offset-4 hover:decoration-gold"
        >
          {t.appointments.board}
        </Link>
      </div>
      <div className="grid grid-cols-[repeat(auto-fit,minmax(min(190px,100%),1fr))] gap-4">
        <StatCard
          icon="calendar"
          label={t.appointments.booked}
          value={fmt.number(current.booked)}
          note={t.appointments.bookedNote}
          delta={change(current.booked, previous.booked)}
        />
        <StatCard
          icon="check"
          label={t.appointments.completed}
          value={fmt.number(current.completed)}
          note={t.appointments.completedNote}
          delta={change(current.completed, previous.completed)}
        />
        <StatCard
          icon="close"
          label={t.appointments.cancelled}
          value={fmt.number(current.cancelled)}
          note={t.appointments.cancelledNote}
          delta={change(current.cancelled, previous.cancelled, true)}
        />
        <StatCard
          icon="alert-circle"
          label={t.appointments.noShowRate}
          value={rate === null ? "—" : fmt.percent(rate, 1)}
          note={
            rate === null ? t.appointments.noShowEmpty : t.appointments.noShowNote(current.noShow)
          }
          delta={deltaView(computePointsDelta(rate, previousRate), vs, t.delta, fmt, true)}
        />
        <StatCard
          icon="coins"
          label={t.appointments.revenue}
          value={fmt.number(current.revenue)}
          note={t.appointments.revenueNote}
          delta={change(current.revenue, previous.revenue)}
        />
      </div>
    </section>
  );
}

/** Orders of the window by status: ranked bars, each a link to that status's orders. */
export function StatusBreakdown({
  counts,
  labels,
  from,
  to,
  t,
  fmt,
}: {
  counts: StatusCount[];
  /** Status names in the admin language (`orderLabelsCopy[locale].status`). */
  labels: Record<string, string>;
  from: string;
  to: string;
  t: Words;
  fmt: AdminFormatter;
}) {
  const total = counts.reduce((sum, c) => sum + c.count, 0);
  const max = Math.max(0, ...counts.map((c) => c.count));
  const rows: RankedRow[] = counts.map((c) => {
    const name = labels[c.status] ?? c.status;
    const href = ordersStatusHref(c.status, from, to);
    const share = total > 0 ? Math.round((c.count / total) * 1000) / 10 : 0;
    return {
      key: c.status,
      label: name,
      value: fmt.number(c.count),
      note: `${fmt.percent(share, 1)}`,
      share: max > 0 ? c.count / max : 0,
      href: href ? (href as Route) : undefined,
      aria: href ? t.status.open(name) : t.status.row(name, fmt.number(c.count), fmt.number(share)),
      tone: c.status === "delivered" ? "success" : c.status === "cancelled" ? "danger" : "gold",
    };
  });
  return (
    <section aria-labelledby="status-title" className={card}>
      <CardHeader id="status-title" title={t.status.title} note={t.status.note} />
      {total > 0 ? (
        <RankedBars rows={rows} label={t.status.list} />
      ) : (
        <EmptyNote>{t.status.empty}</EmptyNote>
      )}
    </section>
  );
}

/** Top five products by revenue; each row opens the product editor. */
export function TopProductsCard({
  products,
  t,
  fmt,
}: {
  products: TopProduct[];
  t: Words;
  fmt: AdminFormatter;
}) {
  const max = Math.max(0, ...products.map((p) => p.revenue));
  const rows: RankedRow[] = products.map((p) => ({
    key: String(p.id),
    label: p.name,
    value: fmt.som(p.revenue),
    note: t.products.quantity(p.quantity),
    share: max > 0 ? p.revenue / max : 0,
    href: productHref(p.id) as Route,
    aria: t.products.open(p.name),
  }));
  return (
    <section aria-labelledby="top-products-title" className={card}>
      <CardHeader id="top-products-title" title={t.products.title} note={t.products.note} />
      {rows.length > 0 ? (
        <RankedBars rows={rows} label={t.products.list} />
      ) : (
        <EmptyNote>{t.products.empty}</EmptyNote>
      )}
    </section>
  );
}

function funnelRows(
  steps: ReturnType<typeof salesFunnelSteps> | ReturnType<typeof bookingFunnelSteps>,
  names: Record<string, string>,
  t: Words,
  fmt: AdminFormatter,
): RankedRow[] {
  const first = steps[0]?.count ?? 0;
  return steps.map((step) => {
    const name = names[step.key] ?? step.key;
    const note =
      step.ofPrevious === null
        ? undefined
        : t.funnel.ofPrevious(fmt.percent(step.ofPrevious, 1).replace(/[\s ]?%$/, ""));
    return {
      key: step.key,
      label: name,
      value: fmt.number(step.count),
      note,
      share: first > 0 ? step.count / first : 0,
      aria: t.funnel.row(name, fmt.number(step.count), note ?? ""),
    };
  });
}

/**
 * The storefront funnel (view → cart → checkout → purchase) and the booking funnel, each step
 * with its conversion from the step before; `summary` is `null` when the analytics could not be
 * read (the card says so instead of showing zeros).
 */
export function FunnelCard({
  summary,
  t,
  fmt,
}: {
  summary: AnalyticsSummary | null;
  t: Words;
  fmt: AdminFormatter;
}) {
  const empty =
    summary !== null &&
    summary.funnel.productView === 0 &&
    summary.bookingFunnel.bookingStart === 0;
  return (
    <section aria-labelledby="funnel-title" className={card}>
      <CardHeader
        id="funnel-title"
        title={t.funnel.title}
        note={summary ? t.funnel.sessions(summary.sessions) : undefined}
      />
      {summary === null ? (
        <p role="status" className="m-0 flex items-start gap-2 text-body-sm text-ink-muted">
          <Icon name="info" size={18} className="mt-px shrink-0" />
          {t.funnel.unavailable}
        </p>
      ) : empty ? (
        <EmptyNote>{t.funnel.empty}</EmptyNote>
      ) : (
        <>
          <RankedBars
            label={t.funnel.list}
            rows={funnelRows(salesFunnelSteps(summary.funnel), t.funnel.steps, t, fmt)}
          />
          <span aria-hidden="true" className="h-px bg-line" />
          <h3 className="m-0 text-body-sm font-semibold text-ink-muted">{t.funnel.bookingTitle}</h3>
          <RankedBars
            label={t.funnel.bookingTitle}
            rows={funnelRows(
              bookingFunnelSteps(summary.bookingFunnel),
              t.funnel.bookingSteps,
              t,
              fmt,
            )}
          />
        </>
      )}
    </section>
  );
}

/** The ten most used search terms of the shop. */
export function SearchesCard({ summary, t }: { summary: AnalyticsSummary | null; t: Words }) {
  const searches = summary?.topSearches ?? [];
  const max = Math.max(0, ...searches.map((s) => s.count));
  const rows: RankedRow[] = searches.map((s) => ({
    key: s.query,
    label: s.query,
    value: t.searches.count(s.count),
    share: max > 0 ? s.count / max : 0,
    aria: `${s.query}: ${t.searches.count(s.count)}`,
  }));
  return (
    <section aria-labelledby="searches-title" className={card}>
      <CardHeader id="searches-title" title={t.searches.title} note={t.searches.note} />
      {summary === null ? (
        <p role="status" className="m-0 flex items-start gap-2 text-body-sm text-ink-muted">
          <Icon name="info" size={18} className="mt-px shrink-0" />
          {t.funnel.unavailable}
        </p>
      ) : rows.length > 0 ? (
        <RankedBars rows={rows} label={t.searches.list} />
      ) : (
        <EmptyNote>{t.searches.empty}</EmptyNote>
      )}
    </section>
  );
}
