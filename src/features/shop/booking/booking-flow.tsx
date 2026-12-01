"use client";

import Image from "next/image";
import Link from "next/link";
import { useState } from "react";

import { Button, buttonStyles } from "@/components/ui/button";
import { Field, TextArea } from "@/components/ui/field";
import { Icon } from "@/components/ui/icon";
import { acceptTerms } from "@/data/shop/account.actions";
import { bookAppointment } from "@/data/shop/commerce.actions";
import type { ShopLocation } from "@/domain/shop";
import type { ShopAppointment } from "@/domain/shop-account";
import { useIdempotencyKey } from "@/lib/actions/idempotency";
import { track } from "@/lib/analytics/track";
import { cn } from "@/lib/cn";
import { formatDuration, formatLongDate, formatTime } from "@/lib/format";
import type { Locale } from "@/lib/i18n/locales";

import { FormAlert } from "../account/controls";
import { PhoneGate } from "../account/phone-gate";
import { useSignedInHint } from "../account/session-context";
import { failureText, useShopAction } from "../account/use-shop-action";
import { bookingCopy } from "../copy/booking";
import { commonCopy } from "../copy/common";
import { shopHref, shopPath } from "../routing/routes";
import { DayStrip } from "./day-strip";
import { TimeGrid } from "./time-grid";
import { useCalendar, useDaySlots } from "./use-booking-data";
import { hasSignedInHint, runShopAction } from "../shared/action-client";

/**
 * Booking (contract §2.11): specialist → service → clinic → date and time →
 * confirm. The selection lives in the URL so directory links open the
 * right step and sign-in returns to it. Free times come from the public
 * slots endpoint; confirming needs a session and a phone (the gate), and a
 * lost race (`slot_taken`) reloads the day's times.
 */

export interface BookingSpecialist {
  id: number;
  name: string;
  roleLabel: string;
  photo: string | null;
  experienceYears: number | null;
  locations: ReadonlyArray<ShopLocation>;
  services: ReadonlyArray<{ id: number; name: string; durationMin: number; price: number }>;
}

interface Selection {
  specialist: number | null;
  service: number | null;
  location: number | null;
  date: string | null;
  time: string | null;
}

export function selectionQuery(selection: Selection) {
  return {
    specialist: selection.specialist ?? undefined,
    service: selection.service ?? undefined,
    location: selection.location ?? undefined,
    date: selection.date ?? undefined,
    time: selection.time ?? undefined,
  };
}

export function BookingFlow({
  locale,
  specialists,
  initial,
  today,
  termsVersion,
  termsHref,
}: {
  locale: Locale;
  specialists: ReadonlyArray<BookingSpecialist>;
  initial: Selection;
  today: string;
  termsVersion: string | null;
  termsHref: string;
}) {
  const copy = bookingCopy[locale].booking;
  const money = bookingCopy[locale].money;
  const common = commonCopy[locale];
  const [selection, setSelection] = useState<Selection>(initial);
  const [note, setNote] = useState("");
  const [gateOpen, setGateOpen] = useState(false);
  const [consent, setConsent] = useState(false);
  const [booked, setBooked] = useState<ShopAppointment | null>(null);
  const bookRunner = useShopAction(locale);
  const key = useIdempotencyKey();
  const signedIn = useSignedInHint();
  const [startedTracking, setStartedTracking] = useState(false);

  const specialist = specialists.find((item) => item.id === selection.specialist) ?? null;
  const service = specialist?.services.find((item) => item.id === selection.service) ?? null;
  const location = specialist?.locations.find((item) => item.id === selection.location) ?? null;
  const visibleSpecialists =
    selection.service && !selection.specialist
      ? specialists.filter((item) => item.services.some((s) => s.id === selection.service))
      : specialists;
  const ids = {
    specialistId: specialist?.id ?? null,
    serviceId: service?.id ?? null,
    locationId: location?.id ?? null,
  };
  const calendar = useCalendar(locale, ids, today);
  const daySlots = useDaySlots(locale, ids, selection.date);
  const slots = daySlots.slots;

  const update = (patch: Partial<Selection>) => {
    const next = { ...selection, ...patch };
    // The first thing the visitor picks (not a reset) starts the funnel, once per visit to the page.
    if (!startedTracking && Object.values(patch).some((value) => value !== null)) {
      setStartedTracking(true);
      track("booking_start");
    }
    if (
      next.specialist !== selection.specialist ||
      next.service !== selection.service ||
      next.location !== selection.location ||
      next.date !== selection.date
    ) {
      key.renew();
    } else if (next.time !== selection.time) {
      key.renew();
    }
    setSelection(next);
    window.history.replaceState(
      null,
      "",
      shopHref(locale, { kind: "booking" }, selectionQuery(next)),
    );
  };

  const slot = slots?.slots.find((item) => item.start === selection.time) ?? null;
  const currentPath = shopHref(locale, { kind: "booking" }, selectionQuery(selection));

  const confirm = async () => {
    if (!specialist || !service || !location || !slot) return;
    if (!hasSignedInHint()) {
      window.location.assign(shopHref(locale, { kind: "signIn" }, { next: currentPath }));
      return;
    }
    const result = key.settle(
      await bookRunner.run((csrf) =>
        bookAppointment({
          locale,
          specialistId: specialist.id,
          serviceId: service.id,
          locationId: location.id,
          start: slot.startAt,
          note,
          idempotencyKey: key.key,
          csrf,
        }),
      ),
    );
    if (result.ok) {
      track("booking_confirmed", { service_id: service.id, specialist_id: specialist.id });
      setBooked(result.data);
      return;
    }
    if (result.code === "phone_required") setGateOpen(true);
    else if (result.code === "terms_update_required") setConsent(true);
    else if (result.fieldErrors?.location_id) {
      update({
        location: specialist.locations.length === 1 ? location.id : null,
        date: null,
        time: null,
      });
    } else if (result.code === "slot_taken" || result.fieldErrors?.start) {
      update({ time: null });
      daySlots.reload();
    }
  };

  const accept = async () => {
    if (!termsVersion) return;
    const result = await runShopAction(locale, (csrf) =>
      acceptTerms({ locale, termsVersion, csrf }),
    );
    if (result.ok) {
      setConsent(false);
      await confirm();
    }
  };

  if (booked) {
    return (
      <section
        role="status"
        className="flex flex-col items-center gap-4 rounded-lg border border-line bg-surface-raised px-6 py-14 text-center"
      >
        <span className="flex size-16 animate-pop-in items-center justify-center rounded-full bg-success-soft text-success">
          <Icon name="check" size={30} strokeWidth={2} />
        </span>
        <h2 className="m-0 font-serif text-headline-sm font-semibold">{copy.successTitle}</h2>
        <p className="m-0 text-lead text-ink">
          {booked.specialist.name} · {booked.service.name}
        </p>
        <p className="m-0 text-body text-ink-muted">
          {formatLongDate(booked.start, locale)}, {formatTime(booked.start)}
        </p>
        <div className="flex flex-col gap-1 text-body">
          <strong>{booked.location.name}</strong>
          <span>{booked.location.address}</span>
          {booked.location.directions ? <span>{booked.location.directions}</span> : null}
        </div>
        <p className="m-0 max-w-[460px] text-body text-ink-muted">{copy.successBody}</p>
        <div className="flex flex-wrap justify-center gap-2 pt-2">
          <Link
            href={shopPath(locale, { kind: "appointments" })}
            className={buttonStyles({ size: "lg" })}
          >
            {copy.toAppointments}
          </Link>
          <Button
            variant="secondary"
            size="lg"
            onClick={() => {
              setBooked(null);
              setNote("");
              update({ specialist: null, service: null, location: null, date: null, time: null });
            }}
          >
            {copy.bookAnother}
          </Button>
        </div>
      </section>
    );
  }

  const stepClass =
    "flex flex-col gap-4 rounded-lg border border-line bg-surface-raised p-[clamp(18px,2.4vw,28px)]";
  const heading = (number: number, title: string, done: string | null, onChange?: () => void) => (
    // One row in every state: the change button never wraps under a long
    // name, so done steps line up (polish).
    <div className="flex items-center justify-between gap-3">
      <h2 className="m-0 flex min-w-0 flex-1 items-center gap-3 text-subheading">
        <span
          className={cn(
            "flex size-8 shrink-0 items-center justify-center rounded-full text-label",
            done ? "bg-gold text-on-gold" : "bg-gold-soft text-gold-ink",
          )}
        >
          {done ? <Icon name="check" size={16} strokeWidth={2.2} /> : number}
        </span>
        <span className="min-w-0 text-pretty">{done ?? title}</span>
      </h2>
      {done && onChange ? (
        <Button variant="ghost" size="sm" className="shrink-0" onClick={onChange}>
          {copy.change}
        </Button>
      ) : null}
    </div>
  );

  return (
    <div className="flex flex-col gap-4">
      {/* 1. Specialist */}
      <section className={stepClass} aria-label={copy.steps.specialist}>
        {heading(
          1,
          copy.chooseSpecialist,
          specialist ? `${specialist.name} · ${specialist.roleLabel}` : null,
          () => update({ specialist: null, location: null, date: null, time: null }),
        )}
        {!specialist ? (
          visibleSpecialists.length === 0 ? (
            <p className="m-0 text-body text-ink-muted">{copy.noSpecialists}</p>
          ) : (
            <ul className="m-0 grid list-none gap-3 p-0 sm:grid-cols-2">
              {visibleSpecialists.map((item) => (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() =>
                      update({
                        specialist: item.id,
                        service: item.services.some((s) => s.id === selection.service)
                          ? selection.service
                          : null,
                        location:
                          item.locations.length === 1 ? (item.locations[0]?.id ?? null) : null,
                        date: null,
                        time: null,
                      })
                    }
                    className="flex w-full items-center gap-4 rounded-md border border-line p-3 text-left transition-colors hover:border-gold-ink hover:bg-gold-soft/40"
                  >
                    <span className="relative size-16 shrink-0 overflow-hidden rounded-full bg-image-well">
                      {item.photo ? (
                        <Image src={item.photo} alt="" fill sizes="64px" className="object-cover" />
                      ) : (
                        <span className="flex size-full items-center justify-center text-ink-muted">
                          <Icon name="user" size={26} />
                        </span>
                      )}
                    </span>
                    <span className="flex min-w-0 flex-col">
                      <span className="font-serif text-[20px] leading-6 font-semibold">
                        {item.name}
                      </span>
                      <span className="text-body-sm text-ink-muted">
                        {item.roleLabel}
                        {item.experienceYears ? ` · ${copy.experience(item.experienceYears)}` : ""}
                      </span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )
        ) : null}
      </section>

      {/* 2. Service */}
      {specialist ? (
        <section className={stepClass} aria-label={copy.steps.service}>
          {heading(2, copy.chooseService, service ? service.name : null, () =>
            update({ service: null, date: null, time: null }),
          )}
          {!service ? (
            <ul className="m-0 flex list-none flex-col gap-2 p-0">
              {specialist.services.map((item) => (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() =>
                      update({
                        service: item.id,
                        date: location ? (selection.date ?? today) : null,
                        time: null,
                      })
                    }
                    className="flex w-full items-center justify-between gap-4 rounded-md border border-line p-4 text-left transition-colors hover:border-gold-ink hover:bg-gold-soft/40"
                  >
                    <span className="flex flex-col">
                      <span className="text-label">{item.name}</span>
                      <span className="text-body-sm text-ink-muted">
                        {formatDuration(item.durationMin, locale)}
                      </span>
                    </span>
                    <span className="text-label tabular-nums">{money(item.price)}</span>
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
        </section>
      ) : null}

      {specialist && service ? (
        <section className={stepClass} aria-label={copy.steps.location}>
          {heading(
            3,
            copy.chooseLocation,
            location?.name ?? null,
            specialist.locations.length > 1
              ? () => update({ location: null, date: null, time: null })
              : undefined,
          )}
          {bookRunner.error?.fieldErrors?.location_id ? (
            <FormAlert>{bookRunner.error.fieldErrors.location_id}</FormAlert>
          ) : null}
          {location ? (
            <p className="m-0 text-body-sm text-ink-muted">{location.address}</p>
          ) : (
            <ul className="m-0 grid list-none gap-2 p-0 sm:grid-cols-2">
              {specialist.locations.map((clinic) => (
                <li key={clinic.id}>
                  <button
                    type="button"
                    onClick={() => {
                      bookRunner.setError(null);
                      update({ location: clinic.id, date: null, time: null });
                    }}
                    className="flex h-full w-full flex-col gap-1 rounded-md border border-line p-4 text-left transition-colors hover:border-gold-ink hover:bg-gold-soft/40"
                  >
                    <span className="text-label">{clinic.name}</span>
                    <span className="text-body-sm text-ink-muted">{clinic.address}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      ) : null}

      {/* Date and time */}
      {specialist && service && location ? (
        <section className={stepClass} aria-label={`${copy.steps.date}, ${copy.steps.time}`}>
          {heading(4, copy.chooseDate, null)}
          <DayStrip
            locale={locale}
            today={today}
            date={selection.date}
            calendar={calendar}
            onPick={(date, time) => {
              bookRunner.setError(null);
              update({ date, time: time ?? null });
            }}
          />
          {selection.date ? (
            <TimeGrid
              locale={locale}
              date={selection.date}
              daySlots={daySlots}
              time={selection.time}
              onPick={(time) => update({ time })}
              notice={
                !slot && bookRunner.error?.code === "slot_taken" ? (
                  <FormAlert>{copy.slotTaken}</FormAlert>
                ) : null
              }
            />
          ) : null}
        </section>
      ) : null}

      {specialist && service && location && slot ? (
        <section className={cn(stepClass, "border-gold-ink")} aria-labelledby="booking-confirm">
          <h2 id="booking-confirm" className="m-0 font-serif text-[26px] leading-8 font-semibold">
            {copy.summaryTitle}
          </h2>
          <dl className="m-0 grid gap-3 text-body sm:grid-cols-2">
            <div className="flex flex-col">
              <dt className="text-body-sm text-ink-muted">{copy.steps.specialist}</dt>
              <dd className="m-0 font-semibold">{specialist.name}</dd>
            </div>
            <div className="flex flex-col">
              <dt className="text-body-sm text-ink-muted">{copy.steps.service}</dt>
              <dd className="m-0 font-semibold">{service.name}</dd>
            </div>
            <div className="flex flex-col">
              <dt className="text-body-sm text-ink-muted">{copy.steps.time}</dt>
              <dd className="m-0 font-semibold">
                {formatLongDate(slot.startAt, locale)}, {slot.start}–{slot.end}
              </dd>
            </div>
            <div className="flex flex-col">
              <dt className="text-body-sm text-ink-muted">{copy.price}</dt>
              <dd className="m-0 font-semibold tabular-nums">
                {money(slots?.price ?? service.price)} ·{" "}
                {formatDuration(slots?.durationMin ?? service.durationMin, locale)}
              </dd>
            </div>
            <div className="flex flex-col sm:col-span-2">
              <dt className="text-body-sm text-ink-muted">{copy.where}</dt>
              <dd className="m-0 flex flex-col">
                <strong>{location.name}</strong>
                <span>{location.address}</span>
                {location.directions ? <span>{location.directions}</span> : null}
              </dd>
            </div>
          </dl>
          <Field label={copy.noteLabel}>
            {(control) => (
              <TextArea
                {...control}
                rows={2}
                maxLength={300}
                placeholder={copy.notePlaceholder}
                value={note}
                onChange={(event) => setNote(event.target.value)}
              />
            )}
          </Field>
          {consent ? (
            <div role="alert" className="flex flex-col gap-3 rounded-md bg-gold-soft p-4">
              <p className="m-0 text-label">{common.consent.title}</p>
              <p className="m-0 text-body-sm text-ink">{common.consent.body}</p>
              <div className="flex flex-wrap gap-2">
                <a
                  href={termsHref}
                  target="_blank"
                  rel="noopener"
                  className={buttonStyles({ variant: "ghost", size: "sm" })}
                >
                  {common.consent.read}
                </a>
                <Button size="sm" onClick={() => void accept()}>
                  {common.consent.accept}
                </Button>
              </div>
            </div>
          ) : null}
          {bookRunner.error &&
          !["phone_required", "terms_update_required"].includes(bookRunner.error.code ?? "") ? (
            <FormAlert>
              {bookRunner.error.code === "slot_taken"
                ? copy.slotTaken
                : failureText(bookRunner.error, locale)}
            </FormAlert>
          ) : null}
          <Button
            size="xl"
            lift
            onClick={() => void confirm()}
            disabled={bookRunner.pending}
            aria-busy={bookRunner.pending || undefined}
          >
            {signedIn ? copy.confirm : copy.signInToConfirm}
          </Button>
        </section>
      ) : null}

      <PhoneGate
        locale={locale}
        open={gateOpen}
        onOpenChange={setGateOpen}
        next={currentPath}
        onAttached={() => void confirm()}
      />
    </div>
  );
}
