/**
 * Storefront view models: what the public pages render, mapped from the
 * customer API in `src/data/api/customer/mappers.ts`. Strings are already in
 * the page's language (the API resolves i18n fields, contract §1.4); money is
 * integer so‘m; datetimes are ISO strings.
 */

import type { PaymentProvider } from "./order";
import type { PaymentLimits } from "./payment-limits";

export interface ShopCategoryRef {
  slug: string;
  name: string;
}

/**
 * One screen shape of a product photo (backend 0bcf0a5 "renditions"): a crop staff chose (or the
 * backend framed) as WebP copies. Every URL passed the media-host check of the original.
 */
export interface ShopRendition {
  /** Full size (long side ≤ 2000 px): the product page's main slides. */
  url: string;
  /** 1000 px: cards and rails. */
  medium: string;
  /** 400 px: thumbnails and cart lines. */
  thumb: string;
}

/**
 * The screen shapes of a photo: a 4:5 `portrait` (product cards, product page, cart) and a 1:1
 * `square` (home rails, the feed, thumbnails). Each is `null` until staff set it (or from an
 * older API): the surface then shows the photo itself, as before.
 */
export interface ShopRenditions {
  portrait: ShopRendition | null;
  square: ShopRendition | null;
}

export const NO_RENDITIONS: ShopRenditions = { portrait: null, square: null };

export interface ShopProductCard {
  id: number;
  /** URL segment: the slug when the API sends one, else the id (pre-B-W1 APIs). */
  segment: string;
  /** Whether `segment` is a real slug (an id URL is canonical only until slugs exist). */
  hasSlug: boolean;
  name: string;
  volume: string;
  price: number;
  promo: boolean;
  category: ShopCategoryRef | null;
  /** Main image `next/image` may optimise (allowed media host), else `null`. */
  image: string | null;
  /** Its 400 px variant (small slots); the original when the API sends none. */
  imageThumb: string | null;
  /** Its 1000 px variant (cards and grids); the original when the API sends none. */
  imageMedium: string | null;
  /** Main image as the API sent it (absolute http(s)), for Open Graph / JSON-LD. */
  imageUrl: string | null;
  /** The main image's screen shapes (`main_image_renditions`). */
  renditions: ShopRenditions;
  available: number;
  inStock: boolean;
  brand: string | null;
  /** The brand slug (the catalog `?brand=` value), when the API sends one. */
  brandSlug?: string | null;
  /** The store's stock-keeping code, when the API sends one. */
  sku: string | null;
  /** Language the texts are in (`uz` when a ru/en page fell back); `null` from an older API. */
  contentLanguage: ContentLanguage | null;
  /** The price before a promotion (always above `price`), when the API sends one. */
  oldPrice: number | null;
  updatedAt: string | null;
}

export interface ShopProduct extends ShopProductCard {
  /** One or two sentences under the title; empty when not written. */
  shortDescription: string;
  description: string;
  ingredients: string;
  usage: string;
  /** Gallery in position order: optimisable URL (or `null`), the raw URL and the photo's alt text
   * in the page language (empty: the page falls back to the product name). */
  images: ReadonlyArray<{
    id: number;
    image: string | null;
    url: string;
    thumb: string | null;
    alt: string;
    renditions: ShopRenditions;
  }>;
  /** `min(available, per-line cap)`; 0 = cannot be added (§2.3). */
  maxQuantity: number;
  seoTitle: string | null;
  seoDescription: string | null;
}

/** The language an entity's texts came in (customer API `content_language`). */
export type ContentLanguage = "uz" | "ru" | "en";

export interface ShopCategory {
  slug: string;
  name: string;
  image: string | null;
  /** The 1000 px variant for the category card; the original when the API sends none. */
  imageMedium: string | null;
  imageUrl: string | null;
  productCount: number;
  description: string | null;
  seoTitle: string | null;
  seoDescription: string | null;
  /** Language of the name and texts (`uz` when a ru/en page fell back); `null` from an older API. */
  contentLanguage: ContentLanguage | null;
  updatedAt: string | null;
}

export type ShopBannerLink =
  | { kind: "product"; productId: number }
  | { kind: "category"; slug: string }
  | { kind: "url"; url: string }
  | { kind: "none" };

export interface ShopBanner {
  id: number;
  title: string;
  image: string | null;
  width: number;
  height: number;
  link: ShopBannerLink;
}

export interface ShopSpecialistService {
  id: number;
  name: string;
  shortName: string;
  durationMin: number;
  price: number;
}

export interface ShopLocation {
  id: number;
  directions: string;
  name: string;
  address: string;
  phone: string | null;
  latitude: number | null;
  longitude: number | null;
}

export type ShopSpecialistRole = "dermatologist" | "cosmetologist";

export interface ShopSpecialist {
  id: number;
  segment: string;
  hasSlug: boolean;
  name: string;
  role: ShopSpecialistRole;
  roleLabel: string;
  photo: string | null;
  /** The 400 px variant (cards, portraits, booking rows); the original when the API sends none. */
  photoThumb: string | null;
  photoUrl: string | null;
  bio: string;
  qualifications: string;
  experienceYears: number | null;
  locations: ReadonlyArray<ShopLocation>;
  services: ReadonlyArray<ShopSpecialistService>;
  /** Language of `bio`/`qualifications` (`uz` on a fallback); `null` from an older API. */
  contentLanguage: ContentLanguage | null;
  updatedAt: string | null;
}

export function specialistLocations(specialists: ReadonlyArray<ShopSpecialist>): ShopLocation[] {
  return [
    ...new Map(
      specialists.flatMap((specialist) =>
        specialist.locations.map((location) => [location.id, location] as const),
      ),
    ).values(),
  ];
}

export interface ShopService {
  id: number;
  name: string;
  shortName: string;
  description: string;
  category: "dermatology" | "cosmetology";
  categoryLabel: string;
  durationMin: number;
  priceFrom: number;
  priceTo: number;
  specialistIds: ReadonlyArray<number>;
}

export interface ShopSettings {
  supportPhone: string | null;
  storePhone: string | null;
  cosmetologistPhone: string | null;
  telegramUrl: string | null;
  instagramUrl: string | null;
  websiteUrl: string | null;
  pickupAddress: string;
  terms: string;
  privacyPolicy: string;
  bookingPolicy: string;
  termsVersion: string | null;
  termsUpdatedAt: string | null;
  onlineSalesEnabled: boolean;
  /** BTS only (released clients): Yandex delivery is announced by `deliveryProviders`. */
  fulfilmentMethods: ReadonlyArray<"delivery" | "pickup">;
  /** Home-delivery carriers that can take an order now, in preference order (`settings/public` `delivery`). */
  deliveryProviders: ReadonlyArray<"yandex" | "bts">;
  paymentProviders: ReadonlyArray<PaymentProvider>;
  /** Per-charge ranges (so‘m) of the providers that have one; `{}` when the API has none. */
  paymentLimits: PaymentLimits;
  storeUrls: { ios: string | null; android: string | null };
}

export interface ShopPage<T> {
  items: T[];
  total: number;
  page: number;
  pageCount: number;
  pageSize: number;
}

/** A product in the search dropdown (`catalog/suggest/`): just enough to draw and open it. */
export interface SuggestedProduct {
  id: number;
  /** URL segment (the slug, else the id). */
  segment: string;
  name: string;
  price: number;
  /** 400 px photo `next/image` may optimise, else `null`. */
  thumb: string | null;
  /** Units a customer can buy now; 0 = sold out. */
  available: number;
}

export interface SuggestedName {
  slug: string;
  name: string;
}

/** Search-as-you-type answer: the products, categories and brands matching a term. */
export interface CatalogSuggestions {
  products: SuggestedProduct[];
  categories: SuggestedName[];
  brands: SuggestedName[];
}

export const EMPTY_SUGGESTIONS: CatalogSuggestions = { products: [], categories: [], brands: [] };

/** One choice of a catalog filter with the number of products it would show. */
export interface FacetValue {
  slug: string;
  name: string;
  count: number;
}

/** The filter choices of a catalog view (`catalog/facets/`). `price` is `null` when no product matches. */
export interface CatalogFacets {
  brands: FacetValue[];
  skinTypes: FacetValue[];
  concerns: FacetValue[];
  price: { min: number; max: number } | null;
}

export const EMPTY_FACETS: CatalogFacets = { brands: [], skinTypes: [], concerns: [], price: null };

/** Low-stock threshold for the "only N left" note (presentation only). */
export const LOW_STOCK_THRESHOLD = 5;

export type StockState = "in_stock" | "low" | "out_of_stock";

export function stockState(available: number, inStock: boolean): StockState {
  if (!inStock || available <= 0) return "out_of_stock";
  return available <= LOW_STOCK_THRESHOLD ? "low" : "in_stock";
}
