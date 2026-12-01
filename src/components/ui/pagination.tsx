import type { ReactNode } from "react";

import {
  buildPaginationModel,
  resolvePaginationText,
  type PageHref,
  type PaginationLabels,
} from "./pagination-model";
import { PaginationView } from "./pagination-view";

export {
  buildPaginationModel,
  fillPageHref,
  pageHrefTemplate,
  pageItems,
  pageRange,
  parseGoToPage,
  resolvePaginationText,
  type PageHref,
  type PaginationLabels,
  type PaginationModel,
  type PaginationText,
} from "./pagination-model";
export { PaginationView, type PaginationViewProps } from "./pagination-view";

export interface PaginationProps {
  page: number;
  pageCount: number;
  /** URL of a page, optionally with a new size (then page 1): `(page, size?) => Route`. */
  hrefFor: PageHref;
  /** The list's current page size; needed (with `sizes`) for the page-size menu. */
  pageSize?: number;
  /** Allowed page sizes; the menu shows only when there are at least two. */
  sizes?: ReadonlyArray<number>;
  /** Every label, supplied by the caller's copy (this component has none of its own). */
  labels: PaginationLabels;
  variant?: "admin" | "shop";
  /** Scroll to the top on a page change (storefront). */
  scrollToTop?: boolean;
  /** Render nothing when there is one page and no size choice. */
  hideWhenSingle?: boolean;
  /** Text before the controls, e.g. "21–40 of 312". */
  summary?: ReactNode;
  className?: string;
}

/**
 * Pagination for a URL-driven list: first / previous / numbered pages with gaps / next / last,
 * a page-size dropdown, a "go to page" box and a compact phone layout. Works from server and
 * client components: hrefs are worked out here, labels are evaluated here, and only plain data
 * reaches the client part (`PaginationView`). Copy-agnostic.
 */
export function Pagination({
  page,
  pageCount,
  hrefFor,
  pageSize,
  sizes,
  labels,
  variant,
  scrollToTop,
  hideWhenSingle,
  summary,
  className,
}: PaginationProps) {
  const model = buildPaginationModel({ page, pageCount, hrefFor, pageSize, sizes });
  if (hideWhenSingle && model.pageCount <= 1 && model.sizes.length === 0) return null;
  return (
    <PaginationView
      model={model}
      text={resolvePaginationText(labels, model)}
      variant={variant}
      scrollToTop={scrollToTop}
      summary={summary}
      className={className}
    />
  );
}
