import { describe, expect, it } from "vitest";

import type { ProductImage, ProductImageMedia } from "@/domain/product";

import { formEntry, formImage, mediaById, withMedia } from "./adopt-image";

/**
 * The server-owned `media` of a photo: looked up by id from the baseline and the save's answers,
 * and kept out of the form's values.
 */

const media = (overrides: Partial<ProductImageMedia> = {}): ProductImageMedia => ({
  width: 1200,
  height: 1500,
  url: "http://m/a.webp",
  mediumUrl: "http://m/a_1000.webp",
  source: "upload",
  derivedFromId: null,
  productBox: null,
  renditions: { portrait: null, square: null },
  ...overrides,
});

const photo = (id: string): ProductImage => ({
  id,
  label: `Rasm ${id}`,
  src: `http://m/${id}_400.webp`,
  alt: { uz: "", ru: "", en: "" },
  media: media(),
});

describe("mediaById and withMedia", () => {
  it("finds media by id, first list first, and drops a stale one only when none is known", () => {
    const fresh = { ...photo("1"), media: media({ width: 10 }) };
    const map = mediaById([fresh], [photo("1"), photo("2")], undefined);
    expect(map.get("1")?.width).toBe(10);
    expect(map.get("2")?.width).toBe(1200);
    expect(withMedia({ id: "2", label: "" }, map).media?.width).toBe(1200);
    expect("media" in withMedia({ id: "3", label: "" }, map)).toBe(false);
  });
});

describe("formImage and formEntry", () => {
  it("leave the server-owned media out of the form's photo", () => {
    expect("media" in formImage(photo("1"))).toBe(false);
    const entry = formEntry({ id: "u", label: "a.png", alt: { uz: "x", ru: "", en: "" } });
    expect(entry.alt).toEqual({ uz: "x", ru: "", en: "" });
  });
});
