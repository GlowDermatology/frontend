"use client";

import { useId, useMemo, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { cn } from "@/lib/cn";
import {
  formatDayMonthShortLocale,
  formatLongDate,
  formatWeekdayShort,
  startOfLocalDay,
} from "@/lib/format";
import type { Locale } from "@/lib/i18n/locales";

import { bookingCopy } from "../copy/booking";
import {
  calendarByDate,
  chipAriaLabel,
  chipDescription,
  chipKind,
  isChipBlocked,
  nearestSelection,
  stripDays,
} from "./calendar";
import type { CalendarState } from "./use-booking-data";

/**
 * The date strip of the booking flow: 30 day chips marked from the calendar
 * (a dot = free times, "Full", "Day off"), a "Nearest" shortcut and an inline
 * explanation for a day that cannot be picked. Without calendar data (loading
 * failed) every day is a plain chip, so booking is never blocked.
 */
export function DayStrip({
  locale,
  today,
  date,
  calendar,
  onPick,
}: {
  locale: Locale;
  today: string;
  /** The selected day. */
  date: string | null;
  calendar: CalendarState;
  /** A day (and, from the shortcut, its time) was chosen; `null` clears the day. */
  onPick: (date: string | null, time?: string | null) => void;
}) {
  const copy = bookingCopy[locale].booking;
  const cal = copy.calendar;
  const days = useMemo(() => stripDays(today), [today]);
  const byDate = useMemo(() => calendarByDate(calendar.calendar), [calendar.calendar]);
  const nearest = nearestSelection(calendar.calendar, days);
  const listRef = useRef<HTMLDivElement>(null);
  const [blockedDay, setBlockedDay] = useState<string | null>(null);
  const noteId = useId();
  const nearestNoteId = useId();
  const loading = calendar.status === "loading";
  // The explanation belongs to the day that was refused; picking any day clears it.
  const blocked = date === null ? blockedDay : null;

  const when = (day: string) => {
    const instant = startOfLocalDay(day);
    return `${formatWeekdayShort(instant, locale)} ${formatDayMonthShortLocale(instant, locale)}`;
  };

  const scrollTo = (day: string) => {
    const chip = listRef.current?.querySelector<HTMLElement>(`[data-day="${day}"]`);
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    chip?.scrollIntoView({
      behavior: calm ? "auto" : "smooth",
      inline: "center",
      block: "nearest",
    });
  };

  const pick = (day: string, kind: ReturnType<typeof chipKind>) => {
    if (isChipBlocked(kind)) {
      setBlockedDay(day);
      onPick(null, null);
      return;
    }
    setBlockedDay(null);
    onPick(day, null);
  };

  return (
    <div className="flex flex-col gap-3">
      {calendar.status === "ready" ? (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <Button
            variant="secondary"
            size="sm"
            disabled={!nearest}
            aria-describedby={nearest ? undefined : nearestNoteId}
            onClick={() => {
              if (!nearest) return;
              setBlockedDay(null);
              onPick(nearest.date, nearest.time);
              scrollTo(nearest.date);
            }}
          >
            <Icon name="clock" size={16} />
            {nearest ? cal.nearest(`${when(nearest.date)}, ${nearest.time}`) : cal.nearestIdle}
          </Button>
          {nearest ? null : (
            <span id={nearestNoteId} className="text-body-sm text-ink-muted">
              {cal.nearestNone}
            </span>
          )}
        </div>
      ) : null}
      {loading ? (
        <p className="m-0 text-body-sm text-ink-muted" role="status">
          {cal.loading}
        </p>
      ) : null}
      {calendar.status === "error" ? (
        <p className="m-0 text-body-sm text-ink-muted" role="status">
          {cal.unavailable}
        </p>
      ) : null}
      <div
        ref={listRef}
        role="radiogroup"
        aria-label={copy.chooseDate}
        aria-busy={loading || undefined}
        className="-mx-1 flex [scrollbar-width:thin] gap-2 overflow-x-auto px-1 pb-2"
      >
        {days.map((day) => {
          const info = byDate.get(day);
          const kind = chipKind(info);
          const { badge, status } = chipDescription(kind, info?.freeCount ?? 0, cal);
          const active = date === day;
          const refused = blocked === day;
          const instant = startOfLocalDay(day);
          const unavailable = isChipBlocked(kind);
          return (
            <button
              key={day}
              type="button"
              role="radio"
              data-day={day}
              aria-checked={active}
              aria-disabled={unavailable || undefined}
              aria-describedby={refused ? noteId : undefined}
              aria-label={chipAriaLabel(formatLongDate(instant, locale), status)}
              onClick={() => pick(day, kind)}
              className={cn(
                "flex w-[72px] shrink-0 flex-col items-center gap-1 rounded-md border py-2.5 transition-colors",
                active
                  ? "border-ink bg-ink text-surface"
                  : unavailable
                    ? "border-dashed border-line bg-image-well text-ink-muted hover:border-line-strong"
                    : "border-line hover:border-gold-ink",
                refused && "border-line-strong",
              )}
            >
              <span
                aria-hidden
                className={cn("text-caption uppercase", active ? "text-surface" : "text-ink-muted")}
              >
                {day === today ? copy.today : formatWeekdayShort(instant, locale)}
              </span>
              <span
                aria-hidden
                className={cn("text-label tabular-nums", kind === "full" && "line-through")}
              >
                {formatDayMonthShortLocale(instant, locale)}
              </span>
              <span aria-hidden className="flex h-4 items-center justify-center">
                {loading ? (
                  <span className="block h-1.5 w-8 skeleton rounded-full" />
                ) : kind === "available" ? (
                  <span className="block size-1.5 rounded-full bg-success" />
                ) : badge ? (
                  <span className="text-caption leading-4">{badge}</span>
                ) : null}
              </span>
            </button>
          );
        })}
      </div>
      {blocked ? (
        <p id={noteId} role="status" className="m-0 text-body-sm text-ink-muted">
          {(byDate.get(blocked)?.status === "off" ? cal.dayOff : cal.dayFull)(
            formatLongDate(startOfLocalDay(blocked), locale),
          )}
        </p>
      ) : null}
    </div>
  );
}
