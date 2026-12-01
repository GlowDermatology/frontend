import type { Route } from "next";

/**
 * Builds the URL of a list page. `size` is the page size to switch to (selecting a size also goes
 * back to page 1); `undefined` keeps whatever size the list already has.
 */
export type PageHref = (page: number, size?: number) => Route;

/** Page numbers with ellipses: 1 2 3 … 129, or 1 … 4 5 6 … 129. */
export function pageItems(page: number, pageCount: number): Array<number | "gap"> {
  if (pageCount <= 7) return Array.from({ length: pageCount }, (_, i) => i + 1);
  const pages = new Set([1, pageCount, page - 1, page, page + 1]);
  if (page <= 2) [2, 3].forEach((p) => pages.add(p));
  if (page >= pageCount - 1) [pageCount - 2, pageCount - 1].forEach((p) => pages.add(p));
  const sorted = [...pages].filter((p) => p >= 1 && p <= pageCount).sort((a, b) => a - b);
  const result: Array<number | "gap"> = [];
  sorted.forEach((p, i) => {
    const previous = sorted[i - 1];
    if (previous !== undefined && p - previous > 1) result.push("gap");
    result.push(p);
  });
  return result;
}

/** 1-based `from` / `to` row numbers of a page (both 0 when the list is empty). */
export function pageRange(
  page: number,
  pageSize: number,
  total: number,
): { from: number; to: number } {
  if (total <= 0) return { from: 0, to: 0 };
  return { from: (page - 1) * pageSize + 1, to: Math.min(total, page * pageSize) };
}

/** Parses the "go to page" input: whole numbers in `1..pageCount` only. */
export function parseGoToPage(
  raw: string,
  pageCount: number,
): { ok: true; page: number } | { ok: false } {
  const text = raw.trim();
  if (!/^\d{1,9}$/.test(text)) return { ok: false };
  const page = Number(text);
  return page >= 1 && page <= pageCount ? { ok: true, page } : { ok: false };
}

/** A page number no real list has, used to turn `hrefFor` into a template for any page. */
const PLACEHOLDER = 987_654_321;

/**
 * A URL template for "any page": `hrefFor` is a function and cannot cross into the client, so the
 * go-to-page input receives the href of an impossible page and swaps its number.
 */
export function pageHrefTemplate(hrefFor: PageHref): string {
  return hrefFor(PLACEHOLDER);
}

export function fillPageHref(template: string, page: number): Route {
  return template.split(String(PLACEHOLDER)).join(String(page)) as Route;
}

export interface PaginationModel {
  page: number;
  pageCount: number;
  pageSize: number | null;
  first: Route | null;
  previous: Route | null;
  next: Route | null;
  last: Route | null;
  items: Array<{ page: number; href: Route } | "gap">;
  /** Allowed sizes with the href that selects each (page 1); empty unless there is a choice. */
  sizes: Array<{ size: number; href: Route }>;
  /** See `pageHrefTemplate`. */
  template: string;
}

export interface PaginationInput {
  page: number;
  pageCount: number;
  hrefFor: PageHref;
  pageSize?: number;
  /** The allowed page sizes; the size menu shows only when there are at least two. */
  sizes?: ReadonlyArray<number>;
}

export function buildPaginationModel({
  page,
  pageCount,
  hrefFor,
  pageSize,
  sizes,
}: PaginationInput): PaginationModel {
  const count = Math.max(1, pageCount);
  return {
    page,
    pageCount: count,
    pageSize: pageSize ?? null,
    first: page > 1 ? hrefFor(1) : null,
    previous: page > 1 ? hrefFor(page - 1) : null,
    next: page < count ? hrefFor(page + 1) : null,
    last: page < count ? hrefFor(count) : null,
    items: pageItems(page, count).map((item) =>
      item === "gap" ? item : { page: item, href: hrefFor(item) },
    ),
    sizes: sizes && sizes.length > 1 ? sizes.map((size) => ({ size, href: hrefFor(1, size) })) : [],
    template: pageHrefTemplate(hrefFor),
  };
}

/** Every label of the control; functions are fine here (copy modules), see `resolvePaginationText`. */
export interface PaginationLabels {
  /** Accessible name of the `nav`. */
  nav: string;
  first: string;
  previous: string;
  next: string;
  last: string;
  /** "Page 3" (link names). */
  page: (n: number) => string;
  /** "Page 3 of 16" (the compact indicator's name). */
  pageOf: (n: number, total: number) => string;
  firstPageReason: string;
  lastPageReason: string;
  /** Name of the page-size menu. */
  pageSize: string;
  /** "20 rows". */
  rows: (n: number) => string;
  /** Name of the go-to-page input. */
  goTo: string;
  goToSubmit: string;
  /** Shown when the typed page is not in range. */
  goToInvalid: (pageCount: number) => string;
}

/** `PaginationLabels` evaluated for one model: plain strings, safe to hand to a client component. */
export interface PaginationText {
  nav: string;
  first: string;
  previous: string;
  next: string;
  last: string;
  firstPageReason: string;
  lastPageReason: string;
  pageSize: string;
  goTo: string;
  goToSubmit: string;
  goToInvalid: string;
  pageOf: string;
  pageNames: Record<number, string>;
  sizeNames: Record<number, string>;
}

export function resolvePaginationText(
  labels: PaginationLabels,
  model: PaginationModel,
): PaginationText {
  const pageNames: Record<number, string> = {};
  for (const item of model.items) if (item !== "gap") pageNames[item.page] = labels.page(item.page);
  const sizeNames: Record<number, string> = {};
  for (const { size } of model.sizes) sizeNames[size] = labels.rows(size);
  if (model.pageSize !== null) sizeNames[model.pageSize] ??= labels.rows(model.pageSize);
  return {
    nav: labels.nav,
    first: labels.first,
    previous: labels.previous,
    next: labels.next,
    last: labels.last,
    firstPageReason: labels.firstPageReason,
    lastPageReason: labels.lastPageReason,
    pageSize: labels.pageSize,
    goTo: labels.goTo,
    goToSubmit: labels.goToSubmit,
    goToInvalid: labels.goToInvalid(model.pageCount),
    pageOf: labels.pageOf(model.page, model.pageCount),
    pageNames,
    sizeNames,
  };
}
