import { buildPaginationModel, type PageHref } from "@/components/ui/pagination";
import { formatNumber } from "@/lib/format";

import { PaginationLinks } from "./pagination-links";

/** Kept here for the admin lists that import it from this module. */
export { pageItems } from "@/components/ui/pagination";

/** "1–20 / 1 284"; pass the admin formatter (`useFormat()` / `getFormat()`) for its digit grouping. */
export function rangeLabel(
  page: number,
  pageSize: number,
  total: number,
  fmt: { number: (value: number) => string } = { number: formatNumber },
): string {
  if (total === 0) return "0 / 0";
  const from = (page - 1) * pageSize + 1;
  const to = Math.min(total, page * pageSize);
  return `${fmt.number(from)}–${fmt.number(to)} / ${fmt.number(total)}`;
}

interface PaginationProps {
  page: number;
  pageCount: number;
  /** URL of a page; with `size`, of page 1 at that size. Without `size` keep the list's own. */
  hrefFor: PageHref;
  /** The list's current page size and the allowed ones: both together show the size menu. */
  pageSize?: number;
  sizes?: ReadonlyArray<number>;
}

/**
 * Page links of an admin list (the shared `Pagination` in the admin language). Usable from server
 * and client components alike: the hrefs are worked out here and handed to `PaginationLinks`
 * (a client component, so its labels follow the admin language through `useCopy`).
 */
export function Pagination({ page, pageCount, hrefFor, pageSize, sizes }: PaginationProps) {
  return (
    <PaginationLinks model={buildPaginationModel({ page, pageCount, hrefFor, pageSize, sizes })} />
  );
}
