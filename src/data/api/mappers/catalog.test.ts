import { describe, expect, it } from "vitest";

import { BILLZ_AUTH_FAILED_MESSAGE, BILLZ_LISTING_INCOMPLETE_MESSAGE } from "@/domain/job";
import { lastChangeActor, lastChangeText } from "@/domain/product";
import { emptySeo } from "@/domain/seo";

import bannerFixture from "../__fixtures__/banner.json";
import categoriesFixture from "../__fixtures__/categories.json";
import jobFixture from "../__fixtures__/job-1.json";
import productFixture from "../__fixtures__/product-1.json";
import pageFixture from "../__fixtures__/products-page.json";
import statsFixture from "../__fixtures__/stats.json";
import type {
  ApiBanner,
  ApiCategory,
  ApiJob,
  ApiPaginatedProducts,
  ApiProduct,
  ApiProductStats,
} from "../types";
import { bannerFormData, bannerPatchBody, mapBanner } from "./banners";
import { categoryCreateBody, categoryPatchBody, mapCategory } from "./categories";
import { contentDisposition, exportFilename, parseExportFormat } from "./export";
import { mapJob } from "./jobs";
import { mapPage } from "./page";
import {
  apiTexts,
  lastChangeNote,
  lastSyncLabel,
  mapCatalogStats,
  mapProduct,
  productCreateBody,
  productFilterParams,
  productListParams,
  productPatchBody,
} from "./products";

/**
 * Recorded JSON from the M1a backend (`src/data/api/__fixtures__`, backend
 * 13021b6: `GET products/1/`, `GET products/?page_size=8` trimmed to two
 * rows, `GET products/stats/`, `GET categories/`, `GET jobs/1/`, one
 * `POST banners/` answer) → the FE domain objects, display strings included
 * (contract §5.2).
 */

const product = productFixture as ApiProduct;
const page = pageFixture as ApiPaginatedProducts;
const stats = { low_stock: 5, low_stock_threshold: 3, ...statsFixture } as ApiProductStats;
const NOW = new Date("2026-10-24T12:05:30+05:00");

describe("mapProduct", () => {
  it("maps product 1 with its photos and the price-change note", () => {
    const mapped = mapProduct(product);
    expect(mapped).toMatchObject({
      id: "1",
      billzId: "4607012301",
      billzName: "HYALURONIC SERUM 30ML",
      volume: "30 ml",
      category: "serums",
      brandId: null,
      skinTypeIds: [],
      concernIds: [],
      price: 185_000,
      stock: 12,
      promo: false,
      status: "active",
      isNewFromBillz: false,
      art: null,
      mainImageUrl: "http://localhost:8001/media/products/1/d5872db9aa73d5e9_400.webp", // the 400 px variant
      lastChange: {
        by: "Administrator",
        at: "2026-10-22T18:04:00+05:00",
        note: "narx 175 000 → 185 000",
      },
    });
    expect(mapped.images).toMatchObject([
      {
        id: "1",
        src: "http://localhost:8001/media/products/1/d5872db9aa73d5e9.webp",
        label: "Rasm 1",
        alt: { uz: "", ru: "", en: "" },
      },
      {
        id: "2",
        src: "http://localhost:8001/media/products/1/fd9b176b0330fb9a.webp",
        label: "Rasm 2",
        alt: { uz: "", ru: "", en: "" },
      },
      {
        id: "3",
        src: "http://localhost:8001/media/products/1/b34a35635a12d0e0.webp",
        label: "Rasm 3",
        alt: { uz: "", ru: "", en: "" },
      },
    ]);
    expect(mapped.texts.uz.name).toBe("Gialuron kislotali serum");
    expect(mapped.texts.en).toEqual({
      name: "Hyaluronic acid serum",
      shortDescription: "",
      description: "",
      ingredients:
        "Aqua, Sodium Hyaluronate, Hydrolyzed Hyaluronic Acid, Sodium Acetylated Hyaluronate, Panthenol, Glycerin, Allantoin, Betaine, 1,2-Hexanediol.",
      usage: "",
    });
  });

  it("maps the slug, the SEO texts and «SEO holati» (B-W1)", () => {
    const mapped = mapProduct(product);
    expect(mapped.slug).toBe("gialuron-kislotali-serum");
    expect(mapped.seo).toEqual(emptySeo());
    expect(mapped.seoStatus.ok).toBe(false);
    expect(mapped.seoStatus.issues[0]).toEqual({
      code: "description_missing",
      severity: "warning",
      language: "en",
      message: "Tavsif (inglizcha) yo‘q.",
    });
    // A backend before B-W1 sends none: an empty slug and a passing checklist.
    const { slug, seo, seo_status, ...old } = product;
    void [slug, seo, seo_status];
    expect(mapProduct(old as ApiProduct)).toMatchObject({
      slug: "",
      seo: emptySeo(),
      seoStatus: { ok: true, issues: [] },
    });
  });

  it("maps a fresh Billz import without category, photos or history", () => {
    const fresh = page.results.find((row) => row.id === 7)!;
    const mapped = mapProduct(fresh);
    expect(mapped).toMatchObject({
      id: "7",
      category: null,
      status: "hidden",
      isNewFromBillz: true,
      images: [],
      art: null,
    });
    expect(mapped.mainImageUrl).toBeUndefined();
    expect(mapped.lastChange).toBeUndefined();
    expect(mapped.texts.uz).toEqual({
      name: "",
      shortDescription: "",
      description: "",
      ingredients: "",
      usage: "",
    });
  });

  it("fills missing languages and fields with empty strings", () => {
    const sparse = { ...product, texts: { uz: { name: "Serum" } } } as ApiProduct;
    expect(mapProduct(sparse).texts).toEqual({
      uz: { name: "Serum", shortDescription: "", description: "", ingredients: "", usage: "" },
      ru: { name: "", shortDescription: "", description: "", ingredients: "", usage: "" },
      en: { name: "", shortDescription: "", description: "", ingredients: "", usage: "" },
    });
  });

  it("writes every last_change kind per §5.2 and names a system change Tizim", () => {
    const at = "2026-10-22T18:04:00+05:00";
    const note = (kind: Parameters<typeof lastChangeNote>[0]["kind"]) =>
      lastChangeNote({ kind, at, actor: null, old_price: 100_000, new_price: 1_250_000 });
    expect(note("created")).toBe("mahsulot yaratildi");
    expect(note("price_changed")).toBe("narx 100 000 → 1 250 000");
    expect(note("activated")).toBe("faollashtirildi");
    expect(note("hidden")).toBe("yashirildi");
    expect(note("promo_added")).toBe("aksiyaga qo‘shildi");
    expect(note("promo_removed")).toBe("aksiyadan olindi");
    expect(note("updated")).toBe("ma’lumotlar yangilandi");
    const system = mapProduct({
      ...product,
      last_change: { kind: "updated", at, actor: null, old_price: null, new_price: null },
    });
    // No actor = the system: `by: null`, shown as «Tizim» / «Система» / «System».
    expect(system.lastChange).toEqual({
      by: null,
      at,
      kind: "updated",
      note: "ma’lumotlar yangilandi",
    });
    expect(lastChangeActor(system.lastChange!, "uz")).toBe("Tizim");
    expect(lastChangeActor(system.lastChange!, "ru")).toBe("Система");
    expect(lastChangeActor({ by: "Administrator" }, "en")).toBe("Administrator");
    // Since M3 the Billz full sync hides products as the system (§2.3).
    const synced = mapProduct({
      ...product,
      last_change: { kind: "hidden", at, actor: null, old_price: null, new_price: null },
    });
    expect(synced.lastChange).toMatchObject({ by: null, kind: "hidden", note: "yashirildi" });
    // The note in the other admin languages, from the kind (numbers in the language's format).
    expect(note("price_changed")).toBe(
      lastChangeText({ kind: "price_changed", oldPrice: 100_000, newPrice: 1_250_000 }),
    );
    expect(
      lastChangeText({ kind: "price_changed", oldPrice: 100_000, newPrice: 1_250_000 }, "en"),
    ).toBe("price 100,000 → 1,250,000");
    expect(lastChangeText({ kind: "promo_added" }, "ru")).toBe("добавлен в акцию");
    expect(
      lastChangeNote({ kind: "created", at, actor: null, old_price: null, new_price: null }, "en"),
    ).toBe("product created");
  });

  it("maps the page envelope", () => {
    const mapped = mapPage(page, mapProduct);
    expect(mapped).toMatchObject({ total: 248, page: 1, pageSize: 8, pageCount: 31 });
    expect(mapped.items.map((item) => item.id)).toEqual(["1", "7"]);
  });
});

describe("catalog stats", () => {
  it("maps the counters and derives the sync label from the server now", () => {
    expect(mapCatalogStats(stats, NOW)).toEqual({
      total: 248,
      active: 234,
      hidden: 14,
      newFromBillz: 4,
      outOfStock: 7,
      lowStock: 5,
      lowStockThreshold: 3,
      billzConnected: true,
      lastSyncAt: "2026-10-24T12:03:00+05:00",
      lastSyncLabel: "2 daqiqa oldin",
    });
  });

  it("lastSyncLabel follows the §5.2 thresholds", () => {
    const now = new Date("2026-10-24T12:00:00+05:00");
    expect(lastSyncLabel(null, now)).toBe("hali sinxronlanmagan");
    expect(lastSyncLabel("2026-10-24T11:59:30+05:00", now)).toBe("hozirgina");
    expect(lastSyncLabel("2026-10-24T11:58:00+05:00", now)).toBe("2 daqiqa oldin");
    expect(lastSyncLabel("2026-10-24T11:00:59+05:00", now)).toBe("59 daqiqa oldin");
    expect(lastSyncLabel("2026-10-24T09:00:00+05:00", now)).toBe("3 soat oldin");
    expect(lastSyncLabel("2026-10-23T11:59:00+05:00", now)).toBe("23-okt, 11:59");
    // A clock slightly ahead of the server never produces a negative age.
    expect(lastSyncLabel("2026-10-24T12:00:10+05:00", now)).toBe("hozirgina");
    // In the other admin languages.
    expect(lastSyncLabel(null, now, "ru")).toBe("ещё не синхронизировано");
    expect(lastSyncLabel("2026-10-24T11:58:00+05:00", now, "en")).toBe("2 min ago");
  });
});

describe("product query → API params", () => {
  const base = {
    onlyNew: false,
    sort: "default" as const,
    page: 1,
    pageSize: 8,
  };

  it("maps the defaults to page_size only", () => {
    expect(productListParams(base)).toEqual({
      search: undefined,
      category: undefined,
      status: undefined,
      promo: undefined,
      is_new: undefined,
      ordering: undefined,
      page: undefined,
      page_size: 8,
    });
  });

  it("maps every filter (§2.3, §7.15)", () => {
    expect(
      productListParams({
        ...base,
        q: " serum ",
        category: "none",
        status: "hidden",
        promo: "yes",
        stock: "out",
        onlyNew: true,
        sort: "name_desc",
        page: 3,
      }),
    ).toEqual({
      search: "serum",
      category: "none",
      status: "hidden",
      promo: true,
      stock: "out",
      is_new: true,
      ordering: "-name",
      page: 3,
      page_size: 8,
    });
    expect(productFilterParams({ ...base, promo: "no", sort: "name_asc" })).toMatchObject({
      promo: false,
      ordering: "name",
    });
    expect(productFilterParams(base)).not.toHaveProperty("page_size");
  });
});

describe("product write bodies", () => {
  const values = {
    texts: mapProduct(product).texts,
    price: 185_000,
    category: "serums",
    brandId: null,
    skinTypeIds: [],
    concernIds: [],
    billzId: "4607012301",
    promo: false,
    status: "active" as const,
    images: [],
    slug: "gialuron-kislotali-serum",
    seo: emptySeo(),
  };

  it("creates hidden with the slug or null", () => {
    expect(productCreateBody({ ...values, category: "", slug: "" })).toEqual({
      billz_id: "4607012301",
      texts: apiTexts(values.texts),
      price: 185_000,
      category: null,
      brand_id: null,
      skin_type_ids: [],
      concern_ids: [],
      promo: false,
      status: "hidden",
      seo: emptySeo(),
    });
    // A typed slug is sent; an empty one lets the server derive it (B-W1).
    expect(productCreateBody({ ...values, slug: "serum-30" })).toMatchObject({
      slug: "serum-30",
    });
  });

  it("patches the slug and the changed SEO leaves only (B-W1)", () => {
    const baseline = { ...values };
    const seo = emptySeo();
    seo.ru.title = "Сыворотка";
    expect(productPatchBody(baseline, { ...values, slug: "yangi", seo })).toEqual({
      slug: "yangi",
      seo: { ru: { title: "Сыворотка" } },
    });
    // `""` keeps the stored slug: the server refuses an empty one.
    expect(productPatchBody(baseline, { ...values, slug: "" })).toEqual({});
  });

  it("patches only what changed against the baseline, texts as changed leaves", () => {
    const baseline = { ...values, category: "serums" };
    expect(productPatchBody(baseline, values)).toEqual({});
    const edited = {
      ...values,
      price: 190_000,
      category: "",
      texts: { ...values.texts, ru: { ...values.texts.ru, usage: "Вечером." } },
    };
    expect(productPatchBody(baseline, edited)).toEqual({
      price: 190_000,
      category: null,
      texts: { ru: { usage: "Вечером." } },
    });
    expect(
      productPatchBody(baseline, { ...values, billzId: "4607019901", status: "hidden" }),
    ).toEqual({
      billz_id: "4607019901",
      status: "hidden",
    });
  });

  it("leaves a concurrent edit of an untouched field alone (lost-update regression)", () => {
    // The editor loaded price 185 000 and an empty ru name. Meanwhile another
    // admin set price 131 000 and ru name "B edit" on the server. This admin
    // changed only the uz description: the PATCH must carry only that leaf,
    // so the server keeps the other admin's price and ru name.
    const loaded = mapProduct(product);
    const baseline = {
      texts: loaded.texts,
      price: loaded.price,
      category: loaded.category ?? "",
      brandId: null,
      skinTypeIds: [],
      concernIds: [],
      billzId: loaded.billzId,
      promo: loaded.promo,
      status: loaded.status,
      slug: loaded.slug,
      seo: loaded.seo,
    };
    const edited = {
      ...values,
      texts: { ...loaded.texts, uz: { ...loaded.texts.uz, description: "Yangi tavsif." } },
      price: loaded.price,
    };
    expect(productPatchBody(baseline, edited)).toEqual({
      texts: { uz: { description: "Yangi tavsif." } },
    });
  });
});

describe("categories", () => {
  it("maps the recorded list", () => {
    const mapped = (categoriesFixture.results as ApiCategory[]).map(mapCategory);
    expect(mapped.map((c) => [c.slug, c.name.uz, c.position, c.productCount])).toEqual([
      ["serums", "Serumlar", 0, 20],
      ["cleansing", "Tozalash", 1, 55],
      ["moisturizing", "Namlantirish", 2, 92],
      ["sun", "Quyoshdan himoya", 3, 41],
      ["toners", "Tonerlar", 4, 36],
    ]);
    expect(mapped[0]).toMatchObject({
      isActive: true,
      name: { ru: "Сыворотки", en: "Serums" },
      createdAt: "2026-10-25T23:02:37+05:00",
    });
    // B-W1: `seo` filled per language, `seo_status` as the server sent it.
    expect(mapped[0]!.seo).toEqual(emptySeo());
    expect(mapped[0]!.seoStatus.ok).toBe(false);
    expect(mapped[0]!.seoStatus.issues[0]).toEqual({
      code: "image_missing",
      severity: "warning",
      language: null,
      message: "Kategoriya rasmi yo‘q: ijtimoiy tarmoqlarda umumiy rasm chiqadi.",
    });
  });

  it("builds the write bodies (slug only on create)", () => {
    const values = {
      slug: "masks",
      name: { uz: "Niqoblar", ru: "", en: "Masks" },
      isActive: false,
      seo: emptySeo(),
    };
    expect(categoryCreateBody(values)).toEqual({
      slug: "masks",
      name: { uz: "Niqoblar", ru: "", en: "Masks" },
      is_active: false,
      seo: emptySeo(),
    });
    expect(categoryPatchBody(values)).toEqual({
      name: { uz: "Niqoblar", ru: "", en: "Masks" },
      is_active: false,
      seo: emptySeo(),
    });
  });
});

describe("banners", () => {
  const values = {
    title: { uz: "Kuzgi chegirmalar", ru: "", en: "" },
    link: { kind: "product" as const, productId: "4", category: null, url: null },
    isActive: true,
    startsAt: null,
    endsAt: "2026-11-30T00:00:00+05:00",
  };

  it("maps the recorded banner", () => {
    expect(mapBanner(bannerFixture as ApiBanner)).toEqual({
      id: "1",
      title: { uz: "Kuzgi chegirmalar", ru: "", en: "" },
      imageUrl: "http://localhost:8001/media/banners/1/8349b8f7b347589a_1000.webp", // the 1000 px variant
      link: { kind: "product", productId: "4", category: null, url: null },
      isActive: true,
      startsAt: null,
      endsAt: "2026-11-30T00:00:00+05:00",
      position: 0,
      createdAt: "2026-10-26T00:49:05+05:00",
      updatedAt: "2026-10-26T00:49:05+05:00",
    });
  });

  it('builds the multipart body with dotted keys and "" for null', () => {
    const image = new File(["x"], "banner.png", { type: "image/png" });
    const form = bannerFormData(values, image);
    expect(Object.fromEntries([...form.entries()].filter(([k]) => k !== "image"))).toEqual({
      "title.uz": "Kuzgi chegirmalar",
      "title.ru": "",
      "title.en": "",
      "link.kind": "product",
      "link.product_id": "4",
      "link.category": "",
      "link.url": "",
      is_active: "true",
      starts_at: "",
      ends_at: "2026-11-30T00:00:00+05:00",
    });
    expect(form.get("image")).toBeInstanceOf(File);
    // A category link clears the product id even if the form still holds one.
    const category = bannerFormData({
      ...values,
      link: { kind: "category", productId: "4", category: "serums", url: null },
      isActive: false,
    });
    expect(category.get("link.product_id")).toBe("");
    expect(category.get("link.category")).toBe("serums");
    expect(category.get("is_active")).toBe("false");
    expect(category.has("image")).toBe(false);
  });

  it("builds the full JSON PATCH body without a baseline, with nested nulls", () => {
    expect(bannerPatchBody(null, values)).toEqual({
      title: { uz: "Kuzgi chegirmalar", ru: "", en: "" },
      link: { kind: "product", product_id: 4, category: null, url: null },
      is_active: true,
      starts_at: null,
      ends_at: "2026-11-30T00:00:00+05:00",
    });
    expect(
      bannerPatchBody(null, {
        ...values,
        link: { kind: "none", productId: "4", category: "serums", url: null },
      }).link,
    ).toEqual({ kind: "none", product_id: null, category: null, url: null });
    // Gap X-BANNER-URL: a URL link carries only the URL.
    expect(
      bannerPatchBody(null, {
        ...values,
        link: { kind: "url", productId: "4", category: null, url: "https://glowderma.uz/aksiya" },
      }).link,
    ).toEqual({
      kind: "url",
      product_id: null,
      category: null,
      url: "https://glowderma.uz/aksiya",
    });
    const urlForm = bannerFormData({
      ...values,
      link: { kind: "url", productId: null, category: "serums", url: "https://glowderma.uz/a" },
    });
    expect(urlForm.get("link.kind")).toBe("url");
    expect(urlForm.get("link.url")).toBe("https://glowderma.uz/a");
    expect(urlForm.get("link.category")).toBe("");
  });

  it("patches only the changed fields against the loaded banner (link left out when unchanged)", () => {
    // The banner links product 4, which has since been hidden: a title-only
    // edit or switching the banner off must not resend the link (the server
    // re-checks a sent product id against the active products).
    expect(bannerPatchBody(values, values)).toEqual({});
    expect(bannerPatchBody(values, { ...values, title: { ...values.title, ru: "Осень" } })).toEqual(
      { title: { ru: "Осень" } },
    );
    expect(bannerPatchBody(values, { ...values, isActive: false })).toEqual({
      is_active: false,
    });
    // The same instant spelled differently is not a change; clearing the end is.
    expect(bannerPatchBody(values, { ...values, endsAt: "2026-11-29T19:00:00Z" })).toEqual({});
    expect(bannerPatchBody(values, { ...values, endsAt: null })).toEqual({ ends_at: null });
    // A stale target of another kind is not a change; a new kind sends the whole link.
    expect(
      bannerPatchBody(
        { ...values, link: { kind: "none", productId: null, category: null, url: null } },
        { ...values, link: { kind: "none", productId: "4", category: null, url: null } },
      ),
    ).toEqual({});
    expect(
      bannerPatchBody(values, {
        ...values,
        link: { kind: "category", productId: "4", category: "serums", url: null },
      }),
    ).toEqual({ link: { kind: "category", product_id: null, category: "serums", url: null } });
  });

  it("puts only the changed fields next to a new image in a multipart PATCH", () => {
    const image = new File(["x"], "banner.png", { type: "image/png" });
    const form = bannerFormData({ ...values, isActive: false }, image, values);
    expect(Object.fromEntries([...form.entries()].filter(([k]) => k !== "image"))).toEqual({
      is_active: "false",
    });
    expect(form.get("image")).toBeInstanceOf(File);
    const relinked = bannerFormData(
      { ...values, link: { kind: "none", productId: null, category: null, url: null } },
      image,
      values,
    );
    expect(Object.fromEntries([...relinked.entries()].filter(([k]) => k !== "image"))).toEqual({
      "link.kind": "none",
      "link.product_id": "",
      "link.category": "",
      "link.url": "",
    });
  });
});

describe("jobs", () => {
  it("maps the recorded import job", () => {
    expect(mapJob(jobFixture as ApiJob)).toEqual({
      id: "1",
      kind: "billz_import",
      state: "succeeded",
      progress: { done: 248, total: 248 },
      result: { created: 0, updated: 248, unchanged: 0, newFromBillz: 0 },
      error: null,
      createdAt: "2026-10-24T12:03:00+05:00",
      startedAt: "2026-10-24T12:03:00+05:00",
      finishedAt: "2026-10-24T12:03:00+05:00",
    });
  });

  it("keeps a running job's progress and a failed job's error, and drops malformed extras", () => {
    const running = mapJob({
      ...(jobFixture as ApiJob),
      state: "running",
      progress: { done: 12, total: 248 },
      result: null,
      finished_at: null,
    });
    expect(running).toMatchObject({
      state: "running",
      progress: { done: 12, total: 248 },
      result: null,
    });
    const failed = mapJob({
      ...(jobFixture as ApiJob),
      state: "failed",
      progress: "n/a",
      result: { created: "3" },
      error: { code: "worker_lost", message: "Jarayon uzilib qoldi. Qayta urinib ko‘ring." },
    });
    expect(failed).toMatchObject({
      state: "failed",
      progress: null,
      result: null,
      error: { code: "worker_lost", message: "Jarayon uzilib qoldi. Qayta urinib ko‘ring." },
    });
  });
});

describe("Billz import results and failures (M3)", () => {
  it("keeps a full run's hidden count and leaves it out of a delta run", () => {
    const full = mapJob({
      ...(jobFixture as ApiJob),
      params: { mode: "full" },
      result: { created: 0, updated: 240, unchanged: 5, new_from_billz: 0, hidden: 3 },
    });
    expect(full.result).toEqual({
      created: 0,
      updated: 240,
      unchanged: 5,
      newFromBillz: 0,
      hidden: 3,
    });
    expect(mapJob(jobFixture as ApiJob).result).not.toHaveProperty("hidden");
    const odd = mapJob({
      ...(jobFixture as ApiJob),
      result: { created: 0, updated: 1, unchanged: 0, hidden: "3" },
    });
    expect(odd.result).not.toHaveProperty("hidden");
  });

  it("sends staff to the administrator when Billz refused the key", () => {
    const failed = mapJob({
      ...(jobFixture as ApiJob),
      state: "failed",
      result: null,
      error: {
        code: "billz_auth_failed",
        message: "Tashqi xizmat javob bermadi. Qayta urinib ko‘ring.",
      },
    });
    expect(failed.error).toEqual({ code: "billz_auth_failed", message: BILLZ_AUTH_FAILED_MESSAGE });
    expect(BILLZ_AUTH_FAILED_MESSAGE).toMatch(/administrator Billz kalitini tekshirishi kerak/);
    expect(BILLZ_AUTH_FAILED_MESSAGE).not.toMatch(/qayta urinib ko‘ring/i);
  });

  it("explains an incomplete listing instead of the generic provider message", () => {
    const failed = mapJob({
      ...(jobFixture as ApiJob),
      state: "failed",
      result: null,
      error: {
        code: "billz_listing_incomplete",
        message: "Tashqi xizmat javob bermadi. Qayta urinib ko‘ring.",
      },
    });
    expect(failed.error).toEqual({
      code: "billz_listing_incomplete",
      message: BILLZ_LISTING_INCOMPLETE_MESSAGE,
    });
    expect(BILLZ_LISTING_INCOMPLETE_MESSAGE).toMatch(/yashirilmadi/);
    // Billz down (provider_unavailable) and fake mode keep the backend's own text.
    const fake = mapJob({
      ...(jobFixture as ApiJob),
      state: "failed",
      result: null,
      error: {
        code: "billz_fake_mode",
        message: "Billz sinov rejimida: Billz ma’lumotlarini olib bo‘lmaydi.",
      },
    });
    expect(fake.error?.message).toBe("Billz sinov rejimida: Billz ma’lumotlarini olib bo‘lmaydi.");
  });
});

describe("exports", () => {
  it("parses the format with CSV as the default", () => {
    expect(parseExportFormat("xlsx")).toBe("xlsx");
    expect(parseExportFormat("csv")).toBe("csv");
    expect(parseExportFormat("pdf")).toBe("csv");
    expect(parseExportFormat(undefined)).toBe("csv");
  });

  it("keeps a safe upstream filename and falls back otherwise", () => {
    expect(
      exportFilename('attachment; filename="mahsulotlar-20261026-0025.csv"', "mahsulotlar", "csv"),
    ).toBe("mahsulotlar-20261026-0025.csv");
    expect(exportFilename("attachment; filename=bannerlar-1.xlsx", "bannerlar", "xlsx")).toBe(
      "bannerlar-1.xlsx",
    );
    // Wrong extension, path separators, header injection, non-ASCII, nothing.
    expect(exportFilename('attachment; filename="x.xlsx"', "mahsulotlar", "csv")).toBe(
      "mahsulotlar.csv",
    );
    expect(exportFilename('attachment; filename="../x.csv"', "mahsulotlar", "csv")).toBe(
      "mahsulotlar.csv",
    );
    expect(exportFilename('attachment; filename="a";x=".csv"', "mahsulotlar", "csv")).toBe(
      "mahsulotlar.csv",
    );
    expect(exportFilename('attachment; filename="a\r\nX: y.csv"', "mahsulotlar", "csv")).toBe(
      "mahsulotlar.csv",
    );
    expect(exportFilename('attachment; filename="mahsulotlar-é.csv"', "mahsulotlar", "csv")).toBe(
      "mahsulotlar.csv",
    );
    expect(exportFilename(null, "kategoriyalar", "xlsx")).toBe("kategoriyalar.xlsx");
    expect(contentDisposition("mahsulotlar.csv")).toBe('attachment; filename="mahsulotlar.csv"');
  });
});
