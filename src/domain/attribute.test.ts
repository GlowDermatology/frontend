import { describe, expect, it } from "vitest";

import {
  ATTRIBUTE_SLUG_PATTERN,
  attributeLabel,
  isReservedAttributeSlug,
  moveAttribute,
  needsPagination,
  orderPayload,
  parseAttributeKind,
  sameIds,
  suggestAttributeSlug,
  toggleId,
  withPositions,
  type CatalogAttribute,
} from "./attribute";

const row = (id: number, slug: string, position = id - 1): CatalogAttribute => ({
  id,
  slug,
  name: { uz: slug.toUpperCase(), ru: "", en: "" },
  position,
  isActive: true,
  productCount: 0,
});

describe("parseAttributeKind", () => {
  it("accepts the three kinds and falls back to brands", () => {
    expect(parseAttributeKind("skin-types")).toBe("skin-types");
    expect(parseAttributeKind("concerns")).toBe("concerns");
    expect(parseAttributeKind("brands")).toBe("brands");
    expect(parseAttributeKind(undefined)).toBe("brands");
    expect(parseAttributeKind("categories")).toBe("brands");
  });
});

describe("slug rules", () => {
  it("is the API's pattern and refuses order / none", () => {
    expect(ATTRIBUTE_SLUG_PATTERN.test("la-roche-posay")).toBe(true);
    expect(ATTRIBUTE_SLUG_PATTERN.test("a")).toBe(false);
    expect(ATTRIBUTE_SLUG_PATTERN.test("Cerave")).toBe(false);
    expect(isReservedAttributeSlug("order")).toBe(true);
    expect(isReservedAttributeSlug("none")).toBe(true);
    expect(isReservedAttributeSlug("oily")).toBe(false);
  });

  it("suggests a slug from the Uzbek name", () => {
    expect(suggestAttributeSlug("Yog‘li")).toBe("yogli");
    expect(suggestAttributeSlug("La Roche-Posay")).toBe("la-roche-posay");
    expect(suggestAttributeSlug("Avène")).toBe("avene");
    expect(suggestAttributeSlug("Русский")).toBe("");
  });
});

describe("ordering", () => {
  const rows = [row(1, "a1"), row(2, "b2"), row(3, "c3")];

  it("sends every slug once, in the new order", () => {
    const moved = moveAttribute(rows, 0, 2);
    expect(orderPayload(moved)).toEqual(["b2", "c3", "a1"]);
    expect(orderPayload(rows)).toEqual(["a1", "b2", "c3"]);
  });

  it("does nothing for an out-of-range move", () => {
    expect(orderPayload(moveAttribute(rows, 0, 9))).toEqual(["a1", "b2", "c3"]);
  });

  it("numbers positions from the place in the array", () => {
    expect(withPositions(moveAttribute(rows, 2, 0)).map((r) => [r.slug, r.position])).toEqual([
      ["c3", 0],
      ["a1", 1],
      ["b2", 2],
    ]);
  });
});

describe("pagination threshold", () => {
  it("shows the shared pagination only past one page of 100", () => {
    expect(needsPagination(100)).toBe(false);
    expect(needsPagination(101)).toBe(true);
  });
});

describe("product selections", () => {
  it("toggles an id and stops adding at the limit of 20", () => {
    expect(toggleId([1, 2], 3)).toEqual([1, 2, 3]);
    expect(toggleId([1, 2, 3], 2)).toEqual([1, 3]);
    const full = Array.from({ length: 20 }, (_, i) => i + 1);
    expect(toggleId(full, 99)).toEqual(full);
    expect(toggleId(full, 5)).toHaveLength(19);
  });

  it("compares id sets regardless of order", () => {
    expect(sameIds([1, 2, 3], [3, 1, 2])).toBe(true);
    expect(sameIds([1, 2], [1, 2, 3])).toBe(false);
    expect(sameIds([], [])).toBe(true);
  });

  it("labels an id by its Uzbek name, or null when unknown", () => {
    expect(attributeLabel([row(1, "cerave")], 1)).toBe("CERAVE");
    expect(attributeLabel([row(1, "cerave")], 9)).toBeNull();
    expect(attributeLabel([row(1, "cerave")], null)).toBeNull();
  });
});
