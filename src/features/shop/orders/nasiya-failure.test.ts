import { describe, expect, it } from "vitest";

import { keepPolling, paymentPhase, POLL_WINDOW_MS } from "./payment-phase";
import { nasiyaFailureText, paymentFailureText } from "./provider-limits";

describe("Uzum Nasiya failure texts", () => {
  it("words the Nasiya-only codes always, the shared codes only for Nasiya", () => {
    for (const locale of ["uz", "ru", "en"] as const) {
      const refused = paymentFailureText(
        { ok: false, error: "api", code: "nasiya_refused" },
        locale,
      );
      expect(refused).not.toBe("api");
      const shared = { ok: false as const, error: "api", code: "payment_in_progress" };
      expect(paymentFailureText(shared, locale)).toBe("api");
      expect(paymentFailureText(shared, locale, "click")).toBe("api");
      expect(paymentFailureText(shared, locale, "uzum_nasiya")).not.toBe("api");
    }
    expect(nasiyaFailureText({ code: "order_expired" }, "en", null)).toBeNull();
    expect(nasiyaFailureText({ code: "nasiya_tariff_unavailable" }, "en", null)).toContain("plan");
  });

  it("covers every code of the pay and tariffs calls in every language", () => {
    const codes = [
      "nasiya_registration_required",
      "nasiya_refused",
      "nasiya_tariff_unavailable",
      "order_expired",
      "payment_in_progress",
      "provider_unavailable",
      "not_payable",
      "already_paid",
    ];
    for (const locale of ["uz", "ru", "en"] as const) {
      for (const code of codes) {
        expect(nasiyaFailureText({ code }, locale, "uzum_nasiya")).toBeTruthy();
      }
    }
  });
});

describe("return page phase for Uzum Nasiya", () => {
  const nasiya = (inProgress: boolean) => ({
    status: "awaiting_payment" as const,
    payment: {
      status: "pending" as const,
      statusLabel: "",
      provider: "uzum_nasiya" as const,
      inProgress,
    },
  });

  it("says reviewing when the window ends with the contract in moderation", () => {
    expect(paymentPhase(nasiya(true), 10_000)).toBe("checking");
    expect(paymentPhase(nasiya(true), POLL_WINDOW_MS)).toBe("reviewing");
    expect(paymentPhase(nasiya(false), POLL_WINDOW_MS)).toBe("pending");
    expect(keepPolling("reviewing")).toBe(false);
  });
});
