"use client";

import type { Route } from "next";
import Form from "next/form";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  useEffect,
  useId,
  useState,
  useSyncExternalStore,
  type ChangeEvent,
  type FocusEvent,
  type KeyboardEvent,
  type MouseEvent,
} from "react";

import { buttonStyles } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { cn } from "@/lib/cn";
import { formatPrice } from "@/lib/format";
import type { Locale } from "@/lib/i18n/locales";
import { track } from "@/lib/analytics/track";

import type { ShopDictionary } from "../content";
import {
  clearRecentSearches,
  forgetRecentSearch,
  recordRecentSearch,
  useRecentSearches,
} from "../recent/recent-searches";
import { useRecentlyViewed } from "../recent/recently-viewed";
import { SEARCH_MAX_LENGTH, isActiveSearch, normalizeSearch } from "../routing/catalog-query";
import {
  buildSearchModel,
  fillCopy,
  nextActiveIndex,
  type SearchOption,
  type SearchSection,
} from "../search/search-model";
import { SuggestController, createSuggestFetcher } from "../search/search-suggest-controller";

export type SearchCopy = ShopDictionary["search"];

export interface SearchBoxProps {
  locale: Locale;
  /** The catalog's path: the form submits `GET {action}?q=`, with or without JavaScript. */
  action: Route;
  /** Accessible name of the search field and of the form. */
  label: string;
  placeholder: string;
  submitLabel: string;
  copy: SearchCopy;
  /**
   * `header`: a pill with an icon button; `page`: a large field with a text button; `hero`: the
   * landing's rounded field with the icon on the left and the gold button inside on the right.
   */
  variant: "header" | "page" | "hero";
  /** Where the list sits: under the field's right edge at a fixed width, or filling its width. */
  align?: "end" | "fill";
  initialQuery?: string;
  autoFocus?: boolean;
  /** Hidden inputs carried through the submit (the catalog's sort, stock, filters…). */
  carry?: Record<string, string | undefined>;
  className?: string;
  /** Called when the box navigates (a submit or a chosen option), e.g. to close a mobile panel. */
  onNavigate?: () => void;
}

const optionBase =
  "flex min-h-11 w-full cursor-pointer items-center gap-3 rounded-md px-3 py-1.5 text-left text-label font-medium text-ink no-underline transition-colors duration-100 hover:bg-gold-soft aria-selected:bg-gold-soft";

function Thumb({ src }: { src: string | null }) {
  return (
    <span className="relative block size-10 shrink-0 overflow-hidden rounded-md bg-image-well">
      {src ? <Image src={src} alt="" fill sizes="40px" className="object-cover" /> : null}
    </span>
  );
}

/**
 * Product search with suggestions (the header's and the catalog's field): an input-anchored ARIA
 * combobox. Typing asks `/api/shop/suggest` (debounced, cancellable, cached: see
 * `search-suggest-controller.ts`) and lists products, categories and brands plus «see all
 * results»; an empty focused field lists the recent searches and recently viewed products.
 * Without JavaScript it is a plain `GET` form. Keyboard: ↑/↓ move (wrapping), Enter opens the
 * highlighted row or submits the text, Delete forgets a highlighted recent search, Escape closes
 * and then clears, Tab closes.
 */
export function SearchBox({
  locale,
  action,
  label,
  placeholder,
  submitLabel,
  copy,
  variant,
  align = "end",
  initialQuery = "",
  autoFocus,
  carry,
  className,
  onNavigate,
}: SearchBoxProps) {
  const router = useRouter();
  const uid = useId();
  const inputId = `${uid}-input`;
  const listId = `${uid}-list`;
  const [value, setValue] = useState(initialQuery);
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [controller] = useState(
    () => new SuggestController({ fetcher: createSuggestFetcher(locale) }),
  );
  useEffect(() => () => controller.dispose(), [controller]);

  const state = useSyncExternalStore(
    controller.subscribe,
    controller.getState,
    controller.getState,
  );
  const recentSearches = useRecentSearches();
  const recentProducts = useRecentlyViewed();

  const term = normalizeSearch(value);
  const searchable = isActiveSearch(term);
  const model = buildSearchModel({
    locale,
    term,
    searchable,
    state,
    recentSearches,
    recentProducts,
  });
  const showList = open && model.flat.length > 0;
  const active = showList && activeIndex >= 0 ? (model.flat[activeIndex] ?? null) : null;
  const activeDomId = active ? `${uid}-${active.id}` : undefined;

  useEffect(() => {
    if (activeDomId) document.getElementById(activeDomId)?.scrollIntoView({ block: "nearest" });
  }, [activeDomId]);

  const suggestionCount =
    state.term === term
      ? state.suggestions.products.length +
        state.suggestions.categories.length +
        state.suggestions.brands.length
      : 0;
  const waiting = searchable && state.term === term && state.status === "loading";
  const unavailable = searchable && state.term === term && state.status === "unavailable";
  const settled = searchable && state.term === term && state.status === "ready";
  const announcement = !open
    ? ""
    : unavailable
      ? copy.unavailable
      : settled
        ? suggestionCount > 0
          ? fillCopy(copy.announce, { n: suggestionCount })
          : copy.announceNone
        : "";

  const change = (next: string) => {
    setValue(next);
    setActiveIndex(-1);
    setOpen(true);
    controller.input(next);
  };

  const recordTerm = () => {
    if (searchable) recordRecentSearch(term);
  };

  const finish = () => {
    setOpen(false);
    setActiveIndex(-1);
    onNavigate?.();
  };

  const select = (option: SearchOption, index: number, viaClick: boolean) => {
    if (option.kind === "clear-recent") {
      clearRecentSearches();
      setActiveIndex(-1);
      return;
    }
    if (option.kind === "recent" || option.kind === "all") {
      recordRecentSearch(option.term);
      track("search", {
        query: option.term,
        source: variant,
        origin: option.kind === "recent" ? "recent" : "see_all",
      });
    }
    track("search_suggestion_click", {
      kind: option.kind,
      position: index + 1,
      query: term || null,
      target: option.kind === "product" ? option.productId : null,
    });
    finish();
    if (!viaClick) router.push(option.href);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.nativeEvent.isComposing) return;
    switch (event.key) {
      case "ArrowDown":
      case "ArrowUp": {
        if (model.flat.length === 0) return;
        event.preventDefault();
        if (!open) {
          setOpen(true);
          return;
        }
        setActiveIndex(
          nextActiveIndex(
            activeIndex,
            model.flat.length,
            event.key === "ArrowDown" ? "down" : "up",
          ),
        );
        return;
      }
      case "Enter": {
        if (active) {
          event.preventDefault();
          select(active, activeIndex, false);
        }
        return;
      }
      case "Delete": {
        if (active?.kind === "recent") {
          event.preventDefault();
          forgetRecentSearch(active.term);
        }
        return;
      }
      case "Escape": {
        if (open && model.flat.length > 0) {
          event.stopPropagation();
          setOpen(false);
          setActiveIndex(-1);
        } else if (value !== "") {
          event.stopPropagation();
          change("");
          setOpen(false);
        }
        return;
      }
      case "Tab": {
        setOpen(false);
        setActiveIndex(-1);
        return;
      }
      default:
    }
  };

  const onBlur = (event: FocusEvent<HTMLFormElement>) => {
    if (!event.currentTarget.contains(event.relatedTarget)) {
      setOpen(false);
      setActiveIndex(-1);
    }
  };

  const keepFocus = (event: MouseEvent) => event.preventDefault();

  const pointerOnly = { tabIndex: -1, onMouseDown: keepFocus } as const;

  const renderOption = (option: SearchOption, index: number) => {
    const id = `${uid}-${option.id}`;
    const selected = index === activeIndex;
    const common = {
      id,
      role: "option" as const,
      "aria-selected": selected,
      onMouseMove: () => {
        if (activeIndex !== index) setActiveIndex(index);
      },
    };
    if (option.kind === "clear-recent") {
      return (
        <div
          key={option.id}
          {...common}
          {...pointerOnly}
          onClick={() => select(option, index, true)}
          className={cn(optionBase, "text-ink-muted")}
        >
          <Icon name="trash" size={16} className="shrink-0" />
          {copy.clearRecent}
        </div>
      );
    }
    const link = {
      ...common,
      href: option.href,
      prefetch: false,
      tabIndex: -1,
      onMouseDown: keepFocus,
      onClick: (event: MouseEvent) => {
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        select(option, index, true);
      },
    };
    if (option.kind === "product") {
      const soldOut = option.available === 0;
      return (
        <Link key={option.id} {...link} className={optionBase}>
          <Thumb src={option.thumb} />
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="truncate">{option.label}</span>
            <span className="flex items-center gap-2 text-body-sm font-normal text-ink-muted tabular-nums">
              {formatPrice(option.price, locale)}
              {soldOut ? <span className="font-semibold">{copy.soldOut}</span> : null}
            </span>
          </span>
        </Link>
      );
    }
    if (option.kind === "category" || option.kind === "brand") {
      return (
        <Link key={option.id} {...link} className={optionBase}>
          <Icon
            name={option.kind === "category" ? "grid" : "tag"}
            size={16}
            className="shrink-0 text-ink-muted"
          />
          <span className="truncate">{option.label}</span>
        </Link>
      );
    }
    if (option.kind === "recent") {
      return (
        <div key={option.id} className="relative">
          <Link {...link} className={cn(optionBase, "pr-12")}>
            <Icon name="history" size={16} className="shrink-0 text-ink-muted" />
            <span className="truncate">{option.term}</span>
          </Link>
          <button
            type="button"
            {...pointerOnly}
            aria-label={fillCopy(copy.removeRecent, { q: option.term })}
            title={fillCopy(copy.removeRecent, { q: option.term })}
            onClick={() => forgetRecentSearch(option.term)}
            className="absolute top-1/2 right-1.5 flex size-8 -translate-y-1/2 items-center justify-center rounded-full text-ink-muted transition-colors hover:bg-surface hover:text-ink"
          >
            <Icon name="close" size={14} />
          </button>
        </div>
      );
    }
    return (
      <Link key={option.id} {...link} className={cn(optionBase, "font-semibold")}>
        <Icon name="search" size={16} className="shrink-0 text-ink-muted" />
        <span className="truncate">{fillCopy(copy.seeAll, { q: option.term })}</span>
      </Link>
    );
  };

  const sectionTitle: Record<SearchSection["kind"], string | null> = {
    products: copy.products,
    categories: copy.categories,
    brands: copy.brands,
    recent: copy.recent,
    viewed: copy.viewed,
    all: null,
  };

  const popup = showList ? (
    <div
      className={cn(
        "absolute top-full z-40 mt-2 max-h-[min(70vh,30rem)] animate-pop-in overflow-y-auto overscroll-contain rounded-lg border border-line bg-surface-raised p-1.5 shadow-lg",
        align === "fill" || variant !== "header"
          ? "inset-x-0"
          : "right-0 w-[min(400px,calc(100vw-2rem))]",
      )}
    >
      {waiting || unavailable || (settled && suggestionCount === 0) ? (
        <p className="m-0 px-3 py-2 text-body-sm text-ink-muted">
          {waiting ? copy.loading : unavailable ? copy.unavailable : copy.none}
        </p>
      ) : null}
      <div id={listId} role="listbox" aria-label={copy.listLabel}>
        {model.sections.map((section) => {
          const title = sectionTitle[section.kind];
          const headingId = `${uid}-h-${section.kind}`;
          const first = section.options[0];
          const start = first ? model.flat.indexOf(first) : 0;
          return (
            <div
              key={section.kind}
              role="group"
              aria-labelledby={title ? headingId : undefined}
              className={cn(section.kind === "all" && "mt-1 border-t border-line pt-1")}
            >
              {title ? (
                <div
                  id={headingId}
                  className="flex items-center gap-2 px-3 pt-2 pb-1 text-overline tracking-[0.08em] text-ink-muted uppercase"
                >
                  {title}
                </div>
              ) : null}
              {section.options.map((option, offset) => renderOption(option, start + offset))}
            </div>
          );
        })}
      </div>
      {model.sections.some((section) => section.kind === "recent") ? (
        <p className="m-0 hidden px-3 pt-1.5 pb-1 text-body-sm text-ink-muted sm:block">
          {copy.deleteHint}
        </p>
      ) : null}
    </div>
  ) : null;

  const field = (
    <input
      id={inputId}
      name="q"
      type="search"
      role="combobox"
      aria-expanded={showList}
      aria-controls={showList ? listId : undefined}
      aria-autocomplete="list"
      aria-activedescendant={activeDomId}
      aria-label={label}
      value={value}
      maxLength={SEARCH_MAX_LENGTH}
      placeholder={placeholder}
      autoComplete="off"
      autoCapitalize="none"
      spellCheck={false}
      enterKeyHint="search"
      autoFocus={autoFocus}
      onChange={(event: ChangeEvent<HTMLInputElement>) => change(event.target.value)}
      onFocus={() => {
        setOpen(true);
        controller.input(value);
      }}
      onClick={() => setOpen(true)}
      onKeyDown={onKeyDown}
      onCompositionStart={() => controller.compositionStart()}
      onCompositionEnd={(event) => controller.compositionEnd(event.currentTarget.value)}
      className={
        variant === "hero"
          ? "h-11 min-w-0 flex-1 bg-transparent text-[15px] leading-[22px] font-medium text-ink placeholder:text-ink-muted focus-visible:outline-none [&::-webkit-search-cancel-button]:hidden"
          : variant === "header"
            ? "h-10 min-w-0 flex-1 bg-transparent text-[14px] leading-5 text-ink placeholder:text-ink-muted focus-visible:outline-none [&::-webkit-search-cancel-button]:hidden"
            : "h-[52px] w-full rounded-md border-[1.5px] border-line-strong bg-surface-raised pr-4 pl-12 text-[16px] text-ink transition-colors outline-none placeholder:text-ink-muted focus-visible:border-gold-ink [&::-webkit-search-cancel-button]:hidden"
      }
    />
  );

  return (
    <Form
      action={action}
      role="search"
      aria-label={label}
      className={cn(
        "relative flex",
        variant === "page" && "w-full max-w-[640px] gap-2",
        // The whole field is the popup's anchor, so the list is as wide as the field.
        variant === "hero" &&
          "z-30 w-full items-center gap-2 rounded-[16px] border border-line-strong bg-surface-raised py-1.5 pr-1.5 pl-[18px] shadow-sm focus-within:border-gold",
        className,
      )}
      onBlur={onBlur}
      onSubmit={() => {
        recordTerm();
        track("search", { query: term, source: variant, origin: "submit" });
        finish();
      }}
    >
      {variant === "hero" ? (
        <Icon name="search" size={20} className="shrink-0 text-ink-muted" />
      ) : null}
      <div
        className={cn(
          variant === "header" && "relative w-full min-w-0",
          variant === "page" && "relative flex-1",
          variant === "hero" && "min-w-0 flex-1",
        )}
      >
        {variant === "header" ? (
          <div className="flex h-11 w-full min-w-0 items-center gap-2 rounded-full border border-line bg-surface-raised pr-1 pl-4 text-ink-muted shadow-sm transition-[border-color,box-shadow] duration-150 focus-within:border-gold focus-within:shadow-[0_0_0_3px_var(--gd-gold-soft)] hover:border-line-strong">
            {field}
            <button
              type="submit"
              aria-label={submitLabel}
              title={submitLabel}
              className="flex size-9 shrink-0 items-center justify-center rounded-full text-ink transition-colors duration-150 hover:bg-gold-soft focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-gold-ink"
            >
              <Icon name="search" size={19} />
            </button>
          </div>
        ) : variant === "hero" ? (
          field
        ) : (
          <>
            <Icon
              name="search"
              size={20}
              className="pointer-events-none absolute top-1/2 left-4 z-10 -translate-y-1/2 text-ink-muted"
            />
            {field}
          </>
        )}
        {popup}
        <p role="status" className="sr-only">
          {announcement}
        </p>
      </div>
      {carry
        ? Object.entries(carry).map(([name, hidden]) =>
            hidden ? <input key={name} type="hidden" name={name} value={hidden} /> : null,
          )
        : null}
      {variant === "page" ? (
        <button type="submit" className={buttonStyles({ size: "lg" })}>
          {submitLabel}
        </button>
      ) : null}
      {variant === "hero" ? (
        <button
          type="submit"
          className="h-11 shrink-0 rounded-md bg-gold px-5 text-label font-bold text-on-gold hover:shadow-lg"
        >
          {submitLabel}
        </button>
      ) : null}
    </Form>
  );
}
