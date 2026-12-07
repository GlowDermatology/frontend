/**
 * Uzum Nasiya (installments, provider `uzum_nasiya`; customer contract §2.7.2,
 * §2.7.5, §2.7.6): the buyer's eligibility, the installment plans of an order
 * and how both turn into what the storefront shows. Pure; unit-tested.
 */
import type { Locale } from "@/lib/i18n/locales";

export type NasiyaCategory = "verified" | "needs_registration" | "refused";

/** `GET me/uzum-nasiya/eligibility/`. */
export interface NasiyaEligibility {
  category: NasiyaCategory;
  /** Uzum Nasiya's own buyer status code (shown for support). */
  status: number;
  canBuy: boolean;
  /** The available installment limit in so‘m; `null` when Nasiya did not report one. */
  balance: number | null;
  /** The registration page (https only); set only for `needs_registration`. */
  registrationUrl: string | null;
}

/** One installment plan of `orders/{id}/uzum-nasiya/tariffs/`. */
export interface NasiyaTariff {
  /** The id sent as `tariff` to `orders/{id}/pay/`. */
  id: string;
  name: string;
  titleUz: string;
  titleRu: string;
  periodMonths: number;
  available: boolean;
  /** Why the plan is not available (empty when it is). */
  errorMessage: string;
  month: number | null;
  /** What the customer pays Nasiya in total, markup included. */
  total: number | null;
  /** The first payment. */
  deposit: number | null;
  /** `YYYY-MM-DD`. */
  firstPaymentDate: string | null;
}

export interface NasiyaOffer {
  orderId: number;
  /** The order total: what the shop receives. */
  amount: number;
  tariffs: NasiyaTariff[];
}

function wholeSom(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value)
    ? Math.max(0, Math.trunc(value))
    : null;
}

/** An absolute https URL, else `null` (the registration page is opened in a new tab: never a `javascript:` link). */
export function httpsUrl(value: unknown): string | null {
  if (typeof value !== "string") return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" ? url.toString() : null;
  } catch {
    return null;
  }
}

const CATEGORIES: ReadonlyArray<NasiyaCategory> = ["verified", "needs_registration", "refused"];

/** The API's eligibility; an unknown category is read as `refused` (never as verified). */
export function mapNasiyaEligibility(api: {
  category?: unknown;
  status?: unknown;
  can_buy?: unknown;
  balance?: unknown;
  registration_url?: unknown;
}): NasiyaEligibility {
  const category = CATEGORIES.find((value) => value === api.category) ?? "refused";
  return {
    category,
    status: typeof api.status === "number" ? api.status : -1,
    canBuy: category === "verified" && api.can_buy === true,
    balance: wholeSom(api.balance),
    registrationUrl: category === "needs_registration" ? httpsUrl(api.registration_url) : null,
  };
}

export function mapNasiyaOffer(api: {
  order_id: number;
  amount: number;
  tariffs?: ReadonlyArray<{
    tariff: string;
    name?: string;
    title_uz?: string;
    title_ru?: string;
    period_months?: number;
    available?: boolean;
    error_message?: string | null;
    month?: number | null;
    total?: number | null;
    deposit?: number | null;
    first_payment_date?: string | null;
  }>;
}): NasiyaOffer {
  return {
    orderId: api.order_id,
    amount: wholeSom(api.amount) ?? 0,
    tariffs: (api.tariffs ?? []).map((item) => ({
      id: item.tariff,
      name: item.name ?? "",
      titleUz: item.title_uz ?? "",
      titleRu: item.title_ru ?? "",
      periodMonths: Math.max(0, Math.trunc(item.period_months ?? 0)),
      available: item.available === true,
      errorMessage: item.error_message ?? "",
      month: wholeSom(item.month),
      total: wholeSom(item.total),
      deposit: wholeSom(item.deposit),
      firstPaymentDate: item.first_payment_date ?? null,
    })),
  };
}

/* --- why Nasiya will not sell ------------------------------------------- */

/**
 * Buyer status codes of Uzum Nasiya (`docs/integrations/uzum-nasiya.md`): `4`
 * verified; `0`, `1`, `2`, `5`, `10`, `11`, `12` a registration step (`2`: the
 * application is under review); the rest refuse.
 */
export type NasiyaRefusalReason =
  "blacklisted" | "blocked" | "debt" | "call_centre" | "overdue" | "unknown";

export function refusalReason(status: number): NasiyaRefusalReason {
  switch (status) {
    case 8:
      return "blacklisted";
    case 9:
      return "blocked";
    case 403:
      return "debt";
    case 13:
    case 14:
      return "call_centre";
    case 4:
      // Verified, yet `can_buy` is false: an overdue flag.
      return "overdue";
    default:
      return "unknown";
  }
}

/** Status `2`: the registration was sent and Nasiya is reviewing it. */
export function isUnderReview(status: number): boolean {
  return status === 2;
}

/* --- what stops the customer (eligibility, or a 409 of tariffs / pay) ----- */

export type NasiyaBlock =
  | {
      kind: "needs_registration";
      registrationUrl: string | null;
      status: number;
      reviewing: boolean;
    }
  | { kind: "refused"; status: number; reason: NasiyaRefusalReason }
  | { kind: "phone_required" }
  /** Nasiya did not answer (503 `provider_unavailable`, network): retry. */
  | { kind: "unavailable"; message: string }
  | { kind: "error"; message: string };

/** The failure part of an action result, as far as this module reads it. */
export interface NasiyaFailureLike {
  code?: string;
  error: string;
  details?: unknown;
}

function detailsOf(details: unknown): Record<string, unknown> {
  return details && typeof details === "object" ? (details as Record<string, unknown>) : {};
}

/** A refusal of eligibility, tariffs or pay → what to show; `null` for a failure that is not about the buyer. */
export function nasiyaBlockOf(failure: NasiyaFailureLike): NasiyaBlock | null {
  const details = detailsOf(failure.details);
  const status = typeof details.status === "number" ? details.status : -1;
  switch (failure.code) {
    case "phone_required":
      return { kind: "phone_required" };
    case "nasiya_registration_required":
      return {
        kind: "needs_registration",
        registrationUrl: httpsUrl(details.registration_url),
        status,
        reviewing: isUnderReview(status),
      };
    case "nasiya_refused":
      return { kind: "refused", status, reason: refusalReason(status) };
    case "provider_unavailable":
    case "network_error":
      return { kind: "unavailable", message: failure.error };
    default:
      return null;
  }
}

/* --- checkout ------------------------------------------------------------ */

export type NasiyaCheckoutState =
  | { kind: "loading" }
  | { kind: "ready"; balance: number | null }
  /** Verified, but the order total is above the limit. */
  | { kind: "over_limit"; balance: number; total: number }
  | NasiyaBlock;

export type NasiyaEligibilityResult =
  { ok: true; data: NasiyaEligibility } | ({ ok: false } & NasiyaFailureLike);

/**
 * The state of the Uzum Nasiya option at checkout: eligibility (while it is
 * fetched, `loading`) against the order total. Only `ready` lets the order be
 * placed with Nasiya.
 */
export function nasiyaCheckoutState(input: {
  /** The answer, or `null` before the first one. */
  result: NasiyaEligibilityResult | null;
  /** A request is in flight (the first one or a re-check). */
  loading: boolean;
  /** The order total in so‘m; `null` while it is being quoted. */
  total: number | null;
}): NasiyaCheckoutState {
  const { result, loading, total } = input;
  if (loading || result === null) return { kind: "loading" };
  if (!result.ok) {
    return nasiyaBlockOf(result) ?? { kind: "error", message: result.error };
  }
  const buyer = result.data;
  if (buyer.category === "needs_registration") {
    return {
      kind: "needs_registration",
      registrationUrl: buyer.registrationUrl,
      status: buyer.status,
      reviewing: isUnderReview(buyer.status),
    };
  }
  if (buyer.category === "refused" || !buyer.canBuy) {
    return { kind: "refused", status: buyer.status, reason: refusalReason(buyer.status) };
  }
  if (buyer.balance !== null && total !== null && total > buyer.balance) {
    return { kind: "over_limit", balance: buyer.balance, total };
  }
  return { kind: "ready", balance: buyer.balance };
}

/** Whether the order may be placed with Uzum Nasiya. */
export function nasiyaCanPlace(state: NasiyaCheckoutState): boolean {
  return state.kind === "ready";
}

/* --- plans --------------------------------------------------------------- */

/**
 * The plan's title in the page language: the API's own `title_uz` / `title_ru`,
 * else `fallback` (the caller's "N months"; English has no API title).
 */
export function planTitle(tariff: NasiyaTariff, locale: Locale, fallback: string): string {
  if (locale === "uz") return tariff.titleUz || tariff.name || fallback;
  if (locale === "ru") return tariff.titleRu || fallback;
  return fallback;
}

/** The plan with `id` when the customer may choose it (it exists and is available). */
export function chosenPlan(offer: NasiyaOffer, id: string | null): NasiyaTariff | null {
  if (id === null) return null;
  const plan = offer.tariffs.find((item) => item.id === id);
  return plan && plan.available ? plan : null;
}

/** Plans the customer can choose now. */
export function availablePlans(offer: NasiyaOffer): NasiyaTariff[] {
  return offer.tariffs.filter((plan) => plan.available);
}

/** The deposit worth showing: a first payment above zero. */
export function planDeposit(plan: NasiyaTariff): number | null {
  return plan.deposit !== null && plan.deposit > 0 ? plan.deposit : null;
}
