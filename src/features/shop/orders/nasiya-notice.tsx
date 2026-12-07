"use client";

import type { ReactNode } from "react";

import { Button, buttonStyles } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import type { NasiyaBlock, NasiyaCheckoutState } from "@/domain/uzum-nasiya";
import { cn } from "@/lib/cn";
import type { Locale } from "@/lib/i18n/locales";

import { nasiyaCopy } from "../copy/nasiya";
import { ordersCopy } from "../copy/orders";

/**
 * Why the order cannot go to Uzum Nasiya (the eligibility answer at checkout,
 * or a 409 of the plans / pay calls): registration first, a refusal, a missing
 * phone number or Nasiya not answering. Every case says what to do next.
 */
export function NasiyaNotice({
  locale,
  block,
  checking = false,
  onCheck,
  onAddPhone,
}: {
  locale: Locale;
  block: NasiyaBlock;
  /** A re-check is running (the buttons wait). */
  checking?: boolean;
  /** Asks again (after registering, or after a failure). */
  onCheck?: () => void;
  /** Opens the phone-number dialog. */
  onAddPhone?: () => void;
}) {
  const t = nasiyaCopy[locale].eligibility;
  const danger = block.kind === "refused" || block.kind === "error" || block.kind === "unavailable";
  let title: string;
  let body: ReactNode = null;
  let actions: ReactNode = null;
  switch (block.kind) {
    case "needs_registration":
      title = block.reviewing ? t.reviewTitle : t.registrationTitle;
      body = (
        <>
          <p className="m-0 text-body-sm text-ink">
            {block.reviewing ? t.reviewBody : t.registrationBody}
          </p>
          {block.registrationUrl ? null : <p className="m-0 text-body-sm text-ink">{t.noLink}</p>}
        </>
      );
      actions = (
        <div className="flex flex-wrap gap-2">
          {block.registrationUrl ? (
            <a
              href={block.registrationUrl}
              target="_blank"
              rel="noopener noreferrer"
              className={buttonStyles({ variant: "secondary", size: "sm" })}
            >
              <Icon name="link" size={16} />
              {t.register}
            </a>
          ) : null}
          {onCheck ? (
            <Button
              size="sm"
              onClick={onCheck}
              disabled={checking}
              aria-busy={checking || undefined}
            >
              <Icon name="refresh" size={16} />
              {t.recheck}
            </Button>
          ) : null}
        </div>
      );
      break;
    case "refused":
      title = t.refusedTitle;
      body = (
        <>
          <p className="m-0 text-body-sm text-ink">{t.refused[block.reason]}</p>
          <p className="m-0 text-body-sm text-ink">{t.chooseOther}</p>
          {block.status >= 0 ? (
            <p className="m-0 text-caption text-ink-muted">
              {nasiyaCopy[locale].statusCode(block.status)}
            </p>
          ) : null}
        </>
      );
      break;
    case "phone_required":
      title = t.phoneTitle;
      body = <p className="m-0 text-body-sm text-ink">{t.phoneBody}</p>;
      actions = onAddPhone ? (
        <div className="flex flex-wrap gap-2">
          <Button size="sm" onClick={onAddPhone}>
            {t.addPhone}
          </Button>
        </div>
      ) : null;
      break;
    case "unavailable":
    case "error":
      title = block.kind === "unavailable" ? t.unavailableTitle : t.errorTitle;
      body = block.message ? <p className="m-0 text-body-sm text-ink">{block.message}</p> : null;
      actions = onCheck ? (
        <div className="flex flex-wrap gap-2">
          <Button
            size="sm"
            variant="secondary"
            onClick={onCheck}
            disabled={checking}
            aria-busy={checking || undefined}
          >
            <Icon name="refresh" size={16} />
            {t.retry}
          </Button>
        </div>
      ) : null;
      break;
  }
  return (
    <div
      role={danger ? "alert" : "status"}
      className={cn(
        "flex flex-col gap-3 rounded-md p-4",
        danger ? "bg-danger-soft" : "bg-gold-soft",
      )}
    >
      <p className="m-0 flex items-start gap-2 text-label text-ink">
        <Icon
          name={danger ? "alert-circle" : "info"}
          size={18}
          className={cn("mt-px shrink-0", danger ? "text-danger-strong" : "text-gold-ink")}
        />
        <span>{title}</span>
      </p>
      {body}
      {actions}
    </div>
  );
}

/** The Uzum Nasiya block under the provider options of checkout. */
export function NasiyaCheckoutPanel({
  locale,
  state,
  checking,
  onCheck,
  onAddPhone,
}: {
  locale: Locale;
  state: NasiyaCheckoutState;
  checking: boolean;
  onCheck: () => void;
  onAddPhone: () => void;
}) {
  const t = nasiyaCopy[locale].eligibility;
  const money = ordersCopy[locale].money;
  switch (state.kind) {
    case "loading":
      return (
        <p role="status" className="m-0 text-body-sm text-ink-muted">
          {t.loading}
        </p>
      );
    case "ready":
      return (
        <div role="status" className="flex flex-col gap-1 rounded-md bg-gold-soft p-4">
          {state.balance !== null ? (
            <p className="m-0 text-label text-ink">{t.limit(money(state.balance))}</p>
          ) : null}
          <p className="m-0 text-body-sm text-ink">{t.ready}</p>
        </div>
      );
    case "over_limit":
      return (
        <div role="alert" className="flex flex-col gap-2 rounded-md bg-danger-soft p-4">
          <p className="m-0 text-label text-ink">{t.limit(money(state.balance))}</p>
          <p className="m-0 text-body-sm text-ink">
            {t.overLimit(money(state.total), money(state.balance))}
          </p>
        </div>
      );
    default:
      return (
        <NasiyaNotice
          locale={locale}
          block={state}
          checking={checking}
          onCheck={onCheck}
          onAddPhone={onAddPhone}
        />
      );
  }
}

/** The reason the order button is disabled for Uzum Nasiya (`null` when it is not). */
export function nasiyaBlockedReason(locale: Locale, state: NasiyaCheckoutState): string | null {
  return state.kind === "ready" ? null : nasiyaCopy[locale].eligibility.blocked[state.kind];
}
