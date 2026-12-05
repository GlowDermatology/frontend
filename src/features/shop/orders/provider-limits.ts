import { PAYMENT_PROVIDER_NAME } from "@/domain/order";
import { type PaymentLimit, readAmountOutOfRange } from "@/domain/payment-limits";
import type { PaymentProvider } from "@/domain/shop-account";
import type { ActionFailure } from "@/data/types";
import type { Locale } from "@/lib/i18n/locales";

import { failureText } from "../account/use-shop-action";
import { ordersCopy } from "../copy/orders";

/** The line under a provider's option while it is selectable (card brands of the hosted checkouts). */
export function providerHint(
  copy: { uzumHint: string; alifpayHint: string },
  provider: PaymentProvider,
): string | undefined {
  if (provider === "uzum") return copy.uzumHint;
  return provider === "alifpay" ? copy.alifpayHint : undefined;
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

/**
 * The text of a payment failure: a 409 `amount_out_of_range` names the range
 * (from its `details`), anything else is the API's own localized message.
 */
export function paymentFailureText(failure: ActionFailure, locale: Locale): string {
  if (failure.code === "amount_out_of_range") {
    const range = readAmountOutOfRange(failure.details);
    if (range) {
      return `${providerLimitReason(locale, range.provider, range.limit)}. ${ordersCopy[locale].checkout.chooseOther}`;
    }
  }
  return failureText(failure, locale);
}
