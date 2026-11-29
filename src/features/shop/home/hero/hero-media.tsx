"use client";

import Image, { getImageProps } from "next/image";

import type { HeroImage } from "@/domain/hero";

import { useHeroMedia } from "./hero-carousel";

/**
 * A slide's picture. It is client code only so that a slide the carousel has not shown yet does not
 * download its pictures (`useHeroMedia`); the first slide's picture is in the server's HTML and is fetched
 * first (it is the page's largest paint).
 *
 * - A promotional picture: the 5:4 `desktop` fills the frame; below 600 px the 4:5 `mobile` replaces it
 *   (`<picture>`), or the 5:4 one is cropped around its product (`data-crop`, the CSS knows the side).
 * - No promotional picture: the product's own `photo` filling a 4:5 frame, over a blurred copy of itself.
 */

export interface HeroPhoto {
  src: string;
  /** A small copy, blurred into the backdrop behind the photo; `null` = the champagne backdrop alone. */
  ambient: string | null;
}

// From 100rem the page column grows with the window (`--container-page`), and the frame with it.
const FRAME_SIZES = "(min-width: 100rem) 46vw, (min-width: 72rem) 720px, 100vw";
const PHOTO_SIZES =
  "(min-width: 100rem) 30vw, (min-width: 72rem) 460px, (min-width: 37.5rem) 56vw, 100vw";

export function HeroMedia({
  index,
  alt,
  desktop,
  mobile,
  photo,
}: {
  index: number;
  alt: string;
  desktop: HeroImage | null;
  mobile: HeroImage | null;
  photo: HeroPhoto | null;
}) {
  const ready = useHeroMedia(index);
  if (!ready) return null;
  const first = index === 0;
  const loading = first ? ("eager" as const) : ("lazy" as const);

  if (desktop) {
    const wide = getImageProps({
      src: desktop.src,
      alt,
      width: desktop.width,
      height: desktop.height,
      sizes: FRAME_SIZES,
      loading,
      fetchPriority: first ? "high" : undefined,
    }).props;
    const tall = mobile
      ? getImageProps({
          src: mobile.src,
          alt: "",
          width: mobile.width,
          height: mobile.height,
          sizes: "100vw",
        }).props
      : null;
    return (
      <picture className="gd-hero-picture" data-crop={tall ? undefined : ""}>
        {tall ? (
          <source
            media="(max-width: 599.98px)"
            srcSet={tall.srcSet}
            sizes={tall.sizes}
            width={tall.width}
            height={tall.height}
          />
        ) : null}
        <img {...wide} alt={alt} />
      </picture>
    );
  }

  if (!photo) return null;
  return (
    <>
      {photo.ambient ? (
        <Image
          src={photo.ambient}
          alt=""
          aria-hidden="true"
          width={96}
          height={120}
          sizes="96px"
          loading={loading}
          className="gd-hero-ambient"
        />
      ) : null}
      <span className="gd-hero-photo">
        <Image
          src={photo.src}
          alt={alt}
          fill
          sizes={PHOTO_SIZES}
          preload={first}
          className="object-cover"
        />
      </span>
    </>
  );
}
