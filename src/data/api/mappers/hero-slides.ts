import {
  clampOverlay,
  isHeroBenefitIcon,
  isHeroLayout,
  isHeroTone,
  type HeroImage,
} from "@/domain/hero";
import {
  HERO_SLIDE_ISSUES,
  HERO_SLIDE_STATUSES,
  type AdminHeroContent,
  type AdminHeroSlide,
  type HeroSlideIssue,
  type HeroSlidePatch,
  type HeroSlideStatus,
  type HeroTexts,
} from "@/domain/hero-admin";

import { mapProductCard, optimizable } from "../customer/mappers";
import type { ApiHeroContent, ApiHeroSlide, ApiHeroSlidePatch } from "../types";
import { idString } from "./common";

/**
 * The hero slides API (admin contract §2.22) → the domain. A picture is kept only when `next/image` may
 * load it (its host is one of `GLOWDERMA_MEDIA_HOSTS`) and its size is known, exactly as the storefront
 * keeps it, so the panel never draws a frame the website would not. An unknown layout or tone falls back
 * to the default look, an unknown icon drops its benefit, an unknown status drops the slide (a newer
 * backend's state this build cannot act on).
 */

export type { HeroSlidePatch as HeroSlideChanges };

function texts(value: unknown): HeroTexts {
  const leaf = (key: string) => {
    const text = (value as Record<string, unknown> | null | undefined)?.[key];
    return typeof text === "string" ? text : "";
  };
  return { uz: leaf("uz"), ru: leaf("ru"), en: leaf("en") };
}

function picture(
  url: unknown,
  width: unknown,
  height: unknown,
  mediaHosts: ReadonlyArray<string>,
): HeroImage | null {
  const src = optimizable(url, mediaHosts);
  const sized = typeof width === "number" && typeof height === "number" && width > 0 && height > 0;
  return src && sized ? { src, width: Math.trunc(width), height: Math.trunc(height) } : null;
}

function mapContent(api: ApiHeroContent, mediaHosts: ReadonlyArray<string>): AdminHeroContent {
  return {
    image: picture(api.image_url, api.image_width, api.image_height, mediaHosts),
    imageMobile: picture(
      api.image_mobile_url,
      api.image_mobile_width,
      api.image_mobile_height,
      mediaHosts,
    ),
    layout: isHeroLayout(api.layout) ? api.layout : "editorial_left",
    tone: isHeroTone(api.tone) ? api.tone : "espresso",
    overlay: clampOverlay(Number(api.overlay)),
    headline: texts(api.headline),
    subtitle: texts(api.subtitle),
    badge: texts(api.badge),
    benefits: (Array.isArray(api.benefits) ? api.benefits : []).flatMap((benefit) =>
      benefit && isHeroBenefitIcon(benefit.icon)
        ? [{ icon: benefit.icon, text: texts(benefit.text) }]
        : [],
    ),
  };
}

function statusOf(value: unknown): HeroSlideStatus | null {
  return (HERO_SLIDE_STATUSES as ReadonlyArray<unknown>).includes(value)
    ? (value as HeroSlideStatus)
    : null;
}

function issueOf(value: unknown): HeroSlideIssue | null {
  return (HERO_SLIDE_ISSUES as ReadonlyArray<unknown>).includes(value)
    ? (value as HeroSlideIssue)
    : null;
}

export function mapHeroSlide(
  api: ApiHeroSlide,
  mediaHosts: ReadonlyArray<string>,
): AdminHeroSlide | null {
  const status = statusOf(api.status);
  if (!status) return null;
  const { product } = api;
  let card: AdminHeroSlide["product"]["card"] = null;
  if (product.card) {
    try {
      card = mapProductCard(product.card, mediaHosts);
    } catch {
      card = null; // a card this build cannot read: the preview draws the stand-in
    }
  }
  return {
    id: idString(api.id),
    status,
    position: api.position,
    startsAt: api.starts_at ?? null,
    endsAt: api.ends_at ?? null,
    publishedAt: api.published_at ?? null,
    updatedAt: api.updated_at,
    createdBy: api.created_by || null,
    updatedBy: api.updated_by || null,
    product: {
      id: idString(product.id),
      name: product.name,
      price: Math.max(0, Math.trunc(Number(product.price) || 0)),
      imageUrl: optimizable(product.image_url, mediaHosts),
      visible: Boolean(product.visible),
      card,
    },
    draft: mapContent(api.draft, mediaHosts),
    live: api.live ? mapContent(api.live, mediaHosts) : null,
    hasChanges: Boolean(api.has_changes),
    showing: Boolean(api.showing),
    issue: issueOf(api.issue),
  };
}

/** A save's changes → the `PATCH hero-slides/{id}/` body (may be empty). */
export function heroSlidePatchBody(patch: HeroSlidePatch): ApiHeroSlidePatch {
  const body: ApiHeroSlidePatch = {};
  if (patch.layout !== undefined) body.layout = patch.layout;
  if (patch.tone !== undefined) body.tone = patch.tone;
  if (patch.overlay !== undefined) body.overlay = patch.overlay;
  if (patch.headline) body.headline = patch.headline;
  if (patch.subtitle) body.subtitle = patch.subtitle;
  if (patch.badge) body.badge = patch.badge;
  if (patch.benefits) {
    body.benefits = patch.benefits.map((benefit) => ({ icon: benefit.icon, text: benefit.text }));
  }
  if (patch.productId !== undefined) body.product_id = Number(patch.productId);
  if (patch.startsAt !== undefined) body.starts_at = patch.startsAt;
  if (patch.endsAt !== undefined) body.ends_at = patch.endsAt;
  return body;
}
