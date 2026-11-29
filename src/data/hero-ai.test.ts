import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { StaffSession, VerifyStaffOptions } from "./auth";

/**
 * The AI's part in hero slides (admin contract §2.22): the job mappers, the actions against the API
 * (paths, bodies, the server's 409s) and the demo source's deterministic jobs.
 */

const verifyStaff = vi.fn<(options?: VerifyStaffOptions) => Promise<StaffSession>>();
const refresh = vi.fn();
const updateTag = vi.fn();
const apiFetch = vi.fn();
const getProduct = vi.fn();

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
vi.mock("./products", () => ({ getProduct: (id: string) => getProduct(id) }));
vi.mock("./mock/delay", () => ({ delay: async () => undefined }));
vi.mock("./api/client", () => ({
  apiFetch: (...args: unknown[]) => apiFetch(...args),
  cachedGet: vi.fn(),
  apiFetchRaw: vi.fn(),
  buildQuery: () => "",
}));

import { acceptAssistantJob, pollAssistantJob } from "./assistant.actions";
import { ApiError } from "./api/errors";
import { mapAssistantJob } from "./api/mappers/assistant";
import { mapSceneJob } from "./api/mappers/scenes";
import type { ApiAssistantJob, ApiSceneJob } from "./api/types";
import {
  applyHeroPicture,
  listHeroProductPhotos,
  startHeroPicture,
  startHeroText,
} from "./hero-slides.actions";
import { PRODUCTS } from "./mock/catalog";
import { resetHeroAi } from "./mock/hero-ai";
import { getHeroSlides, resetHeroSlides } from "./mock/hero-slides";
import { discardSceneJob, pollSceneJob } from "./scenes.actions";

const KEY = "6f1c2a0e-9b8d-4c37-8a1e-2f3b4c5d6e7f";
const CSRF = "csrf-token";
const originalSource = process.env.GLOWDERMA_DATA_SOURCE;
const respond = (status: number, data: unknown) => ({ status, data, headers: new Headers() });

const API_TEXT_JOB = {
  id: 31,
  product_id: 1,
  mode: "hero",
  languages: ["uz", "ru"],
  keys: ["hero.uz.headline", "hero.icon.1"],
  state: "succeeded",
  outcome: "pending",
  result: {
    suggestions: [
      {
        key: "hero.uz.headline",
        current: "",
        suggested: "[fake] hero.uz.headline",
        warnings: ["unsupported_claim", "from_the_future"],
        origin: "ai",
        checked: false,
        max_length: 60,
      },
    ],
    warnings: [
      { code: "rejected", key: "hero.icon.1", reason: "unknown_icon" },
      { code: "skipped", key: "hero.ru.headline", reason: "No facts." },
    ],
  },
  error: null,
  applied_keys: [],
  created_at: "2026-11-29T10:00:00Z",
  finished_at: "2026-11-29T10:00:05Z",
} as unknown as ApiAssistantJob;

const API_PICTURE_JOB = {
  id: 77,
  product_id: 1,
  source_image_id: 4,
  kind: "hero",
  template: { key: "spa", name: "Spa" },
  state: "succeeded",
  outcome: "pending",
  progress: null,
  result: {
    url: "http://m/scene-candidates/77.webp",
    overlay_url: null,
    product_box: null,
    crops: {},
    generated_inside_pct: "0",
    occluded_pct: "0",
  },
  error: null,
  warnings: [],
  banner: null,
  hero: { slide_id: 9, shape: "mobile", layout: "clinical", image_id: 4 },
  accepted_image_id: null,
  created_at: "2026-11-29T10:00:00Z",
  finished_at: "2026-11-29T10:00:30Z",
  expires_at: "2026-12-02T10:00:30Z",
  created_by: { id: 1, display_name: "Admin" },
} as unknown as ApiSceneJob;

const conflict = (code: string, message: string) =>
  new ApiError(409, { code, message, errors: [], request_id: "r" });

beforeEach(() => {
  apiFetch.mockReset();
  refresh.mockReset();
  updateTag.mockReset();
  getProduct.mockReset();
  verifyStaff.mockResolvedValue({ ok: true, mode: "mock" });
});

afterEach(() => {
  if (originalSource === undefined) delete process.env.GLOWDERMA_DATA_SOURCE;
  else process.env.GLOWDERMA_DATA_SOURCE = originalSource;
});

describe("the job mappers", () => {
  it("maps a hero text job: its mode, known warnings and the notes", () => {
    const job = mapAssistantJob(API_TEXT_JOB);
    expect(job).toMatchObject({ id: "31", mode: "hero", productId: "1", outcome: "pending" });
    expect(job.result?.suggestions).toEqual([
      {
        key: "hero.uz.headline",
        current: "",
        suggested: "[fake] hero.uz.headline",
        warnings: ["unsupported_claim"],
        origin: "ai",
        checked: false,
        maxLength: 60,
      },
    ]);
    expect(job.result?.notes.keys).toEqual([
      { key: "hero.icon.1", kind: "rejected", reason: "unknown_icon" },
      { key: "hero.ru.headline", kind: "skipped", reason: "No facts." },
    ]);
  });

  it("maps a hero picture job's slide, shape and layout; other jobs have none", () => {
    const job = mapSceneJob(API_PICTURE_JOB);
    expect(job.hero).toEqual({ slideId: "9", shape: "mobile", layout: "clinical", imageId: "4" });
    expect(job.result?.url).toBe("http://m/scene-candidates/77.webp");
    expect(mapSceneJob({ ...API_PICTURE_JOB, hero: null }).hero).toBeNull();
    expect(mapSceneJob({ ...API_PICTURE_JOB, hero: { shape: "square" } as never }).hero).toBeNull();
  });
});

describe("hero AI actions — api mode", () => {
  beforeEach(() => {
    process.env.GLOWDERMA_DATA_SOURCE = "api";
    verifyStaff.mockResolvedValue({ ok: true, mode: "api", token: "t", sid: null });
  });

  it("starts a text job with the form's values, narrowed when asked, without refreshing", async () => {
    apiFetch.mockResolvedValue(respond(202, { job: API_TEXT_JOB }));
    const current = { "hero.uz.headline": "Bor", "hero.icon.1": "leaf" };
    const all = await startHeroText("9", { languages: [], parts: [], current }, KEY, CSRF);
    expect(all).toMatchObject({ ok: true, data: { id: "31", mode: "hero" } });
    expect(apiFetch.mock.calls[0]).toEqual([
      "/api/v1/admin/assistant/hero-text/",
      expect.objectContaining({
        method: "POST",
        body: { slide_id: 9, current },
        idempotencyKey: KEY,
      }),
    ]);
    await startHeroText("9", { languages: ["ru"], parts: ["benefit2"], current: {} }, KEY, CSRF);
    expect(apiFetch.mock.calls[1]![1].body).toEqual({
      slide_id: 9,
      languages: ["ru"],
      parts: ["benefit2"],
      current: {},
    });
    expect(refresh).not.toHaveBeenCalled();
    expect(updateTag).not.toHaveBeenCalled();
  });

  it("answers the server's 409s with their own message and code", async () => {
    for (const code of [
      "hero_text_no_facts",
      "assistant_busy",
      "assistant_disabled",
      "assistant_not_configured",
      "budget_exceeded",
      "daily_limit_exceeded",
    ]) {
      apiFetch.mockRejectedValueOnce(conflict(code, `Xabar: ${code}`));
      expect(
        await startHeroText("9", { languages: [], parts: [], current: {} }, KEY, CSRF),
      ).toEqual({ ok: false, error: `Xabar: ${code}`, code });
    }
  });

  it("refuses an unknown part, a foreign key and a bad slide before the round trip", async () => {
    const input = { languages: [], parts: [], current: {} };
    expect(await startHeroText("9", { ...input, parts: ["benefit4"] }, KEY, CSRF)).toMatchObject({
      ok: false,
    });
    expect(
      await startHeroText("9", { ...input, current: { "texts.uz.name": "x" } }, KEY, CSRF),
    ).toMatchObject({ ok: false });
    expect(await startHeroText("abc", input, KEY, CSRF)).toMatchObject({ ok: false });
    expect(apiFetch).not.toHaveBeenCalled();
  });

  it("lists the product's saved photos, the main one first", async () => {
    getProduct.mockResolvedValueOnce({
      images: [
        { id: "4", src: "http://m/p/4.webp" },
        { id: "local-1", src: "blob:x" },
        { id: "6" },
        { id: "7", src: "http://m/p/7.webp" },
      ],
    });
    expect(await listHeroProductPhotos("1", CSRF)).toEqual({
      ok: true,
      data: [
        { id: "4", url: "http://m/p/4.webp", main: true },
        { id: "7", url: "http://m/p/7.webp", main: false },
      ],
    });
    getProduct.mockResolvedValueOnce(null);
    expect(await listHeroProductPhotos("1", CSRF)).toEqual({ ok: true, data: [] });
  });

  it("starts a picture from a template or a typed scene, with the chosen photo", async () => {
    apiFetch.mockResolvedValue(respond(202, API_PICTURE_JOB));
    const started = await startHeroPicture(
      { slideId: "9", shape: "mobile", imageId: "4", templateId: "5" },
      KEY,
      CSRF,
    );
    expect(started).toMatchObject({ ok: true, data: { id: "77", hero: { shape: "mobile" } } });
    expect(apiFetch.mock.calls[0]).toEqual([
      "/api/v1/admin/scenes/hero-pictures/",
      expect.objectContaining({
        method: "POST",
        body: { slide_id: 9, shape: "mobile", image_id: 4, template_id: 5 },
        idempotencyKey: KEY,
      }),
    ]);
    await startHeroPicture(
      { slideId: "9", shape: "desktop", customPrompt: "  marmar   stol " },
      KEY,
      CSRF,
    );
    expect(apiFetch.mock.calls[1]![1].body).toEqual({
      slide_id: 9,
      shape: "desktop",
      custom_prompt: "marmar stol",
    });
    expect(refresh).not.toHaveBeenCalled();
  });

  it("needs exactly one of a template and a typed scene", async () => {
    expect(await startHeroPicture({ slideId: "9", shape: "desktop" }, KEY, CSRF)).toMatchObject({
      ok: false,
    });
    expect(
      await startHeroPicture(
        { slideId: "9", shape: "desktop", templateId: "5", customPrompt: "marmar stol" },
        KEY,
        CSRF,
      ),
    ).toMatchObject({ ok: false });
    expect(
      await startHeroPicture({ slideId: "9", shape: "desktop", customPrompt: "a" }, KEY, CSRF),
    ).toMatchObject({ ok: false });
    expect(apiFetch).not.toHaveBeenCalled();
  });

  it("maps a picture start's refusals", async () => {
    apiFetch.mockRejectedValueOnce(
      new ApiError(400, {
        code: "validation_error",
        message: "Maydonlarni tekshiring.",
        errors: [{ field: "image_id", code: "does_not_exist", message: "Bunday rasm yo‘q." }],
        request_id: "r",
      }),
    );
    expect(
      await startHeroPicture(
        { slideId: "9", shape: "desktop", imageId: "4", templateId: "5" },
        KEY,
        CSRF,
      ),
    ).toMatchObject({ ok: false, fieldErrors: { imageId: "Bunday rasm yo‘q." } });
    apiFetch.mockRejectedValueOnce(conflict("scenes_disabled", "Sahnalar o‘chirilgan."));
    expect(
      await startHeroPicture({ slideId: "9", shape: "desktop", templateId: "5" }, KEY, CSRF),
    ).toEqual({ ok: false, error: "Sahnalar o‘chirilgan.", code: "scenes_disabled" });
  });

  it("uses a finished picture, then reads the slide and revalidates", async () => {
    apiFetch.mockResolvedValueOnce(respond(200, { job: API_PICTURE_JOB }));
    apiFetch.mockResolvedValueOnce(
      respond(200, {
        id: 9,
        status: "draft",
        position: 1,
        starts_at: null,
        ends_at: null,
        published_at: null,
        created_at: "2026-11-29T10:00:00Z",
        updated_at: "2026-11-29T10:01:00Z",
        created_by: null,
        updated_by: null,
        product: { id: 1, name: "Serum", price: 1, image_url: null, visible: true, card: null },
        draft: {
          image_url: null,
          image_width: null,
          image_height: null,
          image_mobile_url: null,
          image_mobile_width: null,
          image_mobile_height: null,
          layout: "clinical",
          tone: "ivory",
          overlay: 70,
          headline: {},
          subtitle: {},
          badge: {},
          benefits: [],
        },
        live: null,
        has_changes: false,
        showing: false,
        issue: null,
      }),
    );
    const used = await applyHeroPicture("77", "9", KEY, CSRF);
    expect(used).toMatchObject({ ok: true, data: { id: "9", status: "draft" } });
    expect(apiFetch.mock.calls[0]).toEqual([
      "/api/v1/admin/scenes/jobs/77/hero/",
      expect.objectContaining({ method: "POST", idempotencyKey: KEY }),
    ]);
    expect(apiFetch.mock.calls[1]![0]).toBe("/api/v1/admin/hero-slides/9/");
    expect(updateTag).toHaveBeenCalledWith("shop:home");
    expect(refresh).toHaveBeenCalled();
    apiFetch.mockRejectedValueOnce(conflict("scene_job_not_ready", "Tayyor emas."));
    expect(await applyHeroPicture("77", "9", KEY, CSRF)).toMatchObject({
      ok: false,
      code: "scene_job_not_ready",
    });
  });
});

describe("hero AI — mock mode", () => {
  const input = { languages: [] as string[], parts: [] as string[], current: {} };

  beforeEach(() => {
    process.env.GLOWDERMA_DATA_SOURCE = "mock";
    resetHeroSlides();
    resetHeroAi();
  });

  const slideId = async () => (await getHeroSlides(false))[0]!.id;

  it("finishes a text job on the second poll, with a flagged claim and a skipped key", async () => {
    const started = await startHeroText(await slideId(), input, KEY, CSRF);
    if (!started.ok) throw new Error(started.error);
    expect(started.data).toMatchObject({ mode: "hero", state: "queued", result: null });
    expect(started.data.keys).toHaveLength(21);
    // The same job is answered while it runs.
    const again = await startHeroText(await slideId(), input, KEY, CSRF);
    expect(again.ok && again.data.id).toBe(started.data.id);
    const first = await pollAssistantJob(started.data.id, CSRF);
    expect(first).toMatchObject({ ok: true, data: { state: "running" } });
    const second = await pollAssistantJob(started.data.id, CSRF);
    if (!second.ok) throw new Error(second.error);
    expect(second.data.state).toBe("succeeded");
    const byKey = new Map(second.data.result!.suggestions.map((s) => [s.key, s]));
    expect(byKey.get("hero.uz.badge")?.warnings).toEqual(["unsupported_claim"]);
    expect(byKey.get("hero.ru.headline")?.suggested).toMatch(/уход/);
    expect(byKey.get("hero.icon.1")?.suggested).toBe("droplet");
    expect(byKey.has("hero.en.benefit3")).toBe(false);
    expect(second.data.result!.notes.keys).toContainEqual(
      expect.objectContaining({ key: "hero.en.benefit3", kind: "skipped" }),
    );
  });

  it("writes one part again without touching the others, and reports an unchanged text", async () => {
    const id = await slideId();
    const started = await startHeroText(
      id,
      {
        languages: ["ru"],
        parts: ["benefit2"],
        current: { "hero.ru.benefit2": "Подходит для ежедневного ухода" },
      },
      KEY,
      CSRF,
    );
    if (!started.ok) throw new Error(started.error);
    expect(started.data.keys).toEqual(["hero.ru.benefit2", "hero.icon.2"]);
    await pollAssistantJob(started.data.id, CSRF);
    const done = await pollAssistantJob(started.data.id, CSRF);
    expect(done.ok && done.data.result?.suggestions.map((s) => s.key)).toEqual(["hero.icon.2"]);
    expect(done.ok && done.data.result?.notes.keys).toEqual([
      { key: "hero.ru.benefit2", kind: "unchanged", reason: "" },
    ]);
  });

  it("records the accepted keys once, and only keys the job suggested", async () => {
    const started = await startHeroText(await slideId(), input, KEY, CSRF);
    if (!started.ok) throw new Error(started.error);
    const { id } = started.data;
    expect(await acceptAssistantJob(id, [], CSRF)).toMatchObject({ ok: false });
    await pollAssistantJob(id, CSRF);
    await pollAssistantJob(id, CSRF);
    expect(await acceptAssistantJob(id, ["hero.uz.nothing"], CSRF)).toMatchObject({ ok: false });
    const accepted = await acceptAssistantJob(id, ["hero.uz.headline", "hero.icon.1"], CSRF);
    expect(accepted).toMatchObject({
      ok: true,
      data: { outcome: "partial", appliedKeys: ["hero.uz.headline", "hero.icon.1"] },
    });
    expect(await acceptAssistantJob(id, [], CSRF)).toMatchObject({
      ok: false,
      code: "assistant_job_not_ready",
    });
    // The slide itself was never written.
    const [slide] = await getHeroSlides(false);
    expect(slide!.draft.headline.uz).toBe("Teringiz uchun kundalik parvarish");
  });

  it("refuses a product with nothing to write from, and an unknown slide", async () => {
    const [slide] = await getHeroSlides(false);
    const product = PRODUCTS.find((row) => row.id === slide!.product.id)!;
    const texts = structuredClone(product.texts);
    for (const language of ["uz", "ru", "en"] as const) {
      Object.assign(product.texts[language], {
        shortDescription: "",
        description: "",
        ingredients: "",
        usage: "",
      });
    }
    try {
      expect(await startHeroText(slide!.id, input, KEY, CSRF)).toMatchObject({
        ok: false,
        code: "hero_text_no_facts",
      });
    } finally {
      Object.assign(product.texts, texts);
    }
    expect(await startHeroText("999", input, KEY, CSRF)).toMatchObject({ ok: false });
  });

  it("makes a picture on the second poll and uses it as the draft picture", async () => {
    const [, draft] = await getHeroSlides(false);
    expect(draft!.draft.imageMobile).toBeNull();
    const request = { slideId: draft!.id, shape: "mobile" as const, templateId: "5" };
    const started = await startHeroPicture(request, KEY, CSRF);
    if (!started.ok) throw new Error(started.error);
    expect(started.data).toMatchObject({
      state: "queued",
      hero: { slideId: draft!.id, shape: "mobile", layout: "clinical" },
    });
    const same = await startHeroPicture(request, KEY, CSRF);
    expect(same.ok && same.data.id).toBe(started.data.id);
    expect(await applyHeroPicture(started.data.id, draft!.id, KEY, CSRF)).toMatchObject({
      ok: false,
      code: "scene_job_not_ready",
    });
    expect(await pollSceneJob(started.data.id, CSRF)).toMatchObject({
      ok: true,
      data: { state: "running" },
    });
    const done = await pollSceneJob(started.data.id, CSRF);
    expect(done).toMatchObject({
      ok: true,
      data: { state: "succeeded", result: { url: "/mock/scene-candidate.webp" } },
    });
    const used = await applyHeroPicture(started.data.id, draft!.id, KEY, CSRF);
    expect(used.ok && used.data.draft.imageMobile).toEqual({
      src: "/mock/scene-candidate.webp",
      width: 1200,
      height: 1500,
    });
    expect(used.ok && used.data.draft.image).toBeNull();
    // Used once: neither again nor discarded.
    expect(await applyHeroPicture(started.data.id, draft!.id, KEY, CSRF)).toMatchObject({
      ok: false,
    });
    expect(await discardSceneJob(started.data.id, KEY, CSRF)).toMatchObject({
      ok: false,
      code: "scene_job_not_ready",
    });
  });

  it("discards a finished picture and refuses a typed scene with a person", async () => {
    const [, draft] = await getHeroSlides(false);
    const started = await startHeroPicture(
      { slideId: draft!.id, shape: "desktop", customPrompt: "marmar stol, yumshoq nur" },
      KEY,
      CSRF,
    );
    if (!started.ok) throw new Error(started.error);
    expect(started.data.template).toMatchObject({
      key: "custom",
      customText: "marmar stol, yumshoq nur",
    });
    await pollSceneJob(started.data.id, CSRF);
    await pollSceneJob(started.data.id, CSRF);
    expect(await discardSceneJob(started.data.id, KEY, CSRF)).toMatchObject({
      ok: true,
      data: { outcome: "discarded", result: null },
    });
    expect((await getHeroSlides(false))[1]!.draft.image).toBeNull();
    const refused = await startHeroPicture(
      { slideId: draft!.id, shape: "desktop", customPrompt: "a woman holding the bottle" },
      KEY,
      CSRF,
    );
    if (!refused.ok) throw new Error(refused.error);
    await pollSceneJob(refused.data.id, CSRF);
    expect(await pollSceneJob(refused.data.id, CSRF)).toMatchObject({
      ok: true,
      data: { state: "failed", error: { code: "scene_custom_refused" } },
    });
    expect(
      await startHeroPicture({ slideId: "999", shape: "desktop", templateId: "5" }, KEY, CSRF),
    ).toMatchObject({ ok: false, code: "hero_slide_unavailable" });
  });
});
