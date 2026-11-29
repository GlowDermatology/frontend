import type { HeroSlide } from "@/domain/hero";
import { cn } from "@/lib/cn";
import { formatPrice } from "@/lib/format";
import type { Locale } from "@/lib/i18n/locales";

import { homeCopy } from "../../copy/home";
import { cashbackLabel, stockLine, type CashbackRates } from "../live-card";
import type { HeroSlidePrice } from "./hero-slide";

/** The price block of a slide, from the product as the storefront reads it. */
export function slidePrice(
  slide: HeroSlide,
  locale: Locale,
  onlineSalesEnabled: boolean,
  cashback: CashbackRates,
): HeroSlidePrice {
  const copy = homeCopy[locale];
  const { product } = slide;
  const earn = cashbackLabel(product.price, product.promo, cashback, locale);
  const line = stockLine(product, locale);
  return {
    price: formatPrice(product.price, locale),
    old: product.oldPrice
      ? { text: formatPrice(product.oldPrice, locale), label: copy.card.oldPrice }
      : null,
    notes: [
      earn,
      onlineSalesEnabled ? (
        <span key="stock" className="inline-flex items-center gap-2">
          <span aria-hidden="true" className={cn("size-1.5 rounded-full", line.dot)} />
          {line.text}
        </span>
      ) : (
        copy.stage.askInStore
      ),
    ].filter(Boolean),
  };
}
