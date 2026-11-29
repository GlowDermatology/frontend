import { describe, expect, it } from "vitest";

import { autoCrop } from "./crop";
import {
  emptyHeroContent,
  heroCrop,
  heroPhotoFits,
  heroPublishProblems,
  heroSlideBadges,
  heroSlideName,
  heroSlideState,
  previewSlide,
  standInCard,
  type AdminHeroContent,
  type AdminHeroProduct,
} from "./hero-admin";
import type { ShopProductCard } from "./shop";

const card = { id: 7, name: "Ducray Keracnyl Serum", brand: "Ducray", price: 265_000 };

const product: AdminHeroProduct = {
  id: "7",
  name: "Ducray Keracnyl Serum",
  price: 265_000,
  imageUrl: "https://media.test/p/7.webp",
  visible: true,
  card: card as unknown as ShopProductCard,
};

const content: AdminHeroContent = {
  ...emptyHeroContent("clinical", "ivory"),
  image: { src: "https://media.test/hero/1/a.webp", width: 2000, height: 1600 },
  overlay: 40,
  headline: { uz: "Toza teri", ru: "Чистая кожа", en: "" },
  subtitle: { uz: "Har kuni", ru: "", en: "Every day" },
  badge: { uz: "Yangi", ru: "", en: "" },
  benefits: [
    { icon: "droplet", text: { uz: "Namlaydi", ru: "Увлажняет", en: "" } },
    { icon: "leaf", text: { uz: "", ru: "Только по-русски", en: "" } },
  ],
};

describe("previewSlide", () => {
  it("builds the storefront slide of a content copy in a language", () => {
    const slide = previewSlide({ id: "3", product }, content, "ru");
    expect(slide).toMatchObject({
      key: "slide-3",
      layout: "clinical",
      tone: "ivory",
      overlay: 40,
      desktop: content.image,
      mobile: null,
      brand: "Ducray",
      headline: "Чистая кожа",
      // No Russian subtitle or badge: the Uzbek ones.
      subtitle: "Har kuni",
      badge: "Yangi",
    });
    expect(slide.product).toBe(product.card);
    expect(slide.benefits).toEqual([
      { icon: "droplet", text: "Увлажняет" },
      { icon: "leaf", text: "Только по-русски" },
    ]);
  });

  it("falls back to Uzbek and leaves out what has no text", () => {
    const slide = previewSlide({ id: "3", product }, content, "en");
    expect(slide.headline).toBe("Toza teri");
    expect(slide.subtitle).toBe("Every day");
    expect(slide.benefits).toEqual([{ icon: "droplet", text: "Namlaydi" }]);
    const bare = previewSlide(
      { id: "3", product },
      emptyHeroContent("spotlight", "espresso"),
      "uz",
    );
    expect(bare).toMatchObject({ headline: "", subtitle: null, badge: null, benefits: [] });
  });

  it("draws a stand-in card for a product customers cannot see", () => {
    const hidden = { ...product, visible: false, card: null };
    const slide = previewSlide({ id: "3", product: hidden }, content, "uz");
    expect(slide.product).toEqual(standInCard(hidden));
    expect(slide.product).toMatchObject({
      id: 7,
      segment: "7",
      name: "Ducray Keracnyl Serum",
      price: 265_000,
      image: "https://media.test/p/7.webp",
      inStock: false,
      oldPrice: null,
    });
    expect(slide.brand).toBeNull();
  });
});

describe("heroSlideState", () => {
  it("names the most telling state", () => {
    const base = { status: "published", issue: null, hasChanges: false } as const;
    expect(heroSlideState(base)).toBe("published");
    expect(heroSlideState({ ...base, hasChanges: true })).toBe("changes");
    expect(heroSlideState({ ...base, hasChanges: true, issue: "scheduled" })).toBe("scheduled");
    expect(heroSlideState({ ...base, issue: "product_hidden" })).toBe("product_hidden");
    expect(heroSlideState({ ...base, status: "draft", hasChanges: true })).toBe("draft");
    expect(heroSlideState({ ...base, status: "archived" })).toBe("archived");
  });
});

describe("heroSlideBadges", () => {
  it("lists the status, then the issue and the unpublished changes", () => {
    const base = { status: "published", issue: null, hasChanges: false } as const;
    expect(heroSlideBadges(base)).toEqual(["published"]);
    expect(heroSlideBadges({ ...base, issue: "ended", hasChanges: true })).toEqual([
      "published",
      "ended",
      "changes",
    ]);
    expect(heroSlideBadges({ ...base, status: "draft", hasChanges: true })).toEqual(["draft"]);
    expect(heroSlideBadges({ ...base, status: "archived" })).toEqual(["archived"]);
  });

  it("names a slide by its Uzbek headline, else by its product", () => {
    expect(heroSlideName({ draft: content, product })).toBe("Toza teri");
    expect(heroSlideName({ draft: emptyHeroContent("clinical", "ivory"), product })).toBe(
      "Ducray Keracnyl Serum",
    );
  });
});

describe("heroPublishProblems", () => {
  it("needs the 5:4 picture and the Uzbek headline", () => {
    expect(heroPublishProblems(content)).toEqual([]);
    expect(heroPublishProblems(emptyHeroContent("clinical", "ivory"))).toEqual([
      "image",
      "headline.uz",
    ]);
    expect(
      heroPublishProblems({ ...content, headline: { uz: "  ", ru: "Есть", en: "Has" } }),
    ).toEqual(["headline.uz"]);
  });
});

describe("heroCrop", () => {
  const size = { width: 3000, height: 2000 };

  it("keeps a crop the server would store", () => {
    const whole = autoCrop(5 / 4, size);
    expect(heroCrop("desktop", whole, size)).toEqual(whole);
  });

  it("never keeps less than the server's narrowest crop", () => {
    const tiny = [0.4, 0.4, 0.1, 0.12] as const; // 300 px wide
    const crop = heroCrop("desktop", tiny, size);
    expect(crop[2] * size.width).toBeGreaterThanOrEqual(1000);
    expect((crop[2] * size.width) / (crop[3] * size.height)).toBeCloseTo(5 / 4, 2);
    const phone = heroCrop("mobile", [0.4, 0.4, 0.05, 0.09], size);
    expect(phone[2] * size.width).toBeGreaterThanOrEqual(640);
    expect((phone[2] * size.width) / (phone[3] * size.height)).toBeCloseTo(4 / 5, 2);
  });

  it("answers the largest crop for a photo that is too small anyway", () => {
    const small = { width: 900, height: 900 };
    expect(heroPhotoFits("desktop", small)).toBe(false);
    const widest = heroCrop("desktop", [0.2, 0.2, 0.3, 0.3], small);
    expect([widest[2], widest[3]]).toEqual([1, 0.8]);
    expect(heroPhotoFits("mobile", small)).toBe(true);
    expect(heroPhotoFits("desktop", { width: 1500, height: 1200 })).toBe(true);
  });
});
