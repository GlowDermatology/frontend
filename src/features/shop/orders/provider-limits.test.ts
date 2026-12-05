import { describe, expect, it } from "vitest";

import { ordersCopy } from "../copy/orders";
import { paymentFailureText, providerLimitReason } from "./provider-limits";

describe("provider limit texts", () => {
  it("names the provider and its range in every language", () => {
    const limit = { min: 500, max: 200_000_000 };
    const en = ordersCopy.en.money;
    expect(providerLimitReason("en", "alifpay", limit)).toBe(
      `Alifpay accepts ${en(500)} – ${en(200_000_000)}`,
    );
    expect(providerLimitReason("uz", "alifpay", limit)).toContain("Alifpay");
    expect(providerLimitReason("ru", "alifpay", limit)).toContain("Alifpay");
  });

  it("shows a 409 amount_out_of_range with its range, else the API message", () => {
    const failure = {
      ok: false as const,
      error: "backend text",
      code: "amount_out_of_range",
      details: { provider: "alifpay", min: 500, max: 200000000 },
    };
    expect(paymentFailureText(failure, "en")).toContain("Alifpay accepts");
    expect(paymentFailureText({ ...failure, details: {} }, "en")).toBe("backend text");
    expect(paymentFailureText({ ok: false, error: "x", code: "other" }, "en")).toBe("x");
  });
});
