"use client";

import { useEffect, useState } from "react";

import { freeSlots, specialistCalendar } from "@/data/shop/commerce.actions";
import type { ShopCalendar, ShopSlots } from "@/domain/shop-account";
import type { Locale } from "@/lib/i18n/locales";

import { failureText, useShopAction } from "../account/use-shop-action";
import { calendarRange } from "./calendar";

/** Client data of the booking strip: day statuses and one day's free times. */

export type CalendarState =
  | { status: "idle"; calendar: null }
  | { status: "loading"; calendar: null }
  | { status: "ready"; calendar: ShopCalendar }
  | { status: "error"; calendar: null };

interface Selection {
  specialistId: number | null;
  serviceId: number | null;
  locationId: number | null;
}

/**
 * The calendar of the chosen specialist, service and clinic over the strip's
 * 30 days, cached per selection (going back and forth never refetches). A reply
 * that arrives after the selection changed is dropped. A failure is a state,
 * not an error: the strip falls back to unmarked days.
 */
export function useCalendar(
  locale: Locale,
  { specialistId, serviceId, locationId }: Selection,
  today: string,
): CalendarState {
  const [cache, setCache] = useState<Record<string, ShopCalendar | "error">>({});
  const key =
    specialistId && serviceId && locationId
      ? `${specialistId}:${serviceId}:${locationId}:${today}`
      : null;
  const entry = key ? cache[key] : undefined;
  const missing = key !== null && entry === undefined;

  useEffect(() => {
    if (!key || !missing || !specialistId || !serviceId || !locationId) return;
    let stale = false;
    const { from, to } = calendarRange(today);
    const store = (value: ShopCalendar | "error") => {
      if (!stale) setCache((previous) => ({ ...previous, [key]: value }));
    };
    specialistCalendar({ locale, specialistId, serviceId, locationId, from, to })
      .then((result) => {
        store(result.ok && result.data.locationId === locationId ? result.data : "error");
      })
      .catch(() => store("error"));
    return () => {
      stale = true;
    };
  }, [key, missing, locale, specialistId, serviceId, locationId, today]);

  if (!key) return { status: "idle", calendar: null };
  if (entry === undefined) return { status: "loading", calendar: null };
  if (entry === "error") return { status: "error", calendar: null };
  return { status: "ready", calendar: entry };
}

export interface DaySlots {
  /** Times of the selected day once loaded (`null` while loading or after a failure). */
  slots: ShopSlots | null;
  /** The loaded answer belongs to the current selection. */
  ready: boolean;
  error: string | null;
  /** Drops the loaded times and fetches them again (a lost race, a stale list). */
  reload: () => void;
}

/** The free times of one day (public Server Action), refetched when the selection changes. */
export function useDaySlots(
  locale: Locale,
  { specialistId, serviceId, locationId }: Selection,
  date: string | null,
): DaySlots {
  const runner = useShopAction(locale);
  const [loaded, setLoaded] = useState<{ key: string; slots: ShopSlots | null } | null>(null);
  const [reloads, setReloads] = useState(0);
  const key =
    specialistId && serviceId && locationId && date
      ? `${specialistId}:${serviceId}:${locationId}:${date}`
      : null;
  const load = runner.run;

  useEffect(() => {
    if (!key || !specialistId || !serviceId || !locationId || !date) return;
    let stale = false;
    void load((csrf) => {
      void csrf;
      return freeSlots({ locale, specialistId, serviceId, locationId, date });
    }).then((result) => {
      if (stale) return;
      setLoaded({
        key,
        slots: result.ok && result.data.locationId === locationId ? result.data : null,
      });
    });
    return () => {
      stale = true;
    };
  }, [key, locale, specialistId, serviceId, locationId, date, load, reloads]);

  const ready = key !== null && loaded?.key === key;
  return {
    slots: ready ? loaded.slots : null,
    ready: ready && !runner.pending,
    error: runner.error ? failureText(runner.error, locale) : null,
    reload: () => {
      setLoaded(null);
      setReloads((count) => count + 1);
    },
  };
}
