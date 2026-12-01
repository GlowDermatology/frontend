import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: () => {}, refresh: () => {} }),
  usePathname: () => "/mahsulotlar/serum",
  useSearchParams: () => new URLSearchParams(),
}));

const { WishlistHeart } = await import("../wishlist/wishlist-heart");
const { QuantityStepper } = await import("../components/quantity-stepper");
const { StickyBar } = await import("./product-buy");

describe("the wishlist heart", () => {
  const labels = { save: "Save", saved: "Saved" };

  it("renders a pressed-state button with a 44px hit area (overlay)", () => {
    const html = renderToStaticMarkup(
      createElement(WishlistHeart, { locale: "en", productId: 4, name: "Serum", labels }),
    );
    expect(html).toContain('aria-pressed="false"');
    expect(html).toContain("size-11");
    expect(html).toContain('aria-label="Serum: save"');
  });

  it("shows the word beside the heart in the inline look", () => {
    const html = renderToStaticMarkup(
      createElement(WishlistHeart, {
        locale: "en",
        productId: 4,
        name: "Serum",
        labels,
        variant: "inline",
      }),
    );
    expect(html).toContain("Save</span>");
    expect(html).not.toContain("aria-label");
  });
});

describe("the quantity stepper", () => {
  const labels = { group: "Quantity: Serum", decrease: "Less", increase: "More" };

  it("disables decrease at 1 and increase at the maximum", () => {
    const low = renderToStaticMarkup(
      createElement(QuantityStepper, { value: 1, max: 3, onChange: () => {}, labels }),
    );
    expect(low).toMatch(/aria-label="Less"[^>]*disabled/);
    expect(low).not.toMatch(/aria-label="More"[^>]*disabled/);
    const high = renderToStaticMarkup(
      createElement(QuantityStepper, { value: 3, max: 3, onChange: () => {}, labels }),
    );
    expect(high).toMatch(/aria-label="More"[^>]*disabled/);
  });
});

describe("the sticky bar", () => {
  it("is a labelled region fixed to the bottom with the safe area kept clear", () => {
    const html = renderToStaticMarkup(
      createElement(StickyBar, {
        label: "Quick add",
        name: "Serum",
        priceLabel: "184,000 UZS",
        thumb: null,
        stepper: createElement("span", null, "STEP"),
        action: createElement("span", null, "ADD"),
      }),
    );
    expect(html).toContain('role="region"');
    expect(html).toContain('aria-label="Quick add"');
    expect(html).toContain("fixed inset-x-0 bottom-0");
    expect(html).toContain("env(safe-area-inset-bottom)");
    expect(html).toContain("motion-safe:animate-rise-in");
    expect(html).toContain("Serum");
    expect(html).toContain("STEP");
    expect(html).toContain("ADD");
  });
});
