import { describe, expect, it } from "vitest";

import { productBaseline } from "../../../features/admin/products/persist-product";
import { PRODUCTS } from "../../mock/catalog";
import type { ApiAttribute, ApiProduct } from "../types";
import { attributeCreateBody, attributePatchBody, mapAttribute } from "./attributes";
import { mapProduct, productCreateBody, productFilterParams, productPatchBody } from "./products";

const api: ApiAttribute = {
  id: 7,
  slug: "cerave",
  name: { uz: "CeraVe", ru: "", en: "CeraVe" },
  position: 1,
  is_active: false,
  product_count: 12,
  created_at: "2026-11-01T09:00:00+05:00",
  updated_at: "2026-11-02T09:00:00+05:00",
};

describe("attribute mappers", () => {
  it("maps a row (brand, skin type and concern share the shape)", () => {
    expect(mapAttribute(api)).toEqual({
      id: 7,
      slug: "cerave",
      name: { uz: "CeraVe", ru: "", en: "CeraVe" },
      position: 1,
      isActive: false,
      productCount: 12,
    });
  });

  it("builds the create body with the slug and every language", () => {
    expect(
      attributeCreateBody({
        slug: "cerave",
        name: { uz: "CeraVe", ru: "", en: "" },
        isActive: true,
      }),
    ).toEqual({ slug: "cerave", name: { uz: "CeraVe", ru: "", en: "" }, is_active: true });
  });

  it("never sends the slug on a patch", () => {
    const body = attributePatchBody({ name: { uz: "CeraVe", ru: "R", en: "" }, isActive: false });
    expect(body).toEqual({ name: { uz: "CeraVe", ru: "R", en: "" }, is_active: false });
    expect("slug" in body).toBe(false);
  });
});

describe("product attributes in the API mappers", () => {
  const product = { ...PRODUCTS[0]!, brandId: 2, skinTypeIds: [1, 3], concernIds: [4] };
  const baseline = productBaseline(product);
  const values = { ...baseline, images: [] };

  it("reads brand_id, skin_type_ids and concern_ids", () => {
    const mapped = mapProduct({
      id: 5,
      billz_id: "1",
      billz_name: "",
      volume: "",
      category: null,
      brand_id: 4,
      skin_type_ids: [2, 1],
      concern_ids: [],
      price: 1000,
      stock: 0,
      promo: false,
      status: "hidden",
      is_new_from_billz: false,
      texts: {},
      images: [],
      seo: {
        uz: { title: "", description: "" },
        ru: { title: "", description: "" },
        en: { title: "", description: "" },
      },
      seo_status: { ok: true, issues: [] },
    } as unknown as ApiProduct);
    expect(mapped.brandId).toBe(4);
    expect(mapped.skinTypeIds).toEqual([2, 1]);
    expect(mapped.concernIds).toEqual([]);
  });

  it("sends the three fields on create", () => {
    expect(
      productCreateBody({ ...values, brandId: 3, skinTypeIds: [1], concernIds: [2, 5] }),
    ).toMatchObject({ brand_id: 3, skin_type_ids: [1], concern_ids: [2, 5] });
    expect(
      productCreateBody({ ...values, brandId: null, skinTypeIds: [], concernIds: [] }),
    ).toMatchObject({ brand_id: null, skin_type_ids: [], concern_ids: [] });
  });

  it("sends only the changed attribute fields on a patch", () => {
    expect(productPatchBody(baseline, values)).toEqual({});
    // The order of a set does not matter.
    expect(productPatchBody(baseline, { ...values, skinTypeIds: [3, 1] })).toEqual({});
    expect(productPatchBody(baseline, { ...values, brandId: null })).toEqual({ brand_id: null });
    expect(productPatchBody(baseline, { ...values, concernIds: [] })).toEqual({ concern_ids: [] });
    expect(productPatchBody(baseline, { ...values, skinTypeIds: [1, 3, 5] })).toEqual({
      skin_type_ids: [1, 3, 5],
    });
  });

  it("passes the brand filter as `brand`", () => {
    const query = { outOfStock: false, onlyNew: false, sort: "default" as const };
    expect(productFilterParams({ ...query, brand: "cerave" }).brand).toBe("cerave");
    expect(productFilterParams({ ...query, brand: "none" }).brand).toBe("none");
    expect(productFilterParams(query).brand).toBeUndefined();
  });
});
