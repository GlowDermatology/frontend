import type { Route } from "next";
import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";

import { ProductArt, type ProductArtKind } from "@/components/brand/product-art";
import { clampOverlay, type HeroSlide } from "@/domain/hero";
import { cn } from "@/lib/cn";

import { BenefitIcon } from "./benefit-icon";
import { HeroMedia, type HeroPhoto } from "./hero-media";

/**
 * One hero slide: the picture, the veil and the content (globals.css `.gd-hero-*` lays them out per
 * layout, tone and screen). The storefront and the admin preview both render this component, so a slide
 * looks the same in both; they differ only in what they pass as `price` and `actions`.
 */

const ART: ReadonlyArray<ProductArtKind> = ["dropper", "tube", "jar", "pump", "toner"];

export interface HeroSlidePrice {
  /** "265 000 so‘m" */
  price: string;
  /** The price before a promotion, with its label for screen readers; `null` = none. */
  old: { text: string; label: string } | null;
  /** The quiet lines under the price: cashback, stock. */
  notes: ReadonlyArray<ReactNode>;
}

/**
 * The product's own photo for a slide without a promotional picture: the 4:5 rendition staff framed, or
 * the photo as uploaded. Either fills the 4:5 frame (a photo of another shape loses its sides, never its
 * height), so no slide shows a small picture in an empty box.
 */
export function productPhoto(product: HeroSlide["product"]): HeroPhoto | null {
  const portrait = product.renditions.portrait;
  if (portrait) return { src: portrait.url, ambient: portrait.thumb };
  const src = product.imageMedium ?? product.image;
  return src ? { src, ambient: product.imageThumb ?? null } : null;
}

export function HeroSlideView({
  slide,
  index,
  href,
  price,
  actions,
  className,
}: {
  slide: HeroSlide;
  /** Its place in the carousel (the first slide's picture is fetched first). */
  index: number;
  /** The product's page; `null` renders the headline as plain text (the admin preview). */
  href: Route | null;
  price: HeroSlidePrice;
  actions: ReactNode;
  className?: string;
}) {
  const { product } = slide;
  const photo = slide.desktop ? null : productPhoto(product);
  const alt = [slide.brand, slide.headline].filter(Boolean).join(" ");
  return (
    <article
      data-hero-slide=""
      data-layout={slide.layout}
      data-tone={slide.tone}
      data-media={slide.desktop ? "picture" : "product"}
      style={{ "--gd-hero-overlay": clampOverlay(slide.overlay) / 100 } as CSSProperties}
      className={cn("gd-hero-slide", className)}
    >
      <div className="gd-hero-media">
        {slide.desktop || photo ? (
          <HeroMedia
            index={index}
            alt={alt}
            desktop={slide.desktop}
            mobile={slide.mobile}
            photo={photo}
          />
        ) : (
          <span className="gd-hero-photo flex items-center justify-center">
            <ProductArt kind={ART[product.id % ART.length] ?? "jar"} width={190} />
          </span>
        )}
      </div>
      <span aria-hidden="true" className="gd-hero-veil" />
      {slide.badge ? <span className="gd-hero-badge">{slide.badge}</span> : null}
      <div className="gd-hero-content">
        <div className="gd-hero-copy">
          {slide.brand ? <span className="gd-hero-brand">{slide.brand}</span> : null}
          <h2 className="gd-hero-headline">
            {href ? <Link href={href}>{slide.headline}</Link> : slide.headline}
          </h2>
          {slide.subtitle ? <p className="gd-hero-subtitle">{slide.subtitle}</p> : null}
          {slide.benefits.length ? (
            <ul className="gd-hero-benefits">
              {slide.benefits.map((benefit) => (
                <li key={`${benefit.icon}:${benefit.text}`}>
                  <span className="gd-hero-benefit-icon">
                    <BenefitIcon name={benefit.icon} />
                  </span>
                  <span>{benefit.text}</span>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
        <div className="gd-hero-buy">
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <span className="gd-hero-price">{price.price}</span>
            {price.old ? (
              <s className="gd-hero-old-price">
                <span className="sr-only">{price.old.label} </span>
                {price.old.text}
              </s>
            ) : null}
          </div>
          {price.notes.map((note, position) => (
            <span key={position} className="gd-hero-note">
              {note}
            </span>
          ))}
          <div className="gd-hero-actions">{actions}</div>
        </div>
      </div>
    </article>
  );
}
