import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import { buttonStyles } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { getSettings } from "@/data/shop/catalog";
import { privateRead } from "@/data/shop/private";
import { readWishlistPage } from "@/data/shop/wishlist";
import type { Locale } from "@/lib/i18n/locales";

import { AccountShell, BodySkeleton, Pager, privateMetadata } from "../../account/account-shell";
import { AddToCart, type AddToCartState } from "../../components/add-to-cart";
import { EmptyState } from "../../components/empty-state";
import { PRODUCT_GRID_SIZES, ProductCard } from "../../components/product-card";
import { getShopDictionary } from "../../content";
import { wishlistCopy } from "../../copy/wishlist";
import { shopHref, shopPath } from "../../routing/routes";
import { WishlistRemove } from "../../wishlist/wishlist-remove";
import { settle } from "../settle";
import { pageNumber, privateGate, type LocaleInput, type SearchParams } from "./shared";

/** `/saqlanganlar` and `/{ru,en}/wishlist`: the saved products (private). */

export async function wishlistMetadata(localeInput: LocaleInput): Promise<Metadata> {
  const locale = await localeInput;
  const copy = wishlistCopy[locale];
  return privateMetadata(locale, { kind: "wishlist" }, copy.title, copy.metaDescription);
}

function hrefFor(locale: Locale, page: number) {
  return shopHref(locale, { kind: "wishlist" }, { page: page > 1 ? page : undefined });
}

async function WishlistBody({
  locale,
  searchParams,
}: {
  locale: Locale;
  searchParams: SearchParams;
}) {
  const requested = pageNumber((await searchParams).page);
  const next = hrefFor(locale, requested);
  await privateGate(locale, next);
  const copy = wishlistCopy[locale];
  const dict = getShopDictionary(locale);
  const [page, settings] = await Promise.all([
    privateRead(next, () => readWishlistPage(locale, requested)),
    settle(getSettings(locale), null, "settings"),
  ]);
  // The last card of the last page was removed: go back one page.
  if (page.items.length === 0 && requested > 1) redirect(hrefFor(locale, requested - 1));

  if (page.items.length === 0) {
    return (
      <EmptyState
        title={copy.empty.title}
        body={copy.empty.body}
        action={
          <Link
            href={shopPath(locale, { kind: "catalog" })}
            className={buttonStyles({ size: "lg", lift: true })}
          >
            {copy.empty.cta}
            <Icon name="arrow-right" size={18} />
          </Link>
        }
      />
    );
  }

  const salesOff = settings !== null && !settings.onlineSalesEnabled;
  return (
    <>
      <p className="m-0 text-body-sm text-ink-muted tabular-nums">{copy.count(page.total)}</p>
      <ul
        aria-label={copy.listLabel}
        className="m-0 grid list-none grid-cols-2 gap-x-[clamp(12px,2vw,24px)] gap-y-[clamp(28px,3vw,44px)] p-0 sm:grid-cols-3"
      >
        {page.items.map((product) => {
          const state: AddToCartState = salesOff
            ? "sales_off"
            : product.inStock && product.available > 0
              ? "available"
              : "sold_out";
          return (
            <li key={product.id} className="flex flex-col gap-3">
              <ProductCard
                product={product}
                locale={locale}
                dict={dict}
                hideHeart
                sizes={PRODUCT_GRID_SIZES}
              />
              <AddToCart
                locale={locale}
                productId={product.id}
                productPath={shopPath(locale, { kind: "product", slug: product.segment })}
                state={state}
                compact
                labels={{
                  add: dict.product.addToCart,
                  soldOut: state === "sales_off" ? dict.product.addToCart : dict.product.soldOut,
                  salesOff: dict.product.salesOff,
                }}
              />
              <WishlistRemove locale={locale} productId={product.id} name={product.name} />
            </li>
          );
        })}
      </ul>
      <Pager
        locale={locale}
        page={page.page}
        pageCount={page.pageCount}
        hrefFor={(n) => hrefFor(locale, n)}
      />
    </>
  );
}

export async function WishlistPage({
  locale: localeInput,
  searchParams,
}: {
  locale: LocaleInput;
  searchParams: SearchParams;
}) {
  const locale = await localeInput;
  const copy = wishlistCopy[locale];
  return (
    <AccountShell locale={locale} section="wishlist" title={copy.title} lead={copy.lead}>
      <Suspense fallback={<BodySkeleton />}>
        <WishlistBody locale={locale} searchParams={searchParams} />
      </Suspense>
    </AccountShell>
  );
}
