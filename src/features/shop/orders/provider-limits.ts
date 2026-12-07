import { PAYMENT_PROVIDER_NAME } from "@/domain/order";
import { type PaymentLimit, readAmountOutOfRange } from "@/domain/payment-limits";
import type { PaymentProvider } from "@/domain/shop-account";
import type { ActionFailure } from "@/data/types";
import type { Locale } from "@/lib/i18n/locales";

import { failureText } from "../account/use-shop-action";
import { nasiyaCopy } from "../copy/nasiya";
import { ordersCopy } from "../copy/orders";

/** The line under a provider's option while it is selectable (card brands of the hosted checkouts). */
export function providerHint(locale: Locale, provider: PaymentProvider): string | undefined {
  const copy = ordersCopy[locale].checkout;
  if (provider === "uzum") return copy.uzumHint;
  if (provider === "alifpay") return copy.alifpayHint;
  return provider === "uzum_nasiya" ? nasiyaCopy[locale].hint : undefined;
}

/** The title of a provider's option: Uzum Nasiya says it is an installment plan. */
export function providerTitle(locale: Locale, provider: PaymentProvider): string {
  return provider === "uzum_nasiya"
    ? nasiyaCopy[locale].title
    : ordersCopy[locale].order.provider[provider];
}

/** Why `provider` is disabled for the order: "Alifpay accepts 500 – 200 000 000 so‘m". */
export function providerLimitReason(
  locale: Locale,
  provider: PaymentProvider,
  limit: PaymentLimit,
): string {
  const copy = ordersCopy[locale];
  return copy.checkout.providerLimit(
    PAYMENT_PROVIDER_NAME[provider],
    copy.money(limit.min),
    copy.money(limit.max),
  );
}

const NASIYA_ONLY_CODES = [
  "nasiya_registration_required",
  "nasiya_refused",
  "nasiya_tariff_unavailable",
];
/** Codes other providers raise too: Nasiya's wording applies only while paying with it. */
const NASIYA_SHARED_CODES = [
  "order_expired",
  "payment_in_progress",
  "provider_unavailable",
  "not_payable",
  "already_paid",
];

/**
 * The storefront's own wording of a Uzum Nasiya failure (`tariffs` or `pay`),
 * or `null` when the code is not one of them. The Nasiya-only codes always
 * qualify; the ones other providers raise too only for `provider` Uzum Nasiya.
 */
export function nasiyaFailureText(
  failure: Pick<ActionFailure, "code">,
  locale: Locale,
  provider: PaymentProvider | null,
): string | null {
  const code = failure.code ?? "";
  const errors: Record<string, string> = nasiyaCopy[locale].errors;
  if (NASIYA_ONLY_CODES.includes(code)) return errors[code] ?? null;
  if (provider === "uzum_nasiya" && NASIYA_SHARED_CODES.includes(code)) return errors[code] ?? null;
  return null;
}

/** A failure of a Uzum Nasiya call with the storefront's own wording as its message. */
export function nasiyaFailure<T extends ActionFailure>(failure: T, locale: Locale): T {
  const text = nasiyaFailureText(failure, locale, "uzum_nasiya");
  return text ? { ...failure, error: text } : failure;
}

/**
 * The text of a payment failure: a 409 `amount_out_of_range` names the range
 * (from its `details`), a Uzum Nasiya failure has the storefront's own
 * wording, anything else is the API's own localized message.
 */
export function paymentFailureText(
  failure: ActionFailure,
  locale: Locale,
  provider: PaymentProvider | null = null,
): string {
  const nasiya = nasiyaFailureText(failure, locale, provider);
  if (nasiya) return nasiya;
  if (failure.code === "amount_out_of_range") {
    const range = readAmountOutOfRange(failure.details);
    if (range) {
      return `${providerLimitReason(locale, range.provider, range.limit)}. ${ordersCopy[locale].checkout.chooseOther}`;
    }
  }
  return failureText(failure, locale);
}
