"use client";

import Link from "next/link";
import type { Route } from "next";
import { useRouter } from "next/navigation";
import { useId, useState, type ReactNode } from "react";

import { cn } from "@/lib/cn";

import { Icon } from "./icon";
import {
  fillPageHref,
  parseGoToPage,
  type PaginationModel,
  type PaginationText,
} from "./pagination-model";
import { Select } from "./select";
import { Tooltip } from "./tooltip";

export interface PaginationViewProps {
  model: PaginationModel;
  /** Labels already evaluated for `model` (see `resolvePaginationText`). */
  text: PaginationText;
  /** `admin`: compact square controls in the gold accent; `shop`: 44px round controls. */
  variant?: "admin" | "shop";
  /** Scroll to the top on a page change (the storefront); lists in the admin keep their place. */
  scrollToTop?: boolean;
  /** Replaces `router.push` for size / go-to-page navigation (e.g. a list transition). */
  onNavigate?: (href: Route) => void;
  /** Shown before the controls, e.g. "21–40 of 312". */
  summary?: ReactNode;
  className?: string;
}

/** Page numbers (inputs of the "go to page" box) appear once the list has gaps. */
const GO_TO_FROM = 8;

/**
 * The client part of `Pagination`: links for first / previous / numbers / next / last, a compact
 * "3 / 16" form below `sm`, a page-size dropdown and a "go to page" box. Links work without
 * script; the size menu and the box navigate through the router.
 */
export function PaginationView({
  model,
  text,
  variant = "admin",
  scrollToTop = false,
  onNavigate,
  summary,
  className,
}: PaginationViewProps) {
  const router = useRouter();
  const navigate = (href: Route) => {
    if (onNavigate) onNavigate(href);
    else router.push(href, { scroll: scrollToTop });
  };
  const shop = variant === "shop";
  const { page, pageCount } = model;
  const linkProps = { scroll: scrollToTop } as const;

  return (
    <nav
      aria-label={text.nav}
      className={cn("flex flex-wrap items-center justify-center gap-x-3 gap-y-2", className)}
    >
      {summary !== undefined && (
        <span className="text-body-sm text-ink-muted tabular-nums">{summary}</span>
      )}

      {/* Phone: previous, "3 / 16", next. */}
      <div className="flex items-center gap-1 sm:hidden">
        <Arrow
          href={model.previous}
          label={text.previous}
          reason={text.firstPageReason}
          icon="chevron-left"
          shop={shop}
          rel="prev"
          {...linkProps}
        />
        <span
          aria-current="page"
          aria-label={text.pageOf}
          className="min-w-16 px-2 text-center text-[13px] font-semibold text-ink tabular-nums"
        >
          {page} / {pageCount}
        </span>
        <Arrow
          href={model.next}
          label={text.next}
          reason={text.lastPageReason}
          icon="chevron-right"
          shop={shop}
          rel="next"
          {...linkProps}
        />
      </div>

      {/* Larger screens: first, previous, numbers, next, last. */}
      <ul className="m-0 hidden list-none items-center gap-1 p-0 sm:flex">
        <li>
          <Arrow
            href={model.first}
            label={text.first}
            reason={text.firstPageReason}
            icon="chevrons-left"
            shop={shop}
            {...linkProps}
          />
        </li>
        <li>
          <Arrow
            href={model.previous}
            label={text.previous}
            reason={text.firstPageReason}
            icon="chevron-left"
            shop={shop}
            rel="prev"
            {...linkProps}
          />
        </li>
        {model.items.map((item, index) =>
          item === "gap" ? (
            <li key={`gap-${index}`} aria-hidden="true" className="px-1 text-ink-muted">
              …
            </li>
          ) : (
            <li key={item.page}>
              <Link
                href={item.href}
                scroll={scrollToTop}
                aria-current={item.page === page ? "page" : undefined}
                aria-label={text.pageNames[item.page]}
                className={cn(
                  "flex items-center justify-center text-[13px] leading-none font-semibold tabular-nums no-underline transition-colors duration-150",
                  shop ? "size-11 rounded-full text-[15px]" : "h-9 min-w-9 rounded-md px-2",
                  item.page === page
                    ? shop
                      ? "bg-ink text-surface"
                      : "bg-gold font-bold text-on-gold"
                    : "text-ink hover:bg-gold-soft",
                )}
              >
                {item.page}
              </Link>
            </li>
          ),
        )}
        <li>
          <Arrow
            href={model.next}
            label={text.next}
            reason={text.lastPageReason}
            icon="chevron-right"
            shop={shop}
            rel="next"
            {...linkProps}
          />
        </li>
        <li>
          <Arrow
            href={model.last}
            label={text.last}
            reason={text.lastPageReason}
            icon="chevrons-right"
            shop={shop}
            {...linkProps}
          />
        </li>
      </ul>

      {pageCount >= GO_TO_FROM && (
        <GoToPage
          key={page}
          model={model}
          text={text}
          shop={shop}
          onGo={(href) => navigate(href)}
          className="hidden sm:flex"
        />
      )}

      {model.sizes.length > 0 && model.pageSize !== null && (
        <Select<string>
          variant="filter"
          size="sm"
          align="end"
          aria-label={text.pageSize}
          value={String(model.pageSize)}
          onValueChange={(value) => {
            const target = model.sizes.find((entry) => String(entry.size) === value);
            if (target && target.size !== model.pageSize) navigate(target.href);
          }}
          options={model.sizes.map(({ size }) => ({
            value: String(size),
            label: text.sizeNames[size] ?? String(size),
          }))}
          className="min-w-0"
        />
      )}
    </nav>
  );
}

function GoToPage({
  model,
  text,
  shop,
  onGo,
  className,
}: {
  model: PaginationModel;
  text: PaginationText;
  shop: boolean;
  onGo: (href: Route) => void;
  className?: string;
}) {
  const inputId = useId();
  const errorId = useId();
  const [value, setValue] = useState("");
  const [invalid, setInvalid] = useState(false);
  return (
    <form
      noValidate
      className={cn("flex-col items-start gap-1", className)}
      onSubmit={(event) => {
        event.preventDefault();
        const result = parseGoToPage(value, model.pageCount);
        if (!result.ok) {
          setInvalid(true);
          return;
        }
        setInvalid(false);
        onGo(fillPageHref(model.template, result.page));
      }}
    >
      <div className="flex items-center gap-1">
        <label htmlFor={inputId} className="sr-only">
          {text.goTo}
        </label>
        <input
          id={inputId}
          type="text"
          inputMode="numeric"
          autoComplete="off"
          value={value}
          placeholder={`1–${model.pageCount}`}
          aria-invalid={invalid || undefined}
          aria-describedby={invalid ? errorId : undefined}
          onChange={(event) => {
            setValue(event.target.value);
            setInvalid(false);
          }}
          className={cn(
            "w-20 rounded-md border bg-surface-raised px-2.5 text-center text-[13px] text-ink tabular-nums outline-none placeholder:text-ink-muted focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-gold-ink",
            shop ? "h-11" : "h-9",
            invalid ? "border-danger" : "border-line-strong",
          )}
        />
        <button
          type="submit"
          aria-label={text.goToSubmit}
          className={cn(
            "flex items-center justify-center rounded-md border border-line-strong text-ink hover:bg-gold-soft",
            shop ? "size-11" : "size-9",
          )}
        >
          <Icon name="arrow-right" size={16} />
        </button>
      </div>
      {invalid && (
        <p id={errorId} role="alert" className="m-0 text-caption text-danger">
          {text.goToInvalid}
        </p>
      )}
    </form>
  );
}

function Arrow({
  href,
  label,
  reason,
  icon,
  shop,
  rel,
  scroll,
}: {
  href: Route | null;
  label: string;
  reason: string;
  icon: "chevron-left" | "chevron-right" | "chevrons-left" | "chevrons-right";
  shop: boolean;
  rel?: "prev" | "next";
  scroll: boolean;
}) {
  const reasonId = useId();
  const box = cn(
    "flex items-center justify-center border",
    shop ? "size-11 rounded-full" : "size-9 rounded-md",
  );
  if (href) {
    return (
      <Link
        href={href}
        scroll={scroll}
        rel={rel}
        aria-label={label}
        className={cn(box, "border-line-strong text-ink hover:bg-gold-soft")}
      >
        <Icon name={icon} size={18} />
      </Link>
    );
  }
  // At the first / last page: a link without a target, focusable, that says why.
  return (
    <Tooltip content={reason}>
      <span
        aria-disabled="true"
        aria-label={label}
        aria-describedby={reasonId}
        role="link"
        tabIndex={0}
        className={cn(box, "cursor-not-allowed border-line text-ink-muted/70")}
      >
        <Icon name={icon} size={18} />
        <span id={reasonId} hidden>
          {reason}
        </span>
      </span>
    </Tooltip>
  );
}
