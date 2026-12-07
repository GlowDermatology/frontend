import type { ShopOrderSummary } from "@/domain/shop-account";

/**
 * Where the payment return page stands (contract §2.7.2: poll the order
 * every 2 s for up to 60 s after returning from Click, Payme, Uzum or Alifpay). Pure;
 * unit-tested.
 *
 * - `paid` — the order left `awaiting_payment` for a paid state, or its
 *   displayed payment is paid;
 * - `failed` — the displayed payment failed and nothing is in flight;
 * - `expired` — the order was cancelled while we waited (reservation over);
 * - `checking` — still waiting, within the polling window;
 * - `pending` — the window is over without an answer (the push or a later
 *   visit will tell);
 * - `reviewing` — the window is over and the payment is a Uzum Nasiya
 *   contract Nasiya still has in moderation (`payment.in_progress`): it can
 *   take hours, the order stays awaiting payment and is not failed.
 */
export type PaymentPhase = "paid" | "failed" | "expired" | "checking" | "pending" | "reviewing";

export const POLL_INTERVAL_MS = 2_000;
export const POLL_WINDOW_MS = 60_000;

export function paymentPhase(
  order: Pick<ShopOrderSummary, "status" | "payment">,
  elapsedMs: number,
): PaymentPhase {
  if (
    order.payment.status === "paid" ||
    order.status === "processing" ||
    order.status === "handed_to_courier" ||
    order.status === "delivered"
  ) {
    return "paid";
  }
  if (order.status === "cancelled") return "expired";
  if (order.payment.status === "failed" && !order.payment.inProgress) return "failed";
  if (elapsedMs < POLL_WINDOW_MS) return "checking";
  return order.payment.provider === "uzum_nasiya" && order.payment.inProgress
    ? "reviewing"
    : "pending";
}

/** Whether the page should keep polling in this phase. */
export function keepPolling(phase: PaymentPhase): boolean {
  return phase === "checking";
}
