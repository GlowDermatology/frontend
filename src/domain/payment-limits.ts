import { isPaymentProvider, type PaymentProvider } from "./order";

/** A provider's per-charge range in so‘m (`settings/public` `payment_limits`, contract §2.4). */
export interface PaymentLimit {
  min: number;
  max: number;
}

/** The limits of the providers that have one; a provider without an entry takes any amount. */
export type PaymentLimits = Partial<Record<PaymentProvider, PaymentLimit>>;

/**
 * Maps the API's `payment_limits`. Optional-safe: a missing block, an unknown
 * provider or a malformed range (not whole numbers, `min` > `max`) means "no limit".
 */
export function mapPaymentLimits(api: unknown): PaymentLimits {
  const limits: PaymentLimits = {};
  if (!api || typeof api !== "object") return limits;
  for (const [provider, range] of Object.entries(api)) {
    if (!isPaymentProvider(provider) || !range || typeof range !== "object") continue;
    const { min, max } = range as Record<string, unknown>;
    if (!Number.isFinite(min) || !Number.isFinite(max)) continue;
    const low = Math.max(0, Math.trunc(min as number));
    const high = Math.trunc(max as number);
    if (low > high) continue;
    limits[provider] = { min: low, max: high };
  }
  return limits;
}

/**
 * The range of `provider` an order of `total` so‘m falls outside, or `null`
 * when it is payable with it (or the total is not known yet).
 */
export function limitViolation(
  limits: PaymentLimits,
  provider: PaymentProvider,
  total: number | null,
): PaymentLimit | null {
  const limit = limits[provider];
  if (!limit || total === null) return null;
  return total < limit.min || total > limit.max ? limit : null;
}

/** The providers an order of `total` so‘m can be paid with now, in the given order. */
export function payableProviders(
  providers: ReadonlyArray<PaymentProvider>,
  limits: PaymentLimits,
  total: number | null,
): PaymentProvider[] {
  return providers.filter((provider) => limitViolation(limits, provider, total) === null);
}

/**
 * The provider that is selected: the customer's `preferred` one while it is
 * payable, else the first payable provider (a disabled provider is never
 * chosen silently). `null` when none can take the amount.
 */
export function selectedProvider(
  providers: ReadonlyArray<PaymentProvider>,
  limits: PaymentLimits,
  total: number | null,
  preferred: PaymentProvider | null,
): PaymentProvider | null {
  const payable = payableProviders(providers, limits, total);
  if (preferred && payable.includes(preferred)) return preferred;
  return payable[0] ?? null;
}

/** The `details` of a 409 `amount_out_of_range` (contract §1.6): the provider and its range. */
export function readAmountOutOfRange(
  details: unknown,
): { provider: PaymentProvider; limit: PaymentLimit } | null {
  if (!details || typeof details !== "object") return null;
  const { provider, min, max } = details as Record<string, unknown>;
  if (!isPaymentProvider(provider)) return null;
  const limit = mapPaymentLimits({ [provider]: { min, max } })[provider];
  return limit ? { provider, limit } : null;
}
