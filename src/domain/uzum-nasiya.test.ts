import { describe, expect, it } from "vitest";

import {
  chosenPlan,
  httpsUrl,
  mapNasiyaEligibility,
  mapNasiyaOffer,
  nasiyaBlockOf,
  nasiyaCanPlace,
  nasiyaCheckoutState,
  planDeposit,
  planTitle,
  refusalReason,
  type NasiyaEligibilityResult,
  type NasiyaTariff,
} from "./uzum-nasiya";

const verified = (balance: number | null = 5_000_000): NasiyaEligibilityResult => ({
  ok: true,
  data: mapNasiyaEligibility({ category: "verified", status: 4, can_buy: true, balance }),
});

describe("eligibility mapping", () => {
  it("never reads an unknown category or a missing can_buy as a buyer who may buy", () => {
    expect(mapNasiyaEligibility({ category: "x", status: 4, can_buy: true }).category).toBe(
      "refused",
    );
    expect(mapNasiyaEligibility({ category: "verified", status: 4 }).canBuy).toBe(false);
  });

  it("keeps only an https registration link, only for needs_registration", () => {
    const base = { category: "needs_registration", status: 1, can_buy: false };
    expect(
      mapNasiyaEligibility({ ...base, registration_url: "https://n.uz/r" }).registrationUrl,
    ).toBe("https://n.uz/r");
    expect(
      mapNasiyaEligibility({ ...base, registration_url: "javascript:alert(1)" }).registrationUrl,
    ).toBeNull();
    expect(httpsUrl("http://n.uz")).toBeNull();
    expect(
      mapNasiyaEligibility({
        category: "verified",
        status: 4,
        can_buy: true,
        registration_url: "https://n.uz",
      }).registrationUrl,
    ).toBeNull();
  });
});

describe("checkout state", () => {
  it("waits while loading or before an answer", () => {
    expect(nasiyaCheckoutState({ result: null, loading: true, total: 1 }).kind).toBe("loading");
    expect(nasiyaCheckoutState({ result: verified(), loading: true, total: 1 }).kind).toBe(
      "loading",
    );
  });

  it("lets a verified buyer within the limit place the order", () => {
    const state = nasiyaCheckoutState({ result: verified(), loading: false, total: 5_000_000 });
    expect(state).toEqual({ kind: "ready", balance: 5_000_000 });
    expect(nasiyaCanPlace(state)).toBe(true);
    const unknownLimit = nasiyaCheckoutState({
      result: verified(null),
      loading: false,
      total: 9e9,
    });
    expect(nasiyaCanPlace(unknownLimit)).toBe(true);
  });

  it("blocks an order above the limit", () => {
    const state = nasiyaCheckoutState({ result: verified(), loading: false, total: 5_000_001 });
    expect(state).toEqual({ kind: "over_limit", balance: 5_000_000, total: 5_000_001 });
    expect(nasiyaCanPlace(state)).toBe(false);
  });

  it("asks to register, with the under-review variant", () => {
    const result = (status: number): NasiyaEligibilityResult => ({
      ok: true,
      data: mapNasiyaEligibility({
        category: "needs_registration",
        status,
        can_buy: false,
        registration_url: "https://n.uz/r",
      }),
    });
    expect(nasiyaCheckoutState({ result: result(1), loading: false, total: 1 })).toMatchObject({
      kind: "needs_registration",
      registrationUrl: "https://n.uz/r",
      reviewing: false,
    });
    expect(nasiyaCheckoutState({ result: result(2), loading: false, total: 1 })).toMatchObject({
      reviewing: true,
    });
  });

  it("refuses with a reason, also a verified buyer who cannot buy", () => {
    const refused = (status: number, category = "refused"): NasiyaEligibilityResult => ({
      ok: true,
      data: mapNasiyaEligibility({ category, status, can_buy: false }),
    });
    expect(nasiyaCheckoutState({ result: refused(403), loading: false, total: 1 })).toMatchObject({
      kind: "refused",
      reason: "debt",
    });
    expect(
      nasiyaCheckoutState({ result: refused(4, "verified"), loading: false, total: 1 }),
    ).toMatchObject({ kind: "refused", reason: "overdue" });
  });

  it("turns failures into blocks", () => {
    const fail = (code: string) =>
      nasiyaCheckoutState({ result: { ok: false, code, error: "msg" }, loading: false, total: 1 });
    expect(fail("phone_required").kind).toBe("phone_required");
    expect(fail("provider_unavailable")).toEqual({ kind: "unavailable", message: "msg" });
    expect(fail("weird")).toEqual({ kind: "error", message: "msg" });
  });
});

describe("refusals and 409 details", () => {
  it("maps the buyer status codes", () => {
    expect(refusalReason(8)).toBe("blacklisted");
    expect(refusalReason(9)).toBe("blocked");
    expect(refusalReason(403)).toBe("debt");
    expect(refusalReason(13)).toBe("call_centre");
    expect(refusalReason(14)).toBe("call_centre");
    expect(refusalReason(77)).toBe("unknown");
  });

  it("reads the details of nasiya_registration_required and nasiya_refused", () => {
    expect(
      nasiyaBlockOf({
        code: "nasiya_registration_required",
        error: "",
        details: { registration_url: "https://n.uz/r", status: 2 },
      }),
    ).toEqual({
      kind: "needs_registration",
      registrationUrl: "https://n.uz/r",
      status: 2,
      reviewing: true,
    });
    expect(nasiyaBlockOf({ code: "nasiya_refused", error: "", details: { status: 9 } })).toEqual({
      kind: "refused",
      status: 9,
      reason: "blocked",
    });
    expect(nasiyaBlockOf({ code: "not_payable", error: "" })).toBeNull();
  });
});

describe("plans", () => {
  const offer = mapNasiyaOffer({
    order_id: 1,
    amount: 784_400,
    tariffs: [
      {
        tariff: "3 Default",
        name: "3 oy",
        title_uz: "3 oy",
        title_ru: "3 мес.",
        period_months: 3,
        available: true,
        error_message: "",
        month: 285_000,
        total: 855_000,
        deposit: 0,
        first_payment_date: "2026-11-23",
      },
      {
        tariff: "12 Default",
        name: "12 oy",
        title_uz: "12 oy",
        title_ru: "12 мес.",
        period_months: 12,
        available: false,
        error_message: "limit",
        month: 80_000,
        total: 960_000,
        deposit: 50_000,
        first_payment_date: null,
      },
    ],
  });

  it("maps every plan, keeping the unavailable ones with their reason", () => {
    expect(offer.tariffs).toHaveLength(2);
    expect(offer.tariffs[1]).toMatchObject({
      available: false,
      errorMessage: "limit",
      id: "12 Default",
    });
  });

  it("only an available plan can be chosen; nothing is chosen by default", () => {
    expect(chosenPlan(offer, null)).toBeNull();
    expect(chosenPlan(offer, "12 Default")).toBeNull();
    expect(chosenPlan(offer, "nope")).toBeNull();
    expect(chosenPlan(offer, "3 Default")?.month).toBe(285_000);
  });

  it("formats titles per language and hides a zero deposit", () => {
    const short = offer.tariffs[0] as NasiyaTariff;
    const long = offer.tariffs[1] as NasiyaTariff;
    expect(planTitle(short, "uz", "x")).toBe("3 oy");
    expect(planTitle(short, "ru", "x")).toBe("3 мес.");
    expect(planTitle(short, "en", "3 months")).toBe("3 months");
    expect(planDeposit(short)).toBeNull();
    expect(planDeposit(long)).toBe(50_000);
  });
});
