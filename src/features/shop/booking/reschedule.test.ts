import { describe, expect, it } from "vitest";

import type { ShopAppointment } from "@/domain/shop-account";

import { bookingCopy } from "../copy/booking";
import {
  findReschedulable,
  parseReschedule,
  rescheduleFailureKind,
  rescheduleHref,
} from "./reschedule";

const appointment = (id: number, canReschedule: boolean) =>
  ({ id, canReschedule }) as ShopAppointment;

describe("parseReschedule", () => {
  it("reads the id in reschedule mode", () => {
    expect(parseReschedule({ mode: "reschedule", appointment: "42" })).toBe(42);
  });

  it("rejects other modes and invalid ids", () => {
    expect(parseReschedule({})).toBeNull();
    expect(parseReschedule({ appointment: "42" })).toBeNull();
    expect(parseReschedule({ mode: "book", appointment: "42" })).toBeNull();
    for (const bad of [undefined, "", "0", "-3", "4.5", "abc", "1e3x"]) {
      expect(parseReschedule({ mode: "reschedule", appointment: bad })).toBeNull();
    }
  });
});

describe("rescheduleHref", () => {
  it("points the booking page of both route trees at the appointment", () => {
    expect(rescheduleHref("uz", 7)).toBe("/qabulga-yozilish?mode=reschedule&appointment=7");
    expect(rescheduleHref("ru", 7)).toBe("/ru/book?mode=reschedule&appointment=7");
    expect(rescheduleHref("en", 7)).toBe("/en/book?mode=reschedule&appointment=7");
  });
});

describe("findReschedulable", () => {
  const items = [appointment(1, true), appointment(2, false)];

  it("returns an appointment only when it can still be moved", () => {
    expect(findReschedulable(items, 1)?.id).toBe(1);
    expect(findReschedulable(items, 2)).toBeNull();
    expect(findReschedulable(items, 99)).toBeNull();
  });
});

describe("rescheduleFailureKind", () => {
  it("maps the API codes", () => {
    expect(rescheduleFailureKind("reschedule_not_allowed", undefined)).toBe("not_allowed");
    expect(rescheduleFailureKind("slot_unavailable", undefined)).toBe("slot_gone");
    expect(rescheduleFailureKind("slot_taken", undefined)).toBe("slot_gone");
    expect(rescheduleFailureKind("outside_working_hours", undefined)).toBe("slot_gone");
    expect(rescheduleFailureKind("invalid", { start: "Qabul allaqachon shu vaqtda." })).toBe(
      "start_invalid",
    );
    expect(rescheduleFailureKind("network_error", undefined)).toBe("other");
    expect(rescheduleFailureKind(undefined, undefined)).toBe("other");
  });

  it("has copy for the messages the kinds map to", () => {
    for (const locale of ["uz", "ru", "en"] as const) {
      const t = bookingCopy[locale].booking.reschedule;
      expect(t.slotGone).not.toBe("");
      expect(t.unavailableBody).not.toBe("");
      expect(t.sameTime).not.toBe("");
    }
  });
});
