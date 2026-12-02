import type { ShopAppointment } from "@/domain/shop-account";
import type { Locale } from "@/lib/i18n/locales";

import { shopHref } from "../routing/routes";

/**
 * Rescheduling reuses the booking page: `?mode=reschedule&appointment=<id>` on
 * both route trees (no extra routes). These are the pure rules around it.
 */

export function rescheduleHref(locale: Locale, appointmentId: number) {
  return shopHref(locale, { kind: "booking" }, { mode: "reschedule", appointment: appointmentId });
}

/** The appointment id of a reschedule URL, or `null` when the page is not in that mode. */
export function parseReschedule(params: {
  mode?: string | undefined;
  appointment?: string | undefined;
}): number | null {
  if (params.mode !== "reschedule") return null;
  const id = Number(params.appointment);
  return Number.isInteger(id) && id > 0 ? id : null;
}

/** The appointment the URL names, if it is the customer's and may still be moved. */
export function findReschedulable(
  items: ReadonlyArray<ShopAppointment>,
  id: number,
): ShopAppointment | null {
  const found = items.find((item) => item.id === id);
  return found && found.canReschedule ? found : null;
}

export type RescheduleFailure = "not_allowed" | "slot_gone" | "start_invalid" | "other";

/**
 * Classifies a failed reschedule: the appointment can no longer be moved; the
 * chosen time is no longer free (reload the day's times); the start itself was
 * refused (past, out of range, unchanged: show the API's message on the time
 * step); or anything else (show the API's own message).
 */
export function rescheduleFailureKind(
  code: string | undefined,
  fieldErrors: Record<string, string> | undefined,
): RescheduleFailure {
  if (code === "reschedule_not_allowed") return "not_allowed";
  if (code === "slot_unavailable" || code === "slot_taken" || code === "outside_working_hours") {
    return "slot_gone";
  }
  return fieldErrors?.start !== undefined ? "start_invalid" : "other";
}
