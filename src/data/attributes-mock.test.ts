import { describe, expect, it, vi } from "vitest";

import { ATTRIBUTES } from "./mock/attributes";
import {
  BRAND_IN_USE_MESSAGE,
  createAttribute,
  deleteAttribute,
  reorderAttributes,
  updateAttribute,
} from "./mock/attributes.actions";
import { getAttributes } from "./mock/attributes.queries";
import { PRODUCTS } from "./mock/catalog";
import { saveProduct } from "./mock/products.actions";
import { listProducts } from "./mock/products.queries";

vi.mock("./mock/delay", () => ({ delay: async () => undefined }));
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: () => undefined }),
  headers: async () => new Headers(),
}));

/** The mock brands, skin types and concerns: seeds like the backend's, coherent with the catalog. */
describe("mock attributes", () => {
  it("seeds 5 brands, the 5 skin types and the 6 concerns in position order", async () => {
    expect((await getAttributes("brands")).length).toBe(5);
    expect((await getAttributes("skin-types")).map((a) => a.slug)).toEqual([
      "normal",
      "dry",
      "oily",
      "combination",
      "sensitive",
    ]);
    expect((await getAttributes("concerns")).map((a) => a.slug)).toEqual([
      "acne",
      "pigmentation",
      "ageing",
      "dehydration",
      "redness",
      "pores",
    ]);
  });

  it("uses the typographic apostrophe in Uzbek names", async () => {
    const oily = (await getAttributes("skin-types")).find((a) => a.slug === "oily");
    expect(oily?.name.uz).toBe("Yog‘li");
    for (const rows of Object.values(ATTRIBUTES)) {
      for (const row of rows) expect(row.name.uz).not.toMatch(/['`ʻ]/);
    }
  });

  it("derives productCount from the catalog; one brand is unused", async () => {
    const brands = await getAttributes("brands");
    for (const brand of brands) {
      expect(brand.productCount).toBe(PRODUCTS.filter((p) => p.brandId === brand.id).length);
    }
    expect(brands.some((b) => b.productCount === 0)).toBe(true);
    expect(brands.some((b) => b.productCount > 0)).toBe(true);
  });
});

describe("mock attribute actions", () => {
  const values = { slug: "new-brand", name: { uz: "Yangi", ru: "", en: "" }, isActive: true };

  it("creates with the next id and position, refusing a taken slug on `slug`", async () => {
    const created = await createAttribute("brands", values);
    expect(created).toMatchObject({
      ok: true,
      data: { slug: "new-brand", position: 5, productCount: 0, id: 6 },
    });
    const taken = await createAttribute("brands", { ...values, slug: "cerave" });
    expect(taken).toMatchObject({ ok: false, fieldErrors: { slug: expect.any(String) } });
  });

  it("updates names and status, never the slug", async () => {
    const result = await updateAttribute("brands", "cerave", {
      name: { uz: "CeraVe", ru: "Це", en: "" },
      isActive: false,
    });
    expect(result).toMatchObject({
      ok: true,
      data: { slug: "cerave", isActive: false, name: { ru: "Це" } },
    });
    expect(
      await updateAttribute("brands", "nope", { name: values.name, isActive: true }),
    ).toMatchObject({ ok: false, code: "not_found" });
  });

  it("refuses to delete a brand in use (409 brand_in_use), but detaches a skin type", async () => {
    const used = (await getAttributes("brands")).find((b) => b.productCount > 0)!;
    expect(await deleteAttribute("brands", used.slug)).toEqual({
      ok: false,
      error: BRAND_IN_USE_MESSAGE,
      code: "conflict",
    });
    const unused = (await getAttributes("brands")).find((b) => b.productCount === 0)!;
    expect(await deleteAttribute("brands", unused.slug)).toMatchObject({ ok: true });
    const skin = (await getAttributes("skin-types")).find((a) => a.productCount > 0)!;
    expect(await deleteAttribute("skin-types", skin.slug)).toMatchObject({ ok: true });
    expect(await deleteAttribute("concerns", "nope")).toMatchObject({ code: "not_found" });
  });

  it("reorders with the exact set and renumbers positions", async () => {
    const slugs = (await getAttributes("concerns")).map((a) => a.slug);
    const reversed = [...slugs].reverse();
    const result = await reorderAttributes("concerns", reversed);
    expect(result.ok && result.data.map((a) => [a.slug, a.position])).toEqual(
      reversed.map((slug, position) => [slug, position]),
    );
    expect(await reorderAttributes("concerns", slugs.slice(1))).toMatchObject({
      ok: false,
      code: "mismatch",
    });
  });
});

describe("mock products and attributes", () => {
  const query = {
    outOfStock: false,
    onlyNew: false,
    sort: "default" as const,
    page: 1,
    pageSize: 500,
  };

  it("filters the list by brand slug and by none", async () => {
    const brand = (await getAttributes("brands")).find((b) => b.productCount > 0)!;
    const byBrand = await listProducts({ ...query, brand: brand.slug });
    expect(byBrand.total).toBe(brand.productCount);
    expect(byBrand.items.every((p) => p.brandId === brand.id)).toBe(true);
    const none = await listProducts({ ...query, brand: "none" });
    expect(none.total).toBe(PRODUCTS.filter((p) => p.brandId === null).length);
    expect((await listProducts({ ...query, brand: "gone" })).total).toBe(0);
  });

  it("keeps the saved brand, skin types and concerns on the product", async () => {
    const product = PRODUCTS.find((p) => p.status === "active" && p.images.length > 0)!;
    const saved = await saveProduct(product.id, {
      texts: structuredClone(product.texts),
      price: product.price,
      category: product.category ?? "serums",
      brandId: 3,
      skinTypeIds: [1, 2],
      concernIds: [],
      billzId: product.billzId,
      promo: product.promo,
      status: product.status,
      images: [],
      slug: product.slug,
      seo: product.seo,
    });
    expect(saved).toMatchObject({
      ok: true,
      data: { brandId: 3, skinTypeIds: [1, 2], concernIds: [] },
    });
  });
});
