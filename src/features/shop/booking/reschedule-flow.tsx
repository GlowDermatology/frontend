"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { AlertDialog, AlertDialogCancel } from "@/components/ui/dialog";
import { useToast } from "@/components/ui/toast";
import { rescheduleAppointment } from "@/data/shop/commerce.actions";
import type { ShopAppointment } from "@/domain/shop-account";
import { track } from "@/lib/analytics/track";
import { useIdempotencyKey } from "@/lib/actions/idempotency";
import { formatDuration, formatLongDate, formatTime } from "@/lib/format";
import type { Locale } from "@/lib/i18n/locales";

import { FormAlert } from "../account/controls";
import { failureText, useShopAction } from "../account/use-shop-action";
import { bookingCopy } from "../copy/booking";
import { shopPath } from "../routing/routes";
import { DayStrip } from "./day-strip";
import { rescheduleFailureKind } from "./reschedule";
import { RescheduleUnavailable } from "./reschedule-unavailable";
import { TimeGrid } from "./time-grid";
import { useCalendar, useDaySlots } from "./use-booking-data";

/**
 * Moves an own appointment (contract: `POST appointments/{id}/reschedule/`).
 * The specialist, service and clinic are fixed and shown in a locked card; the
 * customer picks a new day and time with the same markers and "Nearest" shortcut
 * as in booking, then confirms "old → new" in a dialog.
 */
export function RescheduleFlow({
  locale,
  appointment,
  today,
}: {
  locale: Locale;
  appointment: ShopAppointment;
  today: string;
}) {
  const copy = bookingCopy[locale].booking;
  const t = copy.reschedule;
  const money = bookingCopy[locale].money;
  const router = useRouter();
  const toast = useToast();
  const [selection, setSelection] = useState<{ date: string | null; time: string | null }>({
    date: null,
    time: null,
  });
  const [open, setOpen] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [blocked, setBlocked] = useState(false);
  const runner = useShopAction(locale);
  const key = useIdempotencyKey();

  const ids = {
    specialistId: appointment.specialist.id,
    serviceId: appointment.service.id,
    locationId: appointment.location.id,
  };
  const calendar = useCalendar(locale, ids, today);
  const daySlots = useDaySlots(locale, ids, selection.date);
  const slot = daySlots.slots?.slots.find((item) => item.start === selection.time) ?? null;
  const sameTime = slot ? Date.parse(slot.startAt) === Date.parse(appointment.start) : false;
  const was = `${formatLongDate(appointment.start, locale)}, ${formatTime(appointment.start)}`;
  const next = slot ? `${formatLongDate(slot.startAt, locale)}, ${slot.start}` : null;

  if (blocked) return <RescheduleUnavailable locale={locale} />;

  const choose = (date: string | null, time: string | null) => {
    setNotice(null);
    runner.setError(null);
    key.renew();
    setSelection({ date, time });
  };

  const submit = async () => {
    if (!slot) return;
    const result = key.settle(
      await runner.run((csrf) =>
        rescheduleAppointment({
          locale,
          id: appointment.id,
          start: slot.startAt,
          idempotencyKey: key.key,
          csrf,
        }),
      ),
    );
    setOpen(false);
    if (result.ok) {
      track("booking_rescheduled", {
        specialist_id: appointment.specialist.id,
        service_id: appointment.service.id,
        location_id: appointment.location.id,
      });
      toast({
        title: t.success,
        description: t.successBody(
          `${formatLongDate(result.data.start, locale)}, ${formatTime(result.data.start)}`,
        ),
      });
      router.push(shopPath(locale, { kind: "appointments" }));
      return;
    }
    const kind = rescheduleFailureKind(result.code, result.fieldErrors);
    if (kind === "not_allowed") setBlocked(true);
    else if (kind === "slot_gone") {
      setNotice(t.slotGone);
      setSelection((current) => ({ ...current, time: null }));
      daySlots.reload();
    } else if (kind === "start_invalid") {
      setNotice(result.fieldErrors?.start ?? failureText(result, locale));
      setSelection((current) => ({ ...current, time: null }));
    }
  };

  const card =
    "flex flex-col gap-4 rounded-lg border border-line bg-surface-raised p-[clamp(18px,2.4vw,28px)]";
  const failure =
    runner.error && rescheduleFailureKind(runner.error.code, runner.error.fieldErrors) === "other"
      ? failureText(runner.error, locale)
      : null;

  return (
    <div className="flex flex-col gap-4">
      <section className={card} aria-labelledby="reschedule-current">
        <h2 id="reschedule-current" className="m-0 text-subheading">
          {t.current}
        </h2>
        <dl className="m-0 grid gap-3 text-body sm:grid-cols-2">
          <div className="flex flex-col">
            <dt className="text-body-sm text-ink-muted">{copy.steps.specialist}</dt>
            <dd className="m-0 font-semibold">
              {appointment.specialist.name} · {appointment.specialist.roleLabel}
            </dd>
          </div>
          <div className="flex flex-col">
            <dt className="text-body-sm text-ink-muted">{copy.steps.service}</dt>
            <dd className="m-0 font-semibold">{appointment.service.name}</dd>
          </div>
          <div className="flex flex-col">
            <dt className="text-body-sm text-ink-muted">{t.from}</dt>
            <dd className="m-0 font-semibold">{was}</dd>
          </div>
          <div className="flex flex-col">
            <dt className="text-body-sm text-ink-muted">{copy.price}</dt>
            <dd className="m-0 font-semibold tabular-nums">
              {money(appointment.price)} · {formatDuration(appointment.durationMin, locale)}
            </dd>
          </div>
          <div className="flex flex-col sm:col-span-2">
            <dt className="text-body-sm text-ink-muted">{copy.where}</dt>
            <dd className="m-0 flex flex-col">
              <strong>{appointment.location.name}</strong>
              <span>{appointment.location.address}</span>
            </dd>
          </div>
        </dl>
        <p className="m-0 text-body-sm text-ink-muted">{t.locked}</p>
      </section>

      <section className={card} aria-label={`${copy.steps.date}, ${copy.steps.time}`}>
        <h2 className="m-0 text-subheading">{copy.chooseDate}</h2>
        <DayStrip
          locale={locale}
          today={today}
          date={selection.date}
          calendar={calendar}
          onPick={(date, time) => choose(date, time ?? null)}
        />
        {selection.date ? (
          <TimeGrid
            locale={locale}
            date={selection.date}
            daySlots={daySlots}
            time={selection.time}
            onPick={(time) => choose(selection.date, time)}
            notice={notice ? <FormAlert>{notice}</FormAlert> : null}
          />
        ) : null}
      </section>

      <section className={card} aria-labelledby="reschedule-confirm">
        <h2 id="reschedule-confirm" className="m-0 font-serif text-[26px] leading-8 font-semibold">
          {t.summary}
        </h2>
        {slot && next ? (
          <p className="m-0 flex flex-wrap items-center gap-x-3 gap-y-1 text-body">
            <span className="text-ink-muted line-through">{was}</span>
            <span aria-hidden>→</span>
            <span className="sr-only">{t.to}:</span>
            <strong>{next}</strong>
          </p>
        ) : (
          <p id="reschedule-reason" className="m-0 text-body-sm text-ink-muted">
            {t.pickTime}
          </p>
        )}
        {sameTime ? (
          <p id="reschedule-same" className="m-0 text-body-sm text-ink-muted">
            {t.sameTime}
          </p>
        ) : null}
        <FormAlert>{failure}</FormAlert>
        <Button
          size="xl"
          lift
          onClick={() => setOpen(true)}
          disabled={!slot || sameTime || runner.pending}
          aria-describedby={!slot ? "reschedule-reason" : sameTime ? "reschedule-same" : undefined}
          aria-busy={runner.pending || undefined}
        >
          {t.confirm}
        </Button>
      </section>

      <AlertDialog
        open={open}
        onOpenChange={setOpen}
        title={t.confirmTitle}
        description={
          <p className="m-0 text-body text-ink-muted">{t.confirmBody(was, next ?? "")}</p>
        }
      >
        <div className="flex flex-wrap justify-end gap-2">
          <AlertDialogCancel asChild>
            <Button variant="secondary">{t.no}</Button>
          </AlertDialogCancel>
          <Button
            onClick={() => void submit()}
            disabled={runner.pending}
            aria-busy={runner.pending || undefined}
          >
            {t.yes}
          </Button>
        </div>
      </AlertDialog>
    </div>
  );
}
