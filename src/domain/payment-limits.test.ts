import { describe, expect, it } from "vitest";

import {
  limitViolation,
  mapPaymentLimits,
  payableProviders,
  readAmountOutOfRange,
  selectedProvider,
} from "./payment-limits";

const LIMITS = { alifpay: { min: 500, max: 200_000_000 } } as const;
const ALL = ["click", "payme", "uzum", "alifpay"] as const;

describe("mapPaymentLimits", () => {
  it("maps the API block and treats a missing one as no limits", () => {
    expect(mapPaymentLimits({ alifpay: { min: 500, max: 200000000 } })).toEqual(LIMITS);
    expect(mapPaymentLimits(undefined)).toEqual({});
    expect(mapPaymentLimits(null)).toEqual({});
    expect(mapPaymentLimits({})).toEqual({});
  });

  it("drops unknown providers and malformed ranges", () => {
    expect(
      mapPaymentLimits({
        paynet: { min: 1, max: 2 },
        alifpay: { min: 900, max: 100 },
      }),
    ).toEqual({});
    expect(mapPaymentLimits({ alifpay: { min: "x", max: 5 } })).toEqual({});
    expect(mapPaymentLimits({ alifpay: { min: 500.9, max: 1000.2 } })).toEqual({
      alifpay: { min: 500, max: 1000 },
    });
  });
});

describe("limitViolation", () => {
  it("is null inside the range (bounds included), when unlimited or total unknown", () => {
    expect(limitViolation(LIMITS, "alifpay", 500)).toBeNull();
    expect(limitViolation(LIMITS, "alifpay", 200_000_000)).toBeNull();
    expect(limitViolation(LIMITS, "click", 1)).toBeNull();
    expect(limitViolation(LIMITS, "alifpay", null)).toBeNull();
  });

  it("returns the range outside it", () => {
    expect(limitViolation(LIMITS, "alifpay", 499)).toEqual(LIMITS.alifpay);
    expect(limitViolation(LIMITS, "alifpay", 200_000_001)).toEqual(LIMITS.alifpay);
  });
});

describe("selectedProvider", () => {
  it("keeps the preference while payable, else the first payable one", () => {
    expect(selectedProvider(ALL, LIMITS, 100_000, "alifpay")).toBe("alifpay");
    expect(selectedProvider(ALL, LIMITS, 100_000, null)).toBe("click");
    expect(selectedProvider(ALL, LIMITS, 100, "alifpay")).toBe("click");
  });

  it("skips a disabled first provider and returns null when none can take it", () => {
    expect(selectedProvider(["alifpay", "click"], LIMITS, 100, null)).toBe("click");
    expect(selectedProvider(["alifpay"], LIMITS, 100, null)).toBeNull();
    expect(payableProviders(ALL, LIMITS, 100)).toEqual(["click", "payme", "uzum"]);
  });
});

describe("readAmountOutOfRange", () => {
  it("reads the 409 details and refuses anything else", () => {
    expect(readAmountOutOfRange({ provider: "alifpay", min: 500, max: 200000000 })).toEqual({
      provider: "alifpay",
      limit: { min: 500, max: 200000000 },
    });
    expect(readAmountOutOfRange({ provider: "paynet", min: 1, max: 2 })).toBeNull();
    expect(readAmountOutOfRange({ provider: "alifpay" })).toBeNull();
    expect(readAmountOutOfRange(undefined)).toBeNull();
  });
});
