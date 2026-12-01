"use client";

import { Slider } from "radix-ui";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState, useTransition } from "react";

import { buttonStyles } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog } from "@/components/ui/dialog";
import { Icon } from "@/components/ui/icon";
import type { CatalogFacets, FacetValue } from "@/domain/shop";
import { track } from "@/lib/analytics/track";
import { cn } from "@/lib/cn";
import { formatPrice } from "@/lib/format";
import type { Locale } from "@/lib/i18n/locales";

import type { ShopDictionary } from "../content";
import {
  CLEAR_FILTERS,
  applyFilterPatch,
  draftOf,
  filterChips,
  priceStep,
  resolvePriceDraft,
  sliderValues,
  toggleSlug,
  viewHref,
  type FilterChip,
  type FilterFacetKey,
  type FilterPatch,
  type PriceDraft,
} from "../routing/catalog-filters";
import { activeFilterCount, type CatalogQuery } from "../routing/catalog-query";
import type { ShopRoute } from "../routing/routes";
import { fillCopy } from "../search/search-model";

export type FiltersCopy = ShopDictionary["filters"];

/** How long a typed price or a dragged thumb rests before the URL changes. */
export const PRICE_DEBOUNCE_MS = 400;
/** A facet list shows this many values before «show more». */
export const FACET_COLLAPSED = 6;

interface FilterContext {
  locale: Locale;
  route: ShopRoute;
  query: CatalogQuery;
}

/**
 * Changes the catalog's URL state: `router.replace` inside a transition (the old results stay on
 * screen, dimmed, until the new ones arrive; the scroll position is kept), always back on page 1.
 */
function useFilterNavigation({ locale, route, query }: FilterContext) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const update = (patch: FilterPatch, source: string) => {
    const next = applyFilterPatch(query, patch);
    track("filter_apply", {
      source,
      brands: next.brands.length,
      skin_types: next.skinTypes.length,
      concerns: next.concerns.length,
      price: next.priceMin !== null || next.priceMax !== null,
    });
    startTransition(() => {
      router.replace(viewHref(locale, route, next), { scroll: false });
    });
  };
  return { update, pending };
}

/* ------------------------------------------------------------------ */
/* Facet checkbox list                                                  */
/* ------------------------------------------------------------------ */

function FacetSection({
  title,
  values,
  selected,
  onToggle,
  copy,
}: {
  title: string;
  values: ReadonlyArray<FacetValue>;
  selected: ReadonlyArray<string>;
  onToggle: (slug: string) => void;
  copy: FiltersCopy;
}) {
  const [expanded, setExpanded] = useState(false);
  const listId = useId();
  if (values.length === 0) return null;
  // A selected value stays visible even when it would be folded away.
  const visible = expanded
    ? values
    : values.filter((value, index) => index < FACET_COLLAPSED || selected.includes(value.slug));
  const hidden = values.length - visible.length;
  const foldable = values.length > FACET_COLLAPSED;
  return (
    <fieldset className="m-0 flex min-w-0 flex-col gap-1 border-0 p-0">
      <legend className="mb-1 p-0 text-label text-ink">{title}</legend>
      <ul id={listId} className="m-0 flex list-none flex-col p-0">
        {visible.map((value) => (
          <li key={value.slug} className="flex items-center justify-between gap-2">
            <Checkbox
              className="min-w-0 flex-1"
              checked={selected.includes(value.slug)}
              onCheckedChange={() => onToggle(value.slug)}
              label={value.name}
            />
            <span className="pr-1 text-body-sm text-ink-muted tabular-nums">{value.count}</span>
          </li>
        ))}
      </ul>
      {foldable ? (
        <button
          type="button"
          aria-expanded={expanded}
          aria-controls={listId}
          onClick={() => setExpanded((value) => !value)}
          className="flex min-h-11 items-center gap-1.5 self-start rounded-md px-1 text-label text-ink underline decoration-line-strong underline-offset-4 hover:decoration-gold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold-ink"
        >
          {expanded ? copy.showLess : fillCopy(copy.showMore, { n: hidden })}
          <Icon name="chevron-down" size={14} className={cn(expanded && "rotate-180")} />
        </button>
      ) : null}
    </fieldset>
  );
}

/* ------------------------------------------------------------------ */
/* Price: two inputs and a dual-thumb slider                            */
/* ------------------------------------------------------------------ */

function PriceSection({
  bounds,
  query,
  commit,
  locale,
  copy,
}: {
  bounds: { min: number; max: number };
  query: CatalogQuery;
  commit: (range: { priceMin: number | null; priceMax: number | null }) => void;
  locale: Locale;
  copy: FiltersCopy;
}) {
  const urlDraft = draftOf(query);
  const urlKey = `${urlDraft.min}|${urlDraft.max}`;
  const [draft, setDraft] = useState<PriceDraft>(urlDraft);
  const [seenUrlKey, setSeenUrlKey] = useState(urlKey);
  /** The last range this control sent to the URL: its own echo must not overwrite newer typing. */
  const [sentKey, setSentKey] = useState(urlKey);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const minId = useId();
  const maxId = useId();
  const errorId = useId();

  // The URL changed from outside (a chip, «clear all», back button): show it.
  if (seenUrlKey !== urlKey) {
    setSeenUrlKey(urlKey);
    if (urlKey !== sentKey) {
      setDraft(urlDraft);
      setSentKey(urlKey);
    }
  }

  useEffect(
    () => () => {
      if (timer.current !== null) clearTimeout(timer.current);
    },
    [],
  );

  const result = resolvePriceDraft(draft, bounds);
  const invalid = !result.ok;

  const schedule = (next: PriceDraft) => {
    setDraft(next);
    if (timer.current !== null) clearTimeout(timer.current);
    const resolved = resolvePriceDraft(next, bounds);
    if (!resolved.ok) return; // refused: the message is shown, nothing is applied
    timer.current = setTimeout(() => {
      timer.current = null;
      const key = `${resolved.priceMin ?? ""}|${resolved.priceMax ?? ""}`;
      if (key === urlKey) return;
      setSentKey(key);
      commit({ priceMin: resolved.priceMin, priceMax: resolved.priceMax });
    }, PRICE_DEBOUNCE_MS);
  };

  const [low, high] = sliderValues(draft, bounds);

  return (
    <fieldset className="m-0 flex min-w-0 flex-col gap-3 border-0 p-0">
      <legend className="mb-1 p-0 text-label text-ink">{copy.price}</legend>
      <div className="flex items-center gap-2">
        <label
          className="flex min-w-0 flex-1 flex-col gap-1 text-body-sm text-ink-muted"
          htmlFor={minId}
        >
          {copy.priceMin}
          <input
            id={minId}
            inputMode="numeric"
            autoComplete="off"
            value={draft.min}
            placeholder={String(bounds.min)}
            aria-invalid={invalid || undefined}
            aria-describedby={invalid ? errorId : undefined}
            onChange={(event) => schedule({ ...draft, min: event.target.value })}
            className="h-11 w-full rounded-md border-[1.5px] border-line bg-surface-raised px-3 text-[14px] text-ink tabular-nums outline-none placeholder:text-ink-muted focus-visible:border-gold-ink aria-invalid:border-danger"
          />
        </label>
        <span aria-hidden="true" className="mt-5 text-ink-muted">
          –
        </span>
        <label
          className="flex min-w-0 flex-1 flex-col gap-1 text-body-sm text-ink-muted"
          htmlFor={maxId}
        >
          {copy.priceMax}
          <input
            id={maxId}
            inputMode="numeric"
            autoComplete="off"
            value={draft.max}
            placeholder={String(bounds.max)}
            aria-invalid={invalid || undefined}
            aria-describedby={invalid ? errorId : undefined}
            onChange={(event) => schedule({ ...draft, max: event.target.value })}
            className="h-11 w-full rounded-md border-[1.5px] border-line bg-surface-raised px-3 text-[14px] text-ink tabular-nums outline-none placeholder:text-ink-muted focus-visible:border-gold-ink aria-invalid:border-danger"
          />
        </label>
      </div>
      {invalid ? (
        <p id={errorId} role="alert" className="m-0 text-body-sm text-danger-strong">
          {copy.priceInvalid}
        </p>
      ) : null}
      {bounds.max > bounds.min ? (
        <Slider.Root
          className="relative flex h-11 w-full touch-none items-center select-none"
          min={bounds.min}
          max={bounds.max}
          step={priceStep(bounds)}
          minStepsBetweenThumbs={0}
          value={[low, high]}
          onValueChange={([nextLow = low, nextHigh = high]) =>
            schedule({
              min: nextLow <= bounds.min ? "" : String(nextLow),
              max: nextHigh >= bounds.max ? "" : String(nextHigh),
            })
          }
        >
          <Slider.Track className="relative h-1.5 grow rounded-full bg-line">
            <Slider.Range className="absolute h-full rounded-full bg-gold" />
          </Slider.Track>
          {[copy.priceSliderMin, copy.priceSliderMax].map((name) => (
            <Slider.Thumb
              key={name}
              aria-label={name}
              className="block size-5 rounded-full border-2 border-gold-ink bg-surface-raised shadow-sm outline-none before:absolute before:-inset-3 before:content-[''] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold-ink"
            />
          ))}
        </Slider.Root>
      ) : null}
      <p className="m-0 flex justify-between text-body-sm text-ink-muted tabular-nums">
        <span>{formatPrice(low, locale)}</span>
        <span>{formatPrice(high, locale)}</span>
      </p>
    </fieldset>
  );
}

/* ------------------------------------------------------------------ */
/* The panel: the sections, shared by the sidebar and the sheet         */
/* ------------------------------------------------------------------ */

function FilterSections({
  facets,
  query,
  update,
  locale,
  copy,
}: {
  facets: CatalogFacets;
  query: CatalogQuery;
  update: (patch: FilterPatch, source: string) => void;
  locale: Locale;
  copy: FiltersCopy;
}) {
  const toggle = (key: FilterFacetKey) => (slug: string) =>
    update({ [key]: toggleSlug(query[key], slug) }, key);
  return (
    <div className="flex flex-col gap-6">
      <FacetSection
        title={copy.brand}
        values={facets.brands}
        selected={query.brands}
        onToggle={toggle("brands")}
        copy={copy}
      />
      <FacetSection
        title={copy.skinType}
        values={facets.skinTypes}
        selected={query.skinTypes}
        onToggle={toggle("skinTypes")}
        copy={copy}
      />
      <FacetSection
        title={copy.concern}
        values={facets.concerns}
        selected={query.concerns}
        onToggle={toggle("concerns")}
        copy={copy}
      />
      {facets.price ? (
        <PriceSection
          bounds={facets.price}
          query={query}
          locale={locale}
          copy={copy}
          commit={(range) => update(range, "price")}
        />
      ) : null}
    </div>
  );
}

interface CatalogFiltersProps extends FilterContext {
  facets: CatalogFacets;
  copy: FiltersCopy;
  /** Products in the current result, for the sheet's «Show N products». */
  total: number;
}

/**
 * The desktop sidebar (from the `nav` breakpoint). Sticky under the header, scrolls on its own
 * when taller than the window. The sections are the same as the phone's sheet.
 */
export function CatalogFilterSidebar({
  facets,
  copy,
  ...context
}: Omit<CatalogFiltersProps, "total">) {
  const { update, pending } = useFilterNavigation(context);
  const count = activeFilterCount(context.query);
  return (
    <aside
      aria-label={copy.title}
      aria-busy={pending}
      className="hidden nav:sticky nav:top-24 nav:block nav:max-h-[calc(100dvh-8rem)] nav:self-start nav:overflow-y-auto nav:pr-2"
    >
      <div className="flex items-center justify-between gap-3 pb-4">
        <h2 className="m-0 text-heading text-ink">{copy.title}</h2>
        {count > 0 ? (
          <button
            type="button"
            onClick={() => update(CLEAR_FILTERS, "clear")}
            className="min-h-11 rounded-md px-1 text-label text-ink underline decoration-line-strong underline-offset-4 hover:decoration-gold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold-ink"
          >
            {copy.clearAll}
          </button>
        ) : null}
      </div>
      <div className={cn("transition-opacity duration-150", pending && "opacity-60")}>
        <FilterSections
          facets={facets}
          query={context.query}
          update={update}
          locale={context.locale}
          copy={copy}
        />
      </div>
      <p role="status" className="sr-only">
        {pending ? copy.updating : ""}
      </p>
    </aside>
  );
}

/**
 * Below `nav`: a «Filters (n)» button that opens the same sections in a bottom sheet. The sheet's
 * choices apply at once (the page behind updates); its sticky button reads «Show N products» with
 * the live total and closes the sheet.
 */
export function CatalogFilterSheet({ facets, copy, total, ...context }: CatalogFiltersProps) {
  const [open, setOpen] = useState(false);
  const { update, pending } = useFilterNavigation(context);
  const count = activeFilterCount(context.query);
  return (
    <>
      <button
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen(true)}
        className={cn(
          buttonStyles({ variant: "outline", size: "sm" }),
          "min-h-11 gap-2 nav:hidden",
        )}
      >
        <Icon name="sliders" size={16} />
        {copy.open}
        {count > 0 ? <span className="tabular-nums">({count})</span> : null}
      </button>
      <Dialog
        open={open}
        onOpenChange={setOpen}
        title={copy.title}
        description={copy.sheetDescription}
        className="top-auto bottom-0 max-h-[88dvh] w-full max-w-none rounded-b-none"
        bodyClassName="gap-5 p-5 pb-0"
      >
        <div
          aria-busy={pending}
          className={cn("transition-opacity duration-150", pending && "opacity-60")}
        >
          <FilterSections
            facets={facets}
            query={context.query}
            update={update}
            locale={context.locale}
            copy={copy}
          />
        </div>
        <p role="status" className="sr-only">
          {pending ? copy.updating : ""}
        </p>
        <div className="sticky bottom-0 -mx-5 flex gap-3 border-t border-line bg-surface-raised px-5 py-4">
          {count > 0 ? (
            <button
              type="button"
              onClick={() => update(CLEAR_FILTERS, "clear")}
              className={buttonStyles({ variant: "outline" })}
            >
              {copy.clearAll}
            </button>
          ) : null}
          <button
            type="button"
            onClick={() => setOpen(false)}
            className={cn(buttonStyles({ variant: "primary" }), "flex-1")}
          >
            {fillCopy(copy.showProducts, { n: total })}
          </button>
        </div>
      </Dialog>
    </>
  );
}

/* ------------------------------------------------------------------ */
/* Applied-filter chips                                                 */
/* ------------------------------------------------------------------ */

function priceChipLabel(query: CatalogQuery, copy: FiltersCopy, locale: Locale): string {
  const { priceMin: min, priceMax: max } = query;
  if (min !== null && max !== null) {
    return fillCopy(copy.priceChip, {
      min: formatPrice(min, locale),
      max: formatPrice(max, locale),
    });
  }
  if (min !== null) return fillCopy(copy.priceFrom, { min: formatPrice(min, locale) });
  return fillCopy(copy.priceTo, { max: formatPrice(max ?? 0, locale) });
}

/** One chip per applied filter, each removable, and «Clear all». Renders nothing without filters. */
export function AppliedFilters({ facets, copy, ...context }: Omit<CatalogFiltersProps, "total">) {
  const { update, pending } = useFilterNavigation(context);
  const chips = filterChips(context.query, facets);
  if (chips.length === 0) return null;
  const label = (chip: FilterChip) =>
    chip.group === "price" ? priceChipLabel(context.query, copy, context.locale) : chip.name;
  return (
    <div className="flex flex-wrap items-center gap-2" aria-busy={pending}>
      <span className="sr-only">{copy.applied}</span>
      <ul className="m-0 flex list-none flex-wrap gap-2 p-0">
        {chips.map((chip) => (
          <li key={chip.key}>
            <button
              type="button"
              aria-label={fillCopy(copy.remove, { name: label(chip) })}
              onClick={() => update(chip.patch, "chip")}
              className="inline-flex min-h-10 items-center gap-2 rounded-full border border-line bg-surface-raised pr-3 pl-4 text-[14px] leading-none font-semibold text-ink transition-colors duration-150 hover:border-gold hover:bg-gold-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold-ink"
            >
              {label(chip)}
              <Icon name="close" size={14} />
            </button>
          </li>
        ))}
      </ul>
      <button
        type="button"
        onClick={() => update(CLEAR_FILTERS, "clear")}
        className="min-h-10 rounded-md px-2 text-label text-ink underline decoration-line-strong underline-offset-4 hover:decoration-gold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold-ink"
      >
        {copy.clearAll}
      </button>
    </div>
  );
}
