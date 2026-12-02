"use client";

import type { ReactNode } from "react";

import { cn } from "@/lib/cn";
import { formatLongDate, startOfLocalDay } from "@/lib/format";
import type { Locale } from "@/lib/i18n/locales";

import { FormAlert } from "../account/controls";
import { bookingCopy } from "../copy/booking";
import type { DaySlots } from "./use-booking-data";

/** The free start times of the selected day (loading, empty, failed or a radio group). */
export function TimeGrid({
  locale,
  date,
  daySlots,
  time,
  onPick,
  notice,
}: {
  locale: Locale;
  date: string;
  daySlots: DaySlots;
  time: string | null;
  onPick: (time: string) => void;
  /** An alert shown above the times (a lost race). */
  notice?: ReactNode;
}) {
  const copy = bookingCopy[locale].booking;
  const { slots } = daySlots;
  return (
    <div className="flex flex-col gap-3">
      <h3 className="m-0 text-label text-ink">{copy.chooseTime}</h3>
      {notice}
      {!daySlots.ready ? (
        <p className="m-0 text-body-sm text-ink-muted" role="status">
          {copy.loadingSlots}
        </p>
      ) : !slots ? (
        <FormAlert>{daySlots.error}</FormAlert>
      ) : slots.slots.length === 0 ? (
        <p className="m-0 text-body text-ink-muted">
          {slots.workingHours ? copy.noSlots : copy.notWorking}
        </p>
      ) : (
        <div
          role="radiogroup"
          aria-label={copy.slotsLabel(formatLongDate(startOfLocalDay(date), locale))}
          className="grid grid-cols-[repeat(auto-fill,minmax(84px,1fr))] gap-2"
        >
          {slots.slots.map((item) => (
            <button
              key={item.start}
              type="button"
              role="radio"
              aria-checked={time === item.start}
              onClick={() => onPick(item.start)}
              className={cn(
                "h-11 rounded-md border text-label tabular-nums transition-colors",
                time === item.start
                  ? "border-gold-ink bg-gold text-on-gold"
                  : "border-line hover:border-gold-ink",
              )}
            >
              {item.start}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
