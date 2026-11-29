import Link from "next/link";

import { Icon } from "@/components/ui/icon";
import type { HeroSlide } from "@/domain/hero";
import { stockState } from "@/domain/shop";
import type { Locale } from "@/lib/i18n/locales";

import { AddToCart } from "../../components/add-to-cart";
import { homeCopy } from "../../copy/home";
import { shopPath } from "../../routing/routes";
import type { CashbackRates } from "../live-card";
import { HeroCarousel } from "./hero-carousel";
import { HeroSlideView } from "./hero-slide";
import { slidePrice } from "./slide-price";

/**
 * The landing's hero carousel: the slides rendered on the server (price, stock and cashback read from
 * each product as it is now) inside the client carousel that shows one at a time.
 */

const pad = (value: number) => String(value).padStart(2, "0");

export function HeroShowcase({
  locale,
  slides,
  onlineSalesEnabled,
  cashback,
}: {
  locale: Locale;
  slides: ReadonlyArray<HeroSlide>;
  onlineSalesEnabled: boolean;
  cashback: CashbackRates;
}) {
  const copy = homeCopy[locale];
  const count = slides.length;
  if (count === 0) return null;
  return (
    <HeroCarousel
      tones={slides.map((slide) => slide.tone)}
      labels={{
        label: copy.stage.label,
        previous: copy.stage.previous,
        next: copy.stage.next,
        pause: copy.stage.pause,
        play: copy.stage.play,
        slides: slides.map((_, index) => copy.stage.frame(index + 1, count)),
        goTo: slides.map((_, index) => copy.stage.goTo(index + 1, count)),
        counters: slides.map((_, index) => copy.stage.counter(pad(index + 1), pad(count))),
      }}
    >
      {slides.map((slide, index) => {
        const { product } = slide;
        const path = shopPath(locale, { kind: "product", slug: product.segment });
        const buyable =
          onlineSalesEnabled && stockState(product.available, product.inStock) !== "out_of_stock";
        return (
          <HeroSlideView
            key={slide.key}
            slide={slide}
            index={index}
            href={path}
            price={slidePrice(slide, locale, onlineSalesEnabled, cashback)}
            actions={
              <>
                {buyable ? (
                  <div className="gd-hero-cart">
                    <AddToCart
                      compact
                      locale={locale}
                      productId={product.id}
                      productPath={path}
                      state="available"
                      labels={{
                        add: copy.card.addShort,
                        soldOut: copy.card.soldOut,
                        salesOff: copy.card.salesOff,
                      }}
                    />
                  </div>
                ) : null}
                <Link
                  href={path}
                  data-primary={buyable ? undefined : ""}
                  className="gd-hero-details"
                >
                  {copy.card.details}
                  {buyable ? null : <Icon name="arrow-right" size={16} />}
                </Link>
              </>
            }
          />
        );
      })}
    </HeroCarousel>
  );
}

export function HeroShowcaseSkeleton() {
  return (
    <div aria-hidden="true" className="min-w-0">
      <div className="gd-hero-slide rounded-lg">
        <div className="gd-hero-media" />
      </div>
      {/* The dots' row, so the page does not jump when the slides arrive. */}
      <div className="mt-3 h-9 nav:h-6" />
    </div>
  );
}
