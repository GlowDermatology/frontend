import { describe, expect, it } from "vitest";

import { parseRevalidationRequest, tagsForEntity } from "@/data/shop/tags";

import { buildCustomerHeaders, sanitizeUserAgent } from "./client";
import {
  mapBanner,
  mapCategory,
  mapFacets,
  mapProduct,
  mapProductCard,
  mapService,
  mapSettings,
  mapSpecialist,
  mapSuggestions,
  segmentOf,
} from "./mappers";
import type {
  ApiCustomerBanner,
  ApiCustomerProductCard,
  ApiCustomerProductDetail,
  ApiCustomerSuggest,
  ApiPublicSettings,
  ApiSpecialist,
} from "./types";

const HOSTS = ["media.glowderma.uz"];

describe("buildCustomerHeaders", () => {
  it("sends the secret, the language and nothing personal for public reads", () => {
    const headers = buildCustomerHeaders({ secret: "s3cret", locale: "ru" });
    expect(Object.fromEntries(headers.entries())).toEqual({
      accept: "application/json",
      "accept-language": "ru",
      "x-gd-internal-secret": "s3cret",
    });
  });

  it("forwards the visitor and the device for request-bound calls", () => {
    const headers = buildCustomerHeaders({
      secret: "s",
      locale: "uz",
      clientIp: "203.0.113.7",
      userAgent: "Mozilla/5.0 (Windows NT 10.0) Chrome/130",
      device: { id: "web_abcdefghijklmnopqrstuv", key: "k".repeat(43) },
      accessToken: "jwt",
      idempotencyKey: "0d7f4b0c-5a5e-4f0e-9a43-6c1e9b2f8a11",
      json: true,
    });
    expect(headers.get("x-gd-client-ip")).toBe("203.0.113.7");
    expect(headers.get("x-gd-client-ua")).toBe("Mozilla/5.0 (Windows NT 10.0) Chrome/130");
    expect(headers.get("x-gd-platform")).toBe("web");
    expect(headers.get("x-gd-device-id")).toBe("web_abcdefghijklmnopqrstuv");
    expect(headers.get("x-gd-device-key")).toBe("k".repeat(43));
    expect(headers.get("authorization")).toBe("Bearer jwt");
    expect(headers.get("idempotency-key")).toBe("0d7f4b0c-5a5e-4f0e-9a43-6c1e9b2f8a11");
    expect(headers.get("content-type")).toBe("application/json");
  });

  it("drops a malformed device id or key instead of sending it", () => {
    const headers = buildCustomerHeaders({
      secret: "s",
      locale: "uz",
      device: { id: "bad id", key: "short" },
    });
    expect(headers.has("x-gd-platform")).toBe(false);
    expect(headers.has("x-gd-device-id")).toBe(false);
    const keyless = buildCustomerHeaders({
      secret: "s",
      locale: "uz",
      device: { id: "web_abcdefghijklmnopqrstuv", key: "short" },
    });
    expect(keyless.get("x-gd-device-id")).toBe("web_abcdefghijklmnopqrstuv");
    expect(keyless.has("x-gd-device-key")).toBe(false);
  });

  it("sanitizes and bounds the forwarded user agent", () => {
    expect(sanitizeUserAgent("A\nB\u0000C")).toBe("ABC");
    expect(sanitizeUserAgent("x".repeat(2000))).toHaveLength(512);
    expect(sanitizeUserAgent("")).toBeUndefined();
    expect(sanitizeUserAgent(null)).toBeUndefined();
  });
});

const card: ApiCustomerProductCard = {
  id: 1,
  content_language: "uz",
  sku: " 4780012345678 ",
  name: " Gialuron kislotali serum ",
  volume: "30 ml",
  price: 185000,
  promo: false,
  category: { slug: "serums", name: "Serumlar" },
  brand: null,
  main_image_url: "https://media.glowderma.uz/products/1/a.webp",
  main_image_thumbnail_url: "https://media.glowderma.uz/products/1/a_400.webp",
  main_image_medium_url: "https://media.glowderma.uz/products/1/a_1000.webp",
  main_image_renditions: { portrait: null, square: null },
  available: 12,
  stock_status: "in_stock",
  in_cart_quantity: 0,
};

describe("mapProductCard", () => {
  it("keeps an old price only when it is above the current one", () => {
    expect(mapProductCard({ ...card, promo: true, old_price: 220000 }, HOSTS).oldPrice).toBe(
      220000,
    );
    expect(mapProductCard({ ...card, old_price: 100 }, HOSTS).oldPrice).toBeNull();
    expect(mapProductCard(card, HOSTS).oldPrice).toBeNull();
  });

  it("maps an M2 card (no slug yet): the id is the URL segment", () => {
    expect(mapProductCard(card, HOSTS)).toEqual({
      id: 1,
      segment: "1",
      hasSlug: false,
      name: "Gialuron kislotali serum",
      volume: "30 ml",
      price: 185000,
      promo: false,
      category: { slug: "serums", name: "Serumlar" },
      image: "https://media.glowderma.uz/products/1/a.webp",
      imageThumb: "https://media.glowderma.uz/products/1/a_400.webp",
      imageMedium: "https://media.glowderma.uz/products/1/a_1000.webp",
      imageUrl: "https://media.glowderma.uz/products/1/a.webp",
      renditions: { portrait: null, square: null },
      available: 12,
      inStock: true,
      brand: null,
      brandSlug: null,
      sku: "4780012345678",
      oldPrice: null,
      contentLanguage: "uz",
      updatedAt: null,
    });
  });

  it("uses B-W1's slug and updated_at when present", () => {
    const mapped = mapProductCard(
      { ...card, slug: "gialuron-serum", updated_at: "2026-10-20T10:00:00+05:00" },
      HOSTS,
    );
    expect(mapped.segment).toBe("gialuron-serum");
    expect(mapped.hasSlug).toBe(true);
    expect(mapped.updatedAt).toBe("2026-10-20T10:00:00+05:00");
  });

  it("keeps an image from another host for metadata but not for next/image", () => {
    const mapped = mapProductCard(
      { ...card, main_image_url: "https://cdn.other.uz/a.webp" },
      HOSTS,
    );
    expect(mapped.image).toBeNull();
    expect(mapped.imageUrl).toBe("https://cdn.other.uz/a.webp");
    expect(
      mapProductCard({ ...card, main_image_url: "javascript:alert(1)" }, HOSTS).imageUrl,
    ).toBeNull();
  });

  it("is out of stock when the status says so or nothing is available", () => {
    expect(mapProductCard({ ...card, stock_status: "out_of_stock" }, HOSTS).inStock).toBe(false);
    expect(mapProductCard({ ...card, available: 0 }, HOSTS).inStock).toBe(false);
  });
});

describe("segmentOf", () => {
  it("accepts kebab-case slugs only, never a purely numeric one", () => {
    expect(segmentOf("spf-50-krem", 4)).toEqual({ segment: "spf-50-krem", hasSlug: true });
    expect(segmentOf("123", 4)).toEqual({ segment: "4", hasSlug: false });
    expect(segmentOf("Bad Slug", 4)).toEqual({ segment: "4", hasSlug: false });
    expect(segmentOf("", 4)).toEqual({ segment: "4", hasSlug: false });
    expect(segmentOf(null, 4)).toEqual({ segment: "4", hasSlug: false });
  });
});

describe("mapProduct", () => {
  it("orders the gallery and reads the optional SEO fields", () => {
    const detail: ApiCustomerProductDetail = {
      ...card,
      short_description: " Yengil namlovchi serum. ",
      description: "Namlik",
      ingredients: "",
      usage: " Kuniga 2 marta ",
      images: [
        {
          id: 9,
          url: "https://media.glowderma.uz/b.webp",
          thumbnail_url: "https://media.glowderma.uz/b_400.webp",
          medium_url: "https://media.glowderma.uz/b_1000.webp",
          position: 1,
          alt: "",
          renditions: { portrait: null, square: null },
        },
        {
          id: 8,
          url: "https://media.glowderma.uz/a.webp",
          thumbnail_url: "https://media.glowderma.uz/a_400.webp",
          medium_url: "https://media.glowderma.uz/a_1000.webp",
          position: 0,
          alt: "Sarum flakoni",
          renditions: { portrait: null, square: null },
        },
        {
          id: 7,
          url: "not a url",
          thumbnail_url: "not a url",
          medium_url: "not a url",
          position: 2,
          alt: "",
          renditions: { portrait: null, square: null },
        },
      ],
      max_quantity: 10,
      seo_title: "  ",
      seo_description: "Eng yaxshi serum",
    };
    const mapped = mapProduct(detail, HOSTS);
    expect(mapped.images.map((image) => image.id)).toEqual([8, 9]);
    expect(mapped.images.map((image) => image.alt)).toEqual(["Sarum flakoni", ""]);
    expect(mapped.shortDescription).toBe("Yengil namlovchi serum.");
    expect(mapped.usage).toBe("Kuniga 2 marta");
    expect(mapped.seoTitle).toBeNull();
    expect(mapped.seoDescription).toBe("Eng yaxshi serum");
    expect(mapped.maxQuantity).toBe(10);
  });
});

describe("mapCategory / mapBanner", () => {
  it("maps a category with its optional fields", () => {
    expect(
      mapCategory(
        {
          slug: "serums",
          name: "Serumlar",
          image_url: null,
          image_thumbnail_url: null,
          image_medium_url: null,
          product_count: 20,
          content_language: "uz",
        },
        HOSTS,
      ),
    ).toMatchObject({
      slug: "serums",
      name: "Serumlar",
      image: null,
      productCount: 20,
      seoTitle: null,
    });
  });

  it("follows only https URL links and well-formed targets", () => {
    const banner: ApiCustomerBanner = {
      id: 3,
      title: "Kuzgi chegirmalar",
      image_url: "https://media.glowderma.uz/b.webp",
      image_thumbnail_url: "https://media.glowderma.uz/b_400.webp",
      image_medium_url: "https://media.glowderma.uz/b_1000.webp",
      image_width: 0,
      image_height: 0,
      link: { kind: "url", product_id: null, category: null, url: "http://glowderma.uz/aksiya" },
    };
    expect(mapBanner(banner, HOSTS)).toMatchObject({
      link: { kind: "none" },
      width: 1200,
      height: 600,
    });
    expect(
      mapBanner({ ...banner, link: { ...banner.link, url: "https://glowderma.uz/aksiya" } }, HOSTS)
        .link,
    ).toEqual({ kind: "url", url: "https://glowderma.uz/aksiya" });
    expect(
      mapBanner(
        { ...banner, link: { kind: "product", product_id: 4, category: null, url: null } },
        HOSTS,
      ).link,
    ).toEqual({ kind: "product", productId: 4 });
    expect(
      mapBanner(
        { ...banner, link: { kind: "category", product_id: null, category: "../x", url: null } },
        HOSTS,
      ).link,
    ).toEqual({ kind: "none" });
  });
});

describe("mapSpecialist / mapService / mapSettings", () => {
  const specialist: ApiSpecialist = {
    id: 1,
    content_language: "uz",
    name: "Nodira Rahimova",
    role: "dermatologist",
    role_label: "Dermatolog",
    photo_url: null,
    photo_thumbnail_url: null,
    photo_medium_url: null,
    bio: "",
    qualifications: "",
    experience_years: 8,
    locations: [
      {
        id: 1,
        name: "Glow Derma klinikasi",
        address: "Toshkent",
        directions: "",
        phone: "+998712000000",
        latitude: 41.3,
        longitude: 69.2,
      },
      {
        id: 2,
        name: "Chilonzor",
        address: "Chilonzor, Toshkent",
        directions: "Ikkinchi qavat",
        phone: null,
        latitude: null,
        longitude: null,
      },
    ],
    services: [{ id: 1, name: "Konsultatsiya", short_name: "", duration_min: 30, price: 150000 }],
    slot_step_min: 30,
  };

  it("maps a specialist; the short name falls back to the name", () => {
    const mapped = mapSpecialist(specialist, HOSTS);
    expect(mapped.segment).toBe("1");
    expect(mapped.services[0]).toEqual({
      id: 1,
      name: "Konsultatsiya",
      shortName: "Konsultatsiya",
      durationMin: 30,
      price: 150000,
    });
    expect(mapped.locations).toEqual(specialist.locations);
    expect(mapSpecialist({ ...specialist, slug: "nodira-rahimova" }, HOSTS).segment).toBe(
      "nodira-rahimova",
    );
  });

  it("never lets a price range run backwards", () => {
    expect(
      mapService({
        id: 1,
        name: "Konsultatsiya",
        short_name: "K",
        description: "",
        category: "dermatology",
        category_label: "Dermatologiya",
        duration_min: 30,
        price_from: 150000,
        price_to: 120000,
        specialist_ids: [1],
      }).priceTo,
    ).toBe(150000);
  });

  it("keeps only https links and known enum values from the settings", () => {
    const settings = {
      support_phone: "+998712000000",
      store_phone: null,
      cosmetologist_phone: "",
      telegram_url: "https://t.me/glowderma",
      instagram_url: "http://instagram.com/x",
      website_url: null,
      pickup_address: "Toshkent",
      privacy_policy: "P",
      terms: "T",
      booking_policy: "",
      terms_version: "20261001-1",
      terms_updated_at: "2026-10-01T10:15:00+05:00",
      reservation_minutes: 15,
      payment_providers: ["click", "payme"],
      payment_limits: { alifpay: { min: 500, max: 200000000 } },
      online_sales_enabled: true,
      fulfilment_methods: ["delivery", "pickup"],
      min_app_version: { ios: "1.0.0", android: "1.0.0" },
      store_urls: { ios: "https://apps.apple.com/x", android: "" },
    } as ApiPublicSettings;
    const mapped = mapSettings(settings);
    expect(mapped.telegramUrl).toBe("https://t.me/glowderma");
    expect(mapped.instagramUrl).toBeNull();
    expect(mapped.cosmetologistPhone).toBeNull();
    expect(mapped.storeUrls).toEqual({ ios: "https://apps.apple.com/x", android: null });
    expect(mapped.fulfilmentMethods).toEqual(["delivery", "pickup"]);
    // An older answer has no `delivery` block: no Yandex.
    expect(mapped.deliveryProviders).toEqual([]);
    const withYandex = mapSettings({
      ...settings,
      fulfilment_methods: ["pickup"],
      delivery: { providers: ["yandex", "dhl" as never, "yandex"], default_provider: "yandex" },
    });
    expect(withYandex.deliveryProviders).toEqual(["yandex"]);
    expect(withYandex.fulfilmentMethods).toEqual(["pickup"]);
    expect(mapped.paymentProviders).toEqual(["click", "payme"]);
    expect(mapped.paymentLimits).toEqual({ alifpay: { min: 500, max: 200000000 } });
    // An older answer without `payment_limits` means no limits.
    expect(mapSettings({ ...settings, payment_limits: undefined as never }).paymentLimits).toEqual(
      {},
    );
    // Uzum and Alifpay are kept in the backend's order; a provider this build does not know is dropped.
    expect(
      mapSettings({
        ...settings,
        payment_providers: ["click", "paynet" as never, "payme", "uzum", "uzum", "alifpay"],
      }).paymentProviders,
    ).toEqual(["click", "payme", "uzum", "alifpay"]);
  });
});

describe("revalidation tags", () => {
  it("maps entity changes to every read that shows them", () => {
    expect(tagsForEntity("product", 12)).toEqual(["shop:products", "shop:product:12"]);
    expect(tagsForEntity("category")).toEqual(["shop:categories", "shop:products"]);
    expect(tagsForEntity("specialist", 3)).toEqual([
      "shop:specialists",
      "shop:specialist:3",
      "shop:services",
    ]);
    expect(tagsForEntity("settings")).toEqual(["shop:settings"]);
  });

  it("parses tags and entities, deduplicated", () => {
    expect(
      parseRevalidationRequest({
        tags: ["shop:banners", "shop:product:12"],
        entities: [{ type: "product", id: 12 }, { type: "banner" }],
      }),
    ).toEqual({ ok: true, tags: ["shop:banners", "shop:product:12", "shop:products"] });
  });

  it("refuses unknown tags, types and ids as a whole", () => {
    expect(parseRevalidationRequest({ tags: ["admin:all"] }).ok).toBe(false);
    expect(parseRevalidationRequest({ entities: [{ type: "order" }] }).ok).toBe(false);
    expect(parseRevalidationRequest({ entities: [{ type: "product", id: "12" }] }).ok).toBe(false);
    expect(parseRevalidationRequest({ entities: [{ type: "product", id: -1 }] }).ok).toBe(false);
    expect(parseRevalidationRequest({}).ok).toBe(false);
    expect(parseRevalidationRequest([]).ok).toBe(false);
    expect(parseRevalidationRequest({ tags: Array(101).fill("shop:banners") }).ok).toBe(false);
  });
});

describe("mapSuggestions", () => {
  it("maps rows, optimises only allowed hosts and cuts each list at its contract size", () => {
    const api: ApiCustomerSuggest = {
      products: Array.from({ length: 8 }, (_, index) => ({
        id: index + 1,
        slug: index === 0 ? "gialuron-serum" : "",
        name: ` Serum ${index} `,
        price: 185000.9,
        main_image_thumbnail_url:
          index === 0 ? "https://media.glowderma.uz/p/a_400.webp" : "https://evil.example/a.webp",
        available: index === 1 ? 0 : 4,
      })),
      categories: [
        { slug: "serums", name: "Serumlar" },
        { slug: "Bad Slug", name: "x" },
      ],
      brands: [{ slug: "avene", name: "Avène" }],
    };
    const out = mapSuggestions(api, HOSTS);
    expect(out.products).toHaveLength(6);
    expect(out.products[0]).toEqual({
      id: 1,
      segment: "gialuron-serum",
      name: "Serum 0",
      price: 185000,
      thumb: "https://media.glowderma.uz/p/a_400.webp",
      available: 4,
    });
    expect(out.products[1]).toMatchObject({ segment: "2", thumb: null, available: 0 });
    expect(out.categories).toEqual([{ slug: "serums", name: "Serumlar" }]);
    expect(out.brands).toEqual([{ slug: "avene", name: "Avène" }]);
  });
});

describe("mapFacets", () => {
  it("maps the three facets and the price range", () => {
    expect(
      mapFacets({
        brands: [{ slug: "avene", name: "Avène", count: 3 }],
        skin_types: [{ slug: "oily", name: "Yog‘li", count: -1 }],
        concerns: [{ slug: "", name: "x", count: 1 }],
        price: { min: 10000.5, max: 90000 },
      }),
    ).toEqual({
      brands: [{ slug: "avene", name: "Avène", count: 3 }],
      skinTypes: [{ slug: "oily", name: "Yog‘li", count: 0 }],
      concerns: [],
      price: { min: 10000, max: 90000 },
    });
  });

  it("answers no price range when the API sends none or a reversed one", () => {
    const empty = { brands: [], skin_types: [], concerns: [] };
    expect(mapFacets({ ...empty, price: null }).price).toBeNull();
    expect(mapFacets({ ...empty, price: { min: 5, max: 1 } }).price).toBeNull();
  });
});
