import { describe, expect, it } from "vitest";

import { clampOverlay, nameWithoutBrand, spotlightSlide } from "./hero";
import type { ShopProductCard } from "./shop";

const product = {
  id: 7,
  name: "Ducray Keracnyl Serum",
  brand: "Ducray",
  volume: "30 ml",
  category: { slug: "acne", name: "Akne" },
} as unknown as ShopProductCard;

const labels = {
  reasons: { promo: "Aksiya", new: "Yangi", bestseller: "Xit", low_stock: "Oz qoldi" },
  volume: (volume: string) => volume.toUpperCase(),
};

describe("nameWithoutBrand", () => {
  it("drops the brand in front of the name, whatever its case", () => {
    expect(nameWithoutBrand("Ducray Keracnyl Serum", "Ducray")).toBe("Keracnyl Serum");
    expect(nameWithoutBrand("DUCRAY — Keracnyl", "ducray")).toBe("Keracnyl");
  });

  it("keeps the name when the brand is elsewhere, absent, or all there is", () => {
    expect(nameWithoutBrand("Serum by Ducray", "Ducray")).toBe("Serum by Ducray");
    expect(nameWithoutBrand("Keracnyl Serum", null)).toBe("Keracnyl Serum");
    expect(nameWithoutBrand("Ducray", "Ducray")).toBe("Ducray");
    expect(nameWithoutBrand("Ducray XL", "Ducray")).toBe("Ducray XL");
  });
});

describe("clampOverlay", () => {
  it("keeps 0–100 and falls back to the default for a non-number", () => {
    expect(clampOverlay(-5)).toBe(0);
    expect(clampOverlay(140)).toBe(100);
    expect(clampOverlay(42.4)).toBe(42);
    expect(clampOverlay(Number.NaN)).toBe(70);
  });
});

describe("spotlightSlide", () => {
  it("shows the product's own photo, its name as the headline and the reason as the badge", () => {
    const slide = spotlightSlide({ reason: "new", product }, labels);
    expect(slide).toMatchObject({
      key: "product-7",
      layout: "editorial_left",
      tone: "espresso",
      desktop: null,
      mobile: null,
      badge: "Yangi",
      brand: "Ducray",
      headline: "Keracnyl Serum",
      subtitle: "Akne · 30 ML",
      benefits: [],
    });
  });

  it("has no badge without a reason and no subtitle without facts", () => {
    const bare = { ...product, volume: null, category: null } as unknown as ShopProductCard;
    const slide = spotlightSlide({ reason: null, product: bare }, labels);
    expect(slide.badge).toBeNull();
    expect(slide.subtitle).toBeNull();
  });
});
