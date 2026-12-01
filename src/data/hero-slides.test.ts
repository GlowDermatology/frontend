import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { StaffSession, VerifyStaffOptions } from "./auth";

/**
 * Hero slides (admin contract §2.22): the mapper, the actions against the API (paths, bodies,
 * revalidation, refusals) and the demo source's rules (draft and live copies, publish, statuses, order).
 */

const verifyStaff = vi.fn<(options?: VerifyStaffOptions) => Promise<StaffSession>>();
const refresh = vi.fn();
const updateTag = vi.fn();
const apiFetch = vi.fn();

vi.mock("next/server", () => ({ connection: vi.fn(async () => undefined) }));
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: () => undefined }),
  headers: async () => new Headers(),
}));
vi.mock("next/cache", () => ({
  refresh: () => refresh(),
  updateTag: (tag: string) => updateTag(tag),
}));
vi.mock("./auth", () => ({
  verifyStaff: (options?: VerifyStaffOptions) => verifyStaff(options),
  requireApiToken: async () => "t",
}));
vi.mock("./mock/delay", () => ({ delay: async () => undefined }));
vi.mock("./api/client", () => ({
  apiFetch: (...args: unknown[]) => apiFetch(...args),
  cachedGet: vi.fn(),
  apiFetchRaw: vi.fn(),
  buildQuery: () => "",
}));

import { heroSlideChanges, heroSlideValues } from "@/domain/hero-admin";

import { ApiError } from "./api/errors";
import { heroSlidePatchBody, mapHeroSlide } from "./api/mappers";
import type { ApiHeroContent, ApiHeroSlide } from "./api/types";
import {
  createHeroSlide,
  deleteHeroSlide,
  removeHeroSlidePicture,
  reorderHeroSlides,
  setHeroSlidePicture,
  transitionHeroSlide,
  updateHeroSlide,
} from "./hero-slides.actions";
import { PRODUCTS } from "./mock/catalog";
import { getHeroSlides, resetHeroSlides } from "./mock/hero-slides";

const KEY = "6f1c2a0e-9b8d-4c37-8a1e-2f3b4c5d6e7f";
const CSRF = "csrf-token";
const HOSTS = ["media.test"];
const originalSource = process.env.GLOWDERMA_DATA_SOURCE;
const originalHosts = process.env.GLOWDERMA_MEDIA_HOSTS;
const respond = (status: number, data: unknown) => ({ status, data, headers: new Headers() });

const API_CONTENT: ApiHeroContent = {
  image_url: "https://media.test/hero/4/abc.webp",
  image_width: 2000,
  image_height: 1600,
  image_mobile_url: null,
  image_mobile_width: null,
  image_mobile_height: null,
  layout: "clinical",
  tone: "ivory",
  overlay: 55,
  headline: { uz: "Toza teri", ru: "Чистая кожа", en: "" },
  subtitle: { uz: "", ru: "", en: "" },
  badge: { uz: "Yangi" },
  benefits: [
    { icon: "droplet", text: { uz: "Namlaydi", ru: "", en: "" } },
    { icon: "rocket" as never, text: { uz: "Tez", ru: "", en: "" } },
  ],
};

const API_SLIDE: ApiHeroSlide = {
  id: 4,
  status: "published",
  position: 2,
  starts_at: null,
  ends_at: "2026-12-31T23:59:00+05:00",
  published_at: "2026-11-20T10:00:00+05:00",
  created_at: "2026-11-19T10:00:00+05:00",
  updated_at: "2026-11-21T10:00:00+05:00",
  created_by: "Admin",
  updated_by: "",
  product: {
    id: 12,
    name: "Serum",
    price: 265000,
    image_url: "https://elsewhere.test/p.webp",
    visible: false,
    card: null,
  },
  draft: { ...API_CONTENT, image_mobile_url: "https://elsewhere.test/m.webp", overlay: 400 },
  live: API_CONTENT,
  has_changes: true,
  showing: false,
  issue: "product_hidden",
};

beforeEach(() => {
  apiFetch.mockReset();
  refresh.mockReset();
  updateTag.mockReset();
  verifyStaff.mockResolvedValue({ ok: true, mode: "mock" });
  process.env.GLOWDERMA_MEDIA_HOSTS = HOSTS.join(",");
});

afterEach(() => {
  if (originalSource === undefined) delete process.env.GLOWDERMA_DATA_SOURCE;
  else process.env.GLOWDERMA_DATA_SOURCE = originalSource;
  if (originalHosts === undefined) delete process.env.GLOWDERMA_MEDIA_HOSTS;
  else process.env.GLOWDERMA_MEDIA_HOSTS = originalHosts;
});

describe("the hero slide mapper", () => {
  it("maps both copies, keeping only pictures the panel may load", () => {
    const slide = mapHeroSlide(API_SLIDE, HOSTS)!;
    expect(slide).toMatchObject({
      id: "4",
      status: "published",
      position: 2,
      startsAt: null,
      endsAt: "2026-12-31T23:59:00+05:00",
      createdBy: "Admin",
      updatedBy: null,
      hasChanges: true,
      showing: false,
      issue: "product_hidden",
      product: {
        id: "12",
        name: "Serum",
        price: 265000,
        imageUrl: null,
        visible: false,
        card: null,
      },
    });
    expect(slide.live).toEqual({
      image: { src: "https://media.test/hero/4/abc.webp", width: 2000, height: 1600 },
      imageMobile: null,
      layout: "clinical",
      tone: "ivory",
      overlay: 55,
      headline: { uz: "Toza teri", ru: "Чистая кожа", en: "" },
      subtitle: { uz: "", ru: "", en: "" },
      badge: { uz: "Yangi", ru: "", en: "" },
      // An icon this build does not draw drops its benefit.
      benefits: [{ icon: "droplet", text: { uz: "Namlaydi", ru: "", en: "" } }],
    });
    // Another host's picture is not drawn; a wild overlay is clamped.
    expect(slide.draft.imageMobile).toBeNull();
    expect(slide.draft.overlay).toBe(100);
  });

  it("drops an unsized picture, an unknown status and an unknown issue", () => {
    const unsized = mapHeroSlide(
      { ...API_SLIDE, live: null, draft: { ...API_CONTENT, image_width: null } },
      HOSTS,
    )!;
    expect(unsized.draft.image).toBeNull();
    expect(unsized.live).toBeNull();
    expect(mapHeroSlide({ ...API_SLIDE, status: "retired" as never }, HOSTS)).toBeNull();
    expect(mapHeroSlide({ ...API_SLIDE, issue: "odd" as never }, HOSTS)?.issue).toBeNull();
    const odd = mapHeroSlide(
      { ...API_SLIDE, draft: { ...API_CONTENT, layout: "wide" as never, tone: "x" as never } },
      HOSTS,
    )!;
    expect(odd.draft).toMatchObject({ layout: "editorial_left", tone: "espresso" });
  });

  it("maps the product's customer card for the preview", () => {
    const card = {
      id: 12,
      slug: "serum",
      name: "Ducray Serum",
      volume: "30 ml",
      price: 265000,
      promo: true,
      category: null,
      main_image_url: "https://media.test/p/12.webp",
      available: 3,
      stock_status: "in_stock",
      brand: { slug: "ducray", name: "Ducray" },
    };
    const slide = mapHeroSlide(
      { ...API_SLIDE, product: { ...API_SLIDE.product, visible: true, card: card as never } },
      HOSTS,
    )!;
    expect(slide.product.card).toMatchObject({
      id: 12,
      segment: "serum",
      name: "Ducray Serum",
      price: 265000,
      image: "https://media.test/p/12.webp",
      inStock: true,
      brand: "Ducray",
    });
  });

  it("sends only what a save changed", () => {
    const slide = mapHeroSlide(API_SLIDE, HOSTS)!;
    const before = heroSlideValues(slide);
    expect(heroSlidePatchBody(heroSlideChanges(before, before))).toEqual({});
    const after = {
      ...before,
      overlay: 20,
      headline: { ...before.headline, en: " Clear skin " },
      benefits: [...before.benefits, { icon: "leaf" as const, text: { uz: "", ru: "x", en: "" } }],
      endsAt: null,
    };
    // A benefit without an Uzbek text would be dropped by the server: the list is unchanged.
    expect(heroSlidePatchBody(heroSlideChanges(before, after))).toEqual({
      overlay: 20,
      headline: { en: "Clear skin" },
      ends_at: null,
    });
    expect(
      heroSlidePatchBody(heroSlideChanges(before, { ...before, productId: "9", benefits: [] })),
    ).toEqual({ product_id: 9, benefits: [] });
  });
});

describe("hero slide actions — api mode", () => {
  beforeEach(() => {
    process.env.GLOWDERMA_DATA_SOURCE = "api";
    verifyStaff.mockResolvedValue({ ok: true, mode: "api", token: "t", sid: null });
  });

  it("creates a draft and revalidates the storefront home", async () => {
    apiFetch.mockResolvedValueOnce(respond(201, { ...API_SLIDE, status: "draft", live: null }));
    const result = await createHeroSlide(
      { productId: "12", layout: "spotlight", tone: "espresso" },
      KEY,
      CSRF,
    );
    expect(result).toMatchObject({ ok: true, data: { id: "4", status: "draft" } });
    const [path, init] = apiFetch.mock.calls[0]!;
    expect(path).toBe("/api/v1/admin/hero-slides/");
    expect(init).toMatchObject({
      method: "POST",
      body: { product_id: 12, layout: "spotlight", tone: "espresso" },
      idempotencyKey: KEY,
    });
    expect(updateTag).toHaveBeenCalledWith("shop:home");
    expect(refresh).toHaveBeenCalled();
  });

  it("PATCHes the changes; nothing changed reads the slide without a write", async () => {
    apiFetch.mockResolvedValue(respond(200, API_SLIDE));
    await updateHeroSlide("4", { headline: { uz: "Yangi" }, endsAt: null }, KEY, CSRF);
    expect(apiFetch.mock.calls[0]).toEqual([
      "/api/v1/admin/hero-slides/4/",
      expect.objectContaining({
        method: "PATCH",
        body: { headline: { uz: "Yangi" }, ends_at: null },
        idempotencyKey: KEY,
      }),
    ]);
    expect(updateTag).toHaveBeenCalledTimes(1);
    expect((await updateHeroSlide("4", {}, KEY, CSRF)).ok).toBe(true);
    expect(apiFetch.mock.calls[1]![1]).not.toHaveProperty("method");
    expect(updateTag).toHaveBeenCalledTimes(1);
  });

  it("refuses a bad patch before the round trip, naming the field", async () => {
    const long = await updateHeroSlide("4", { headline: { uz: "x".repeat(61) } }, KEY, CSRF);
    expect(long).toMatchObject({ ok: false });
    expect(Object.keys((!long.ok && long.fieldErrors) || {})).toEqual(["headline.uz"]);
    expect(await updateHeroSlide("4", { overlay: 140 }, KEY, CSRF)).toMatchObject({ ok: false });
    expect(await updateHeroSlide("4", { status: "published" } as never, KEY, CSRF)).toMatchObject({
      ok: false,
    });
    expect(apiFetch).not.toHaveBeenCalled();
  });

  it("maps the server's field errors to the form's names", async () => {
    apiFetch.mockRejectedValueOnce(
      new ApiError(400, {
        code: "validation_error",
        message: "Maydonlarni tekshiring.",
        errors: [{ field: "ends_at", code: "invalid", message: "Tugash vaqti noto‘g‘ri." }],
        request_id: "r",
      }),
    );
    expect(
      await updateHeroSlide("4", { endsAt: "2026-01-01T00:00:00+05:00" }, KEY, CSRF),
    ).toMatchObject({ ok: false, fieldErrors: { endsAt: "Tugash vaqti noto‘g‘ri." } });
    expect(updateTag).not.toHaveBeenCalled();
  });

  it("uploads a picture as multipart with its shape and crop", async () => {
    apiFetch.mockResolvedValueOnce(respond(200, API_SLIDE));
    const form = new FormData();
    form.set("image", new File([new Uint8Array(8)], "a.png", { type: "image/png" }));
    form.set("shape", "mobile");
    form.set("crop", JSON.stringify([0.1, 0, 0.5, 0.9]));
    form.set("width", "3000");
    expect((await setHeroSlidePicture("4", form, KEY, CSRF)).ok).toBe(true);
    const [path, init] = apiFetch.mock.calls[0]!;
    expect(path).toBe("/api/v1/admin/hero-slides/4/picture/");
    expect(init).toMatchObject({ method: "PUT", idempotencyKey: KEY });
    const sent = init.formData as FormData;
    expect([...sent.keys()].sort()).toEqual(["crop", "image", "shape"]);
    expect(sent.get("shape")).toBe("mobile");
    expect(sent.get("crop")).toBe("[0.1,0,0.5,0.9]");
    expect(updateTag).toHaveBeenCalledWith("shop:home");
  });

  it("refuses a file that is not a picture, a bad shape and a broken crop", async () => {
    const form = new FormData();
    form.set("image", new File(["x"], "a.txt", { type: "text/plain" }));
    form.set("shape", "desktop");
    const text = await setHeroSlidePicture("4", form, KEY, CSRF);
    expect(Object.keys((!text.ok && text.fieldErrors) || {})).toEqual(["image"]);
    form.set("image", new File([new Uint8Array(8)], "a.png", { type: "image/png" }));
    form.set("crop", "[1,2");
    const crop = await setHeroSlidePicture("4", form, KEY, CSRF);
    expect(Object.keys((!crop.ok && crop.fieldErrors) || {})).toEqual(["crop"]);
    form.delete("crop");
    form.set("shape", "square");
    expect(await setHeroSlidePicture("4", form, KEY, CSRF)).toMatchObject({ ok: false });
    expect(apiFetch).not.toHaveBeenCalled();
  });

  it("removes a picture, runs the transitions, deletes and reorders", async () => {
    apiFetch.mockResolvedValue(respond(200, API_SLIDE));
    await removeHeroSlidePicture("4", "mobile", KEY, CSRF);
    expect(apiFetch.mock.calls[0]).toEqual([
      "/api/v1/admin/hero-slides/4/picture/",
      expect.objectContaining({ method: "DELETE", query: { shape: "mobile" } }),
    ]);
    for (const action of ["publish", "unpublish", "discard", "archive", "restore"]) {
      apiFetch.mockClear();
      expect((await transitionHeroSlide("4", action, KEY, CSRF)).ok).toBe(true);
      expect(apiFetch.mock.calls[0]).toEqual([
        `/api/v1/admin/hero-slides/4/${action}/`,
        expect.objectContaining({ method: "POST", idempotencyKey: KEY }),
      ]);
    }
    expect(await transitionHeroSlide("4", "destroy", KEY, CSRF)).toMatchObject({ ok: false });
    apiFetch.mockClear();
    apiFetch.mockResolvedValueOnce(respond(204, undefined));
    expect(await deleteHeroSlide("4", KEY, CSRF)).toEqual({ ok: true, data: { id: "4" } });
    expect(apiFetch.mock.calls[0]![1]).toMatchObject({ method: "DELETE" });
    apiFetch.mockResolvedValueOnce(respond(200, { results: [API_SLIDE] }));
    const order = await reorderHeroSlides(["4", "2"], KEY, CSRF);
    expect(order.ok && order.data.map((slide) => slide.id)).toEqual(["4"]);
    expect(apiFetch.mock.calls[1]).toEqual([
      "/api/v1/admin/hero-slides/order/",
      expect.objectContaining({ method: "PUT", body: { ids: [4, 2] } }),
    ]);
    // 1 picture removal + 5 transitions + delete + order
    expect(updateTag).toHaveBeenCalledTimes(8);
  });

  it("maps publish refusals and conflicts, without revalidating", async () => {
    apiFetch.mockRejectedValueOnce(
      new ApiError(400, {
        code: "validation_error",
        message: "Maydonlarni tekshiring.",
        errors: [
          { field: "image", code: "required", message: "5:4 rasm kerak." },
          { field: "headline.uz", code: "required", message: "Sarlavha kerak." },
        ],
        request_id: "r",
      }),
    );
    expect(await transitionHeroSlide("4", "publish", KEY, CSRF)).toMatchObject({
      ok: false,
      fieldErrors: { image: "5:4 rasm kerak.", "headline.uz": "Sarlavha kerak." },
    });
    apiFetch.mockRejectedValueOnce(
      new ApiError(409, {
        code: "hero_slide_published",
        message: "E’lon qilingan slayd o‘chirilmaydi.",
        errors: [],
        request_id: "r",
      }),
    );
    expect(await deleteHeroSlide("4", KEY, CSRF)).toMatchObject({
      ok: false,
      code: "hero_slide_published",
    });
    expect(updateTag).not.toHaveBeenCalled();
  });
});

describe("hero slides — mock mode", () => {
  const picture = (shape: string, extra: Record<string, string> = {}) => {
    const form = new FormData();
    form.set("image", new File([new Uint8Array(8)], "a.png", { type: "image/png" }));
    form.set("shape", shape);
    for (const [key, value] of Object.entries(extra)) form.set(key, value);
    return form;
  };
  const product = PRODUCTS.find((row) => row.status === "active")!;

  beforeEach(() => {
    process.env.GLOWDERMA_DATA_SOURCE = "mock";
    resetHeroSlides();
  });

  it("starts with a published slide and a draft, in the carousel's order", async () => {
    const slides = await getHeroSlides(false);
    expect(slides.map((slide) => [slide.position, slide.status])).toEqual([
      [1, "published"],
      [2, "draft"],
    ]);
    expect(slides[0]).toMatchObject({ showing: true, hasChanges: false, issue: null });
    expect(slides[0]!.product.card).not.toBeNull();
    expect(await getHeroSlides(true)).toEqual([]);
  });

  it("publishes only with the 5:4 picture and the Uzbek headline", async () => {
    const created = await createHeroSlide(
      { productId: product.id, layout: "spotlight", tone: "ivory" },
      KEY,
      CSRF,
    );
    if (!created.ok) throw new Error(created.error);
    const { id } = created.data;
    expect(created.data).toMatchObject({ status: "draft", position: 3, live: null });
    expect(created.data.draft).toMatchObject({ layout: "spotlight", tone: "ivory", image: null });
    expect(await transitionHeroSlide(id, "publish", KEY, CSRF)).toMatchObject({
      ok: false,
      fieldErrors: { image: expect.any(String), "headline.uz": expect.any(String) },
    });
    await updateHeroSlide(id, { headline: { ru: "Только русский" } }, KEY, CSRF);
    expect((await setHeroSlidePicture(id, picture("mobile"), KEY, CSRF)).ok).toBe(true);
    const still = await transitionHeroSlide(id, "publish", KEY, CSRF);
    expect(Object.keys((!still.ok && still.fieldErrors) || {})).toEqual(["image", "headline.uz"]);
    await setHeroSlidePicture(id, picture("desktop"), KEY, CSRF);
    await updateHeroSlide(id, { headline: { uz: "Sarlavha" } }, KEY, CSRF);
    const published = await transitionHeroSlide(id, "publish", KEY, CSRF);
    expect(published).toMatchObject({
      ok: true,
      data: { status: "published", hasChanges: false, showing: true },
    });
    expect(published.ok && published.data.live?.headline).toEqual({
      uz: "Sarlavha",
      ru: "Только русский",
      en: "",
    });
    // The demo never revalidates or refreshes: its lists live in the client.
    expect(updateTag).not.toHaveBeenCalled();
    expect(refresh).not.toHaveBeenCalled();
  });

  it("keeps the live copy until the draft is published again, and discards", async () => {
    const [live] = await getHeroSlides(false);
    const id = live!.id;
    const edited = await updateHeroSlide(
      id,
      { headline: { uz: "Boshqa sarlavha" }, overlay: 10, benefits: [] },
      KEY,
      CSRF,
    );
    expect(edited).toMatchObject({ ok: true, data: { hasChanges: true, status: "published" } });
    expect(edited.ok && edited.data.live?.headline.uz).toBe(live!.live!.headline.uz);
    expect(edited.ok && edited.data.draft.headline.uz).toBe("Boshqa sarlavha");
    const removed = await removeHeroSlidePicture(id, "desktop", KEY, CSRF);
    expect(removed.ok && removed.data.draft.image).toBeNull();
    expect(removed.ok && removed.data.live?.image).not.toBeNull();
    const discarded = await transitionHeroSlide(id, "discard", KEY, CSRF);
    expect(discarded).toMatchObject({ ok: true, data: { hasChanges: false } });
    expect(discarded.ok && discarded.data.draft).toEqual(live!.live);
  });

  it("applies the dates at once and refuses an end before the start", async () => {
    const [live] = await getHeroSlides(false);
    const later = await updateHeroSlide(
      live!.id,
      { startsAt: "2999-01-01T00:00:00+05:00" },
      KEY,
      CSRF,
    );
    expect(later).toMatchObject({
      ok: true,
      data: { showing: false, issue: "scheduled", hasChanges: false },
    });
    expect(
      await updateHeroSlide(live!.id, { endsAt: "2998-01-01T00:00:00+05:00" }, KEY, CSRF),
    ).toMatchObject({ ok: false, fieldErrors: { endsAt: expect.any(String) } });
    const ended = await updateHeroSlide(
      live!.id,
      { startsAt: null, endsAt: "2001-01-01T00:00:00+05:00" },
      KEY,
      CSRF,
    );
    expect(ended).toMatchObject({ ok: true, data: { showing: false, issue: "ended" } });
  });

  it("checks a crop against the photo when its size is known", async () => {
    const [, draft] = await getHeroSlides(false);
    const size = { width: "3000", height: "2000" };
    expect(
      await setHeroSlidePicture(
        draft!.id,
        picture("desktop", { ...size, crop: "[0,0,0.2,0.24]" }),
        KEY,
        CSRF,
      ),
    ).toMatchObject({ ok: false, fieldErrors: { image: expect.any(String) } });
    expect(
      await setHeroSlidePicture(
        draft!.id,
        picture("desktop", { ...size, crop: "[0,0,0.5,0.5]" }),
        KEY,
        CSRF,
      ),
    ).toMatchObject({ ok: false, fieldErrors: { crop: expect.any(String) } });
    const stored = await setHeroSlidePicture(
      draft!.id,
      picture("desktop", { ...size, crop: "[0,0,0.5,0.6]" }),
      KEY,
      CSRF,
    );
    expect(stored.ok && stored.data.draft.image).toMatchObject({ width: 2000, height: 1600 });
  });

  it("unpublishes, archives, restores last, and deletes only what is not published", async () => {
    const [live, draft] = await getHeroSlides(false);
    expect(await deleteHeroSlide(live!.id, KEY, CSRF)).toMatchObject({
      ok: false,
      code: "hero_slide_published",
    });
    expect(await transitionHeroSlide(draft!.id, "unpublish", KEY, CSRF)).toMatchObject({
      ok: false,
      code: "hero_slide_not_published",
    });
    expect(await transitionHeroSlide(draft!.id, "discard", KEY, CSRF)).toMatchObject({
      ok: false,
      code: "hero_slide_not_published",
    });
    const off = await transitionHeroSlide(live!.id, "unpublish", KEY, CSRF);
    expect(off).toMatchObject({ ok: true, data: { status: "draft", showing: false } });
    expect(off.ok && off.data.draft.headline.uz).toBe(live!.draft.headline.uz);
    const archived = await transitionHeroSlide(live!.id, "archive", KEY, CSRF);
    expect(archived).toMatchObject({ ok: true, data: { status: "archived" } });
    expect((await getHeroSlides(false)).map((slide) => slide.id)).toEqual([draft!.id]);
    expect((await getHeroSlides(true)).map((slide) => slide.id)).toEqual([live!.id]);
    expect(await transitionHeroSlide(live!.id, "publish", KEY, CSRF)).toMatchObject({
      ok: false,
      code: "hero_slide_archived",
    });
    const restored = await transitionHeroSlide(live!.id, "restore", KEY, CSRF);
    expect(restored).toMatchObject({ ok: true, data: { status: "draft" } });
    expect((await getHeroSlides(false)).map((slide) => slide.id)).toEqual([draft!.id, live!.id]);
    expect(await deleteHeroSlide(draft!.id, KEY, CSRF)).toEqual({
      ok: true,
      data: { id: draft!.id },
    });
    expect(await deleteHeroSlide("999", KEY, CSRF)).toMatchObject({ ok: false, code: "not_found" });
  });

  it("reorders the whole working list or nothing", async () => {
    const [first, second] = await getHeroSlides(false);
    const swapped = await reorderHeroSlides([second!.id, first!.id], KEY, CSRF);
    expect(swapped.ok && swapped.data.map((slide) => slide.id)).toEqual([second!.id, first!.id]);
    expect(await reorderHeroSlides([first!.id], KEY, CSRF)).toMatchObject({
      ok: false,
      fieldErrors: { ids: expect.any(String) },
    });
    expect(await reorderHeroSlides([first!.id, first!.id], KEY, CSRF)).toMatchObject({ ok: false });
    expect((await getHeroSlides(false)).map((slide) => slide.id)).toEqual([second!.id, first!.id]);
  });

  it("refuses a hidden or unknown product and more than three benefits", async () => {
    expect(
      await createHeroSlide({ productId: "999999", layout: "clinical", tone: "ivory" }, KEY, CSRF),
    ).toMatchObject({ ok: false, fieldErrors: { productId: expect.any(String) } });
    const [live] = await getHeroSlides(false);
    const benefit = { icon: "leaf" as const, text: { uz: "Bir", ru: "", en: "" } };
    expect(
      await updateHeroSlide(
        live!.id,
        { benefits: [benefit, benefit, benefit, benefit] },
        KEY,
        CSRF,
      ),
    ).toMatchObject({ ok: false });
    const kept = await updateHeroSlide(
      live!.id,
      { benefits: [benefit, { icon: "sun", text: { uz: " ", ru: "Да", en: "" } }] },
      KEY,
      CSRF,
    );
    expect(kept.ok && kept.data.draft.benefits).toEqual([benefit]);
  });
});
