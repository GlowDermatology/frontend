import { paymentDataCopy } from "@/domain/copy/payments";
import {
  canCloseFailedRefund,
  hasOpenRefund,
  refundOperations,
  type PaymentRecord,
} from "@/domain/payment";

import { copyFor } from "@/lib/i18n/admin-locale";

import { referenceNow } from "../config";
import type { ActionResult } from "../types";
import { delay } from "./delay";
import { paymentById } from "./payments";

/**
 * Mock implementation of `src/data/payments.actions.ts`: the refund
 * operations of §2.12 over the fixtures, with the contract's 404 and 409
 * answers. Nothing is persisted.
 */

/** The backend's messages in the admin language (the API answers in `Accept-Language`). */
const messages = () => copyFor(paymentDataCopy);
const notFound = async (): Promise<ActionResult<never>> => ({
  ok: false,
  error: (await messages()).notFound,
  code: "not_found",
});
const notResolvable = async (): Promise<ActionResult<never>> => ({
  ok: false,
  error: (await messages()).notResolvable,
  code: "invalid_transition",
});

function lookup(paymentId: number, refundId: number) {
  const payment = paymentById(paymentId);
  const refund = payment?.refunds.find((r) => r.id === refundId);
  return payment && refund ? { payment, refund } : null;
}

export async function retryRefund(
  paymentId: number,
  refundId: number,
): Promise<ActionResult<PaymentRecord>> {
  await delay(450);
  const found = lookup(paymentId, refundId);
  if (!found) return notFound();
  const { payment, refund } = found;
  // The contract's order: a refund that cannot be retried at all is
  // `invalid_transition`; a retriable one blocked by an open sibling is `conflict`.
  if (refund.state !== "failed" || payment.status !== "paid") {
    return {
      ok: false,
      error: (await messages()).notRetryable,
      code: "invalid_transition",
    };
  }
  if (hasOpenRefund(payment)) {
    return {
      ok: false,
      error: (await messages()).refundOpen,
      code: "conflict",
    };
  }
  const at = referenceNow().toISOString();
  return {
    ok: true,
    data: {
      ...payment,
      refunds: [
        {
          id: refund.id + 500_000,
          // Click, Uzum and Alifpay refunds go through the provider; Payme's is a cabinet refund.
          state: payment.provider === "payme" ? "manual_required" : "requested",
          provider: payment.provider,
          amount: refund.amount,
          requestedAt: at,
          updatedAt: at,
          ...(payment.provider === "payme" ? { manualReason: "payme" as const } : {}),
        },
        ...payment.refunds,
      ],
    },
  };
}

/** The payment with `refundId` settled at `at` (`refunded` once the succeeded refunds cover it). */
function settle(
  payment: PaymentRecord,
  refundId: number,
  state: "succeeded" | "failed",
): PaymentRecord {
  const at = referenceNow().toISOString();
  const refunds = payment.refunds.map((r) =>
    r.id === refundId
      ? { ...r, state, updatedAt: at, completedAt: state === "succeeded" ? at : undefined }
      : r,
  );
  const refunded = refunds
    .filter((r) => r.state === "succeeded")
    .reduce((sum, r) => sum + r.amount, 0);
  return { ...payment, refunds, status: refunded >= payment.amount ? "refunded" : payment.status };
}

export async function resolveRefund(
  paymentId: number,
  refundId: number,
  state: "succeeded" | "failed",
): Promise<ActionResult<PaymentRecord>> {
  await delay(450);
  const found = lookup(paymentId, refundId);
  if (!found) return notFound();
  const { payment, refund } = found;
  if (!refundOperations(refund, payment).resolve) {
    return notResolvable();
  }
  return { ok: true, data: settle(payment, refund.id, state) };
}

/**
 * The demo's Click never reversed the failed refund: closing it without
 * `manualPayout` answers the backend's 409, and the payout closes it, so
 * both steps of the board's flow can be tried (§7 item 18).
 */
export async function closeFailedRefund(
  paymentId: number,
  refundId: number,
  manualPayout: boolean,
): Promise<ActionResult<PaymentRecord>> {
  await delay(450);
  const found = lookup(paymentId, refundId);
  if (!found) return notFound();
  const { payment, refund } = found;
  if (refund.state !== "failed" || !canCloseFailedRefund(refund, payment)) {
    return notResolvable();
  }
  if (!manualPayout) {
    return { ok: false, error: (await messages()).clickStillPaid, code: "click_not_reversed" };
  }
  return { ok: true, data: settle(payment, refund.id, "succeeded") };
}
