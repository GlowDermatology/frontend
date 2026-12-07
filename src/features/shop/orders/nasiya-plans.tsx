"use client";

import { useEffect, useId, useState } from "react";

import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { nasiyaTariffs, startPayment } from "@/data/shop/commerce.actions";
import type { ActionResult } from "@/data/types";
import {
  chosenPlan,
  nasiyaBlockOf,
  planDeposit,
  planTitle,
  type NasiyaOffer,
  type NasiyaTariff,
} from "@/domain/uzum-nasiya";
import { useIdempotencyKey } from "@/lib/actions/idempotency";
import { cn } from "@/lib/cn";
import { formatLongDate, formatShortDateTime } from "@/lib/format";
import type { Locale } from "@/lib/i18n/locales";

import { FormAlert } from "../account/controls";
import { useShopAction } from "../account/use-shop-action";
import { nasiyaCopy } from "../copy/nasiya";
import { ordersCopy } from "../copy/orders";
import { runShopAction } from "../shared/action-client";
import { NasiyaNotice } from "./nasiya-notice";
import { nasiyaFailure, paymentFailureText } from "./provider-limits";

/** One plan: a radio card with the monthly payment and the totals; an unavailable one is disabled with its reason. */
function PlanCard({
  locale,
  name,
  plan,
  checked,
  onChange,
}: {
  locale: Locale;
  name: string;
  plan: NasiyaTariff;
  checked: boolean;
  onChange: () => void;
}) {
  const t = nasiyaCopy[locale].plans;
  const money = ordersCopy[locale].money;
  const deposit = planDeposit(plan);
  const detailsId = useId();
  const rows: Array<[label: string, value: string]> = [];
  if (plan.total !== null) rows.push([t.total, money(plan.total)]);
  if (deposit !== null) rows.push([t.deposit, money(deposit)]);
  if (plan.firstPaymentDate) {
    rows.push([t.firstPayment, formatLongDate(plan.firstPaymentDate, locale)]);
  }
  return (
    <label
      className={cn(
        "relative flex items-start gap-3 rounded-md border-[1.5px] p-4 transition-colors duration-150",
        plan.available ? "cursor-pointer" : "cursor-not-allowed opacity-70",
        checked ? "border-gold-ink bg-gold-soft/60" : "border-line",
        !checked && plan.available && "hover:border-line-strong",
      )}
    >
      <input
        type="radio"
        name={name}
        value={plan.id}
        checked={checked}
        onChange={onChange}
        disabled={!plan.available}
        aria-describedby={detailsId}
        className="mt-0.5 size-5 shrink-0 cursor-pointer accent-[var(--gd-gold-ink)] disabled:cursor-not-allowed"
      />
      <span className="flex min-w-0 flex-1 flex-col gap-2">
        <span className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
          <span className="text-label text-ink">
            {planTitle(plan, locale, t.months(plan.periodMonths))}
          </span>
          {plan.month !== null ? (
            <span className="text-price-lg text-ink tabular-nums">
              {money(plan.month)}
              <span className="text-body-sm text-ink-muted"> · {t.perMonth}</span>
            </span>
          ) : null}
        </span>
        <span id={detailsId} className="flex flex-col gap-1">
          {plan.available ? (
            <dl className="m-0 grid gap-x-4 gap-y-1 text-body-sm sm:grid-cols-[auto_1fr]">
              {rows.map(([label, value]) => (
                <div key={label} className="contents">
                  <dt className="text-ink-muted">{label}</dt>
                  <dd className="m-0 text-ink tabular-nums sm:text-right">{value}</dd>
                </div>
              ))}
            </dl>
          ) : (
            <span className="text-body-sm text-ink">
              <span className="font-semibold">{t.unavailable}</span>
              {plan.errorMessage ? ` — ${plan.errorMessage}` : ""}
            </span>
          )}
        </span>
      </span>
    </label>
  );
}

/**
 * The plan step of Uzum Nasiya: the plans of the order
 * (`orders/{id}/uzum-nasiya/tariffs/`, asked on mount), the customer's pick
 * and the confirmation, which creates the contract (`orders/{id}/pay/` with
 * the plan) and sends the browser to Nasiya's signing page. Nothing is chosen
 * for the customer; every refusal is shown and the confirm button says what
 * it waits for.
 */
export function NasiyaPlans({
  locale,
  orderId,
  payBy = null,
  onBack,
  onPhoneRequired,
}: {
  locale: Locale;
  orderId: number;
  /** The order's payment deadline (`pay_by`), shown as the API gives it. */
  payBy?: string | null;
  /** Back to the other payment methods. */
  onBack: () => void;
  /** The phone number is missing (409 `phone_required`): open the dialog; the plans are asked again afterwards. */
  onPhoneRequired: () => void;
}) {
  const t = nasiyaCopy[locale].plans;
  const money = ordersCopy[locale].money;
  const groupName = useId();
  const reasonId = useId();
  const [attempt, setAttempt] = useState(1);
  const [answer, setAnswer] = useState<{
    attempt: number;
    result: ActionResult<NasiyaOffer>;
  } | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [redirecting, setRedirecting] = useState(false);
  const pay = useShopAction(locale);
  const payKey = useIdempotencyKey();

  useEffect(() => {
    let current = true;
    void runShopAction(locale, (csrf) => nasiyaTariffs({ locale, orderId, csrf })).then(
      (result) => {
        if (current) setAnswer({ attempt, result });
      },
    );
    return () => {
      current = false;
    };
  }, [attempt, locale, orderId]);

  const loading = answer?.attempt !== attempt;
  const refetch = () => {
    setSelected(null);
    setAttempt((value) => value + 1);
  };
  const result = answer?.result ?? null;
  const offer = result?.ok ? result.data : null;
  const plan = offer ? chosenPlan(offer, selected) : null;

  const choose = (id: string) => {
    if (id === selected) return;
    // Another plan is another request body: it must not reuse the key of a failed attempt.
    payKey.renew();
    pay.setError(null);
    setSelected(id);
  };

  const confirm = async () => {
    if (!plan || redirecting) return;
    const outcome = payKey.settle(
      await pay.run((csrf) =>
        startPayment({
          locale,
          orderId,
          provider: "uzum_nasiya",
          tariff: plan.id,
          idempotencyKey: payKey.key,
          csrf,
        }),
      ),
    );
    if (outcome.ok) {
      // Stay disabled while the browser leaves for Nasiya's signing page.
      setRedirecting(true);
      window.location.assign(outcome.data.url);
      return;
    }
    if (outcome.code === "phone_required") {
      onPhoneRequired();
    } else if (outcome.code === "nasiya_tariff_unavailable") {
      // The plan went away (or Nasiya recalculated): show the fresh plans.
      refetch();
    }
  };

  // Why the plans could not be shown: a buyer refusal, a missing phone, Nasiya down, anything else.
  const failure = result && !result.ok ? nasiyaFailure(result, locale) : null;
  const block = failure
    ? (nasiyaBlockOf(failure) ?? {
        kind: "error" as const,
        message: paymentFailureText(failure, locale, "uzum_nasiya"),
      })
    : null;
  // A refusal of the pay call itself (the plan list was fine): shown above the confirm button.
  const payError = pay.error && pay.error.code !== "phone_required" ? pay.error : null;
  const payBlock = payError ? nasiyaBlockOf(payError) : null;
  const anyAvailable = offer !== null && offer.tariffs.some((item) => item.available);
  const reason = plan ? null : t.choose;
  const busy = pay.pending || redirecting;

  return (
    <section aria-labelledby={`${groupName}-title`} className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h2 id={`${groupName}-title`} className="m-0 text-subheading text-ink">
          {t.title}
        </h2>
        {offer ? (
          <p className="m-0 text-body-sm text-ink-muted">{t.lead(money(offer.amount))}</p>
        ) : null}
        {payBy ? (
          <p className="m-0 text-body-sm font-semibold text-ink">
            {ordersCopy[locale].order.payBy(formatShortDateTime(payBy, locale))}
          </p>
        ) : null}
      </div>

      {loading ? (
        <p role="status" className="m-0 text-body-sm text-ink-muted">
          {t.loading}
        </p>
      ) : null}

      {!loading && block ? (
        <NasiyaNotice
          locale={locale}
          block={block}
          onCheck={refetch}
          onAddPhone={onPhoneRequired}
        />
      ) : null}

      {!loading && offer && (offer.tariffs.length === 0 || !anyAvailable) ? (
        <p role="status" className="m-0 text-body text-ink-muted">
          {t.empty}
        </p>
      ) : null}

      {!loading && offer && offer.tariffs.length > 0 ? (
        <fieldset className="m-0 flex flex-col gap-3 border-0 p-0" aria-describedby={reasonId}>
          <legend className="sr-only">{t.groupLabel}</legend>
          {offer.tariffs.map((item) => (
            <PlanCard
              key={item.id}
              locale={locale}
              name={`${groupName}-plan`}
              plan={item}
              checked={selected === item.id}
              onChange={() => choose(item.id)}
            />
          ))}
        </fieldset>
      ) : null}

      {payBlock && payBlock.kind !== "unavailable" ? (
        <NasiyaNotice
          locale={locale}
          block={payBlock}
          onCheck={refetch}
          onAddPhone={onPhoneRequired}
        />
      ) : payError ? (
        <FormAlert>{paymentFailureText(payError, locale, "uzum_nasiya")}</FormAlert>
      ) : null}

      {!loading && offer ? (
        <>
          <Button
            size="xl"
            lift
            onClick={() => void confirm()}
            disabled={!plan || busy}
            aria-busy={busy || undefined}
            aria-describedby={reasonId}
            className="w-full"
          >
            <Icon name="card" size={20} />
            {busy ? t.confirming : t.confirm}
          </Button>
          <p id={reasonId} className="m-0 text-body-sm text-ink-muted">
            {reason ?? t.signHint}
          </p>
        </>
      ) : null}

      <Button variant="secondary" onClick={onBack} disabled={busy} className="w-full">
        {t.back}
      </Button>
    </section>
  );
}
