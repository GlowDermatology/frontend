import Link from "next/link";
import type { Route } from "next";

import { buttonStyles } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { Pagination } from "@/components/ui/pagination";
import type { CatalogFacets, ShopCategory, ShopPage, ShopProductCard } from "@/domain/shop";
import type { Locale } from "@/lib/i18n/locales";
import { cn } from "@/lib/cn";

import type { ShopDictionary } from "../content";
import { hasFacets, viewHref } from "../routing/catalog-filters";
import {
  CATALOG_PAGE_SIZES,
  CATALOG_SORTS,
  activeFilterCount,
  catalogSearchParams,
  isActiveSearch,
  type CatalogPageSize,
  type CatalogQuery,
} from "../routing/catalog-query";
import { shopPath, type ShopRoute } from "../routing/routes";
import { AutoSubmitForm } from "./auto-submit-form";
import { AppliedFilters, CatalogFilterSheet, CatalogFilterSidebar } from "./catalog-filters";
import { EmptyState } from "./empty-state";
import { ProductGrid } from "./product-card";
import { SearchBox } from "./search-box";

interface CatalogViewProps {
  locale: Locale;
  dict: ShopDictionary;
  /** `catalog` or the category page (the category is in the path, not the query). */
  route: ShopRoute;
  query: CatalogQuery;
  page: ShopPage<ShopProductCard>;
  categories: ReadonlyArray<ShopCategory>;
  /** The filter choices of this view (empty without a facets endpoint: the panel is then hidden). */
  facets: CatalogFacets;
}

const chip =
  "inline-flex min-h-10 items-center gap-2 rounded-full border px-4 text-[14px] leading-none font-semibold whitespace-nowrap no-underline transition-colors duration-150";
const chipIdle = "border-line bg-surface-raised text-ink hover:border-gold hover:bg-gold-soft";
const chipActive = "border-ink bg-ink text-surface";

/** Hidden inputs that carry the rest of the URL state through a form. */
function Carry({ values }: { values: Record<string, string | undefined> }) {
  return (
    <>
      {Object.entries(values).map(([name, value]) =>
        value ? <input key={name} type="hidden" name={name} value={value} /> : null,
      )}
    </>
  );
}

function pageSizeOf(value: number | undefined): CatalogPageSize | undefined {
  return CATALOG_PAGE_SIZES.find((size) => size === value);
}

export function CatalogView({
  locale,
  dict,
  route,
  query,
  page,
  categories,
  facets,
}: CatalogViewProps) {
  const t = dict.catalog;
  const onCategoryPage = route.kind === "category";
  const action = shopPath(locale, route);
  const params = catalogSearchParams(query);
  const href = (patch: Partial<CatalogQuery>): Route =>
    viewHref(locale, route, { ...query, page: 1, ...patch });
  const searching = isActiveSearch(query.q);
  const attributeFilters = activeFilterCount(query);
  const filtered =
    searching ||
    query.inStock ||
    attributeFilters > 0 ||
    (!onCategoryPage && query.category !== null);
  const showFilters = hasFacets(facets) || attributeFilters > 0;
  const f = dict.filters;
  const filterProps = { locale, route, query, facets, copy: f };

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-col gap-5">
        <SearchBox
          key={query.q}
          locale={locale}
          action={action}
          variant="page"
          label={t.searchLabel}
          placeholder={t.searchPlaceholder}
          submitLabel={t.searchSubmit}
          copy={dict.search}
          initialQuery={query.q}
          carry={{
            category: onCategoryPage ? undefined : params.category,
            sort: params.sort,
            stock: params.stock,
            brand: params.brand,
            skin: params.skin,
            concern: params.concern,
            min: params.min,
            max: params.max,
            size: params.size,
          }}
        />
        {query.q && !searching ? (
          <p className="m-0 text-body-sm text-ink-muted">{t.shortQuery}</p>
        ) : null}

        {!onCategoryPage && categories.length > 0 ? (
          <nav aria-label={t.categoryLabel} className="-mx-1 overflow-x-auto px-1 pb-1">
            <ul className="m-0 flex w-max list-none gap-2 p-0">
              <li>
                <Link
                  href={href({ category: null })}
                  aria-current={query.category === null ? "page" : undefined}
                  className={cn(chip, query.category === null ? chipActive : chipIdle)}
                >
                  {t.allCategories}
                </Link>
              </li>
              {categories.map((category) => {
                const active = query.category === category.slug;
                // Without a search a category chip opens the category's own
                // (canonical, indexable) page; with one, it filters the results.
                const target = searching
                  ? href({ category: category.slug })
                  : shopPath(locale, { kind: "category", slug: category.slug });
                return (
                  <li key={category.slug}>
                    <Link
                      href={target}
                      aria-current={active ? "page" : undefined}
                      className={cn(chip, active ? chipActive : chipIdle)}
                    >
                      {category.name}
                      <span
                        className={cn(
                          "tabular-nums",
                          active ? "text-surface/70" : "text-ink-muted",
                        )}
                      >
                        {category.productCount}
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </nav>
        ) : null}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-4 border-y border-line py-3">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          {showFilters ? <CatalogFilterSheet {...filterProps} total={page.total} /> : null}
          <p className="m-0 text-label text-ink" aria-live="polite">
            {searching ? t.resultsFor(page.total, query.q) : t.results(page.total)}
          </p>
        </div>
        <AutoSubmitForm
          action={action}
          label={t.filtersLabel}
          className="flex flex-wrap items-center gap-x-5 gap-y-3"
        >
          <Carry
            values={{
              q: params.q,
              category: onCategoryPage ? undefined : params.category,
              brand: params.brand,
              skin: params.skin,
              concern: params.concern,
              min: params.min,
              max: params.max,
              size: params.size,
            }}
          />
          <label className="flex min-h-11 cursor-pointer items-center gap-2.5 text-[14px] font-semibold text-ink">
            <input
              type="checkbox"
              name="stock"
              value="1"
              defaultChecked={query.inStock}
              className="size-5 accent-gold-ink"
            />
            {t.inStock}
          </label>
          <label className="flex items-center gap-2.5 text-[14px] font-semibold text-ink">
            <span>{t.sortLabel}</span>
            <span className="relative">
              <select
                name="sort"
                defaultValue={query.sort}
                className="h-11 appearance-none rounded-md border-[1.5px] border-line bg-surface-raised pr-10 pl-3.5 text-[14px] font-semibold text-ink outline-none focus-visible:border-gold-ink"
              >
                {CATALOG_SORTS.map((sort) => (
                  <option key={sort} value={sort}>
                    {t.sorts[sort]}
                  </option>
                ))}
              </select>
              <Icon
                name="chevron-down"
                size={16}
                className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-ink-muted"
              />
            </span>
          </label>
          <noscript>
            <button type="submit" className={buttonStyles({ variant: "secondary", size: "sm" })}>
              {t.sortApply}
            </button>
          </noscript>
        </AutoSubmitForm>
      </div>

      {showFilters ? <AppliedFilters {...filterProps} /> : null}

      <div className={cn(showFilters && "nav:grid nav:grid-cols-[17rem_minmax(0,1fr)] nav:gap-10")}>
        {showFilters ? <CatalogFilterSidebar {...filterProps} /> : null}
        <div className="flex min-w-0 flex-col gap-8">
          {page.items.length === 0 ? (
            <EmptyState
              title={t.emptyTitle}
              body={
                attributeFilters > 0
                  ? f.emptyBody
                  : filtered
                    ? t.emptyBody
                    : onCategoryPage
                      ? t.emptyCategory
                      : t.emptyBody
              }
              action={
                filtered ? (
                  <Link
                    href={shopPath(locale, route)}
                    className={buttonStyles({ variant: "outline" })}
                  >
                    {t.resetFilters}
                  </Link>
                ) : null
              }
            />
          ) : (
            <ProductGrid
              products={page.items}
              locale={locale}
              dict={dict}
              priorityCount={query.page === 1 ? 4 : 0}
              withSidebar={showFilters}
              headingLevel="h2"
            />
          )}

          <Pagination
            page={page.page}
            pageCount={page.pageCount}
            pageSize={page.pageSize}
            sizes={page.total > CATALOG_PAGE_SIZES[0] ? [...CATALOG_PAGE_SIZES] : [page.pageSize]}
            hrefFor={(n, size) => href({ page: n, size: pageSizeOf(size) ?? query.size })}
            variant="shop"
            scrollToTop
            hideWhenSingle
            className="pt-6"
            labels={{
              nav: dict.catalog.paginationLabel,
              first: dict.catalog.firstPage,
              previous: dict.catalog.previous,
              next: dict.catalog.next,
              last: dict.catalog.lastPage,
              page: dict.catalog.pageLabel,
              pageOf: dict.catalog.pageOf,
              firstPageReason: dict.catalog.firstPageReason,
              lastPageReason: dict.catalog.lastPageReason,
              pageSize: dict.catalog.pageSize,
              rows: dict.catalog.perPage,
              goTo: dict.catalog.goTo,
              goToSubmit: dict.catalog.goToSubmit,
              goToInvalid: dict.catalog.goToInvalid,
            }}
          />
        </div>
      </div>
    </div>
  );
}
