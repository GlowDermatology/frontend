import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { StaffSession, VerifyStaffOptions } from "./auth";

/**
 * The «Bosh sahifa» save (admin contract §2.21) in both data modes, and its mapper: a save sends
 * the ids in order, revalidates the storefront's `shop:home`, and maps the server's refusals.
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

import { ApiError } from "./api/errors";
import { mapHomeSection } from "./api/mappers";
import type { ApiHomeSection } from "./api/types";
import { saveHomeSection } from "./home-sections.actions";
import { getHomeSections, resetHomeSections } from "./mock/home-sections";

const KEY = "6f1c2a0e-9b8d-4c37-8a1e-2f3b4c5d6e7f";
const CSRF = "csrf-token";
const originalSource = process.env.GLOWDERMA_DATA_SOURCE;
const respond = (status: number, data: unknown) => ({ status, data, headers: new Headers() });

const API_SECTION: ApiHomeSection = {
  key: "spotlight",
  manual: true,
  limit: 6,
  picks: [
    { id: "12", name: "Krem", image_url: "http://m/a.webp", issue: null },
    { id: "7", name: "Serum", image_url: null, issue: "no_image" },
  ],
  automatic: [{ id: "3", name: "Tonik", image_url: null, issue: null }],
};

beforeEach(() => {
  apiFetch.mockReset();
  refresh.mockReset();
  updateTag.mockReset();
  verifyStaff.mockResolvedValue({ ok: true, mode: "mock" });
});

afterEach(() => {
  if (originalSource === undefined) delete process.env.GLOWDERMA_DATA_SOURCE;
  else process.env.GLOWDERMA_DATA_SOURCE = originalSource;
});

describe("the home section mapper", () => {
  it("maps the picks with their issues, and drops an unknown section or issue", () => {
    expect(mapHomeSection(API_SECTION)).toEqual({
      key: "spotlight",
      manual: true,
      limit: 6,
      picks: [
        { id: "12", name: "Krem", imageUrl: "http://m/a.webp", issue: null },
        { id: "7", name: "Serum", imageUrl: null, issue: "no_image" },
      ],
      automatic: [{ id: "3", name: "Tonik", imageUrl: null, issue: null }],
    });
    expect(mapHomeSection({ ...API_SECTION, key: "banners" as never })).toBeNull();
    const odd = mapHomeSection({
      ...API_SECTION,
      picks: [{ id: "1", name: "x", image_url: null, issue: "stale" as never }],
    });
    expect(odd?.picks[0]?.issue).toBeNull();
  });
});

describe("saving a section — api mode", () => {
  beforeEach(() => {
    process.env.GLOWDERMA_DATA_SOURCE = "api";
    verifyStaff.mockResolvedValue({ ok: true, mode: "api", token: "t", sid: null });
  });

  it("PUTs the ids in order, revalidates the storefront home, then refreshes", async () => {
    apiFetch.mockResolvedValueOnce(respond(200, API_SECTION));
    const result = await saveHomeSection("spotlight", ["12", "7"], KEY, CSRF);
    expect(result).toMatchObject({ ok: true, data: { key: "spotlight", manual: true } });
    const [path, init] = apiFetch.mock.calls[0]!;
    expect(path).toBe("/api/v1/admin/home-sections/spotlight/");
    expect(init).toMatchObject({ method: "PUT", body: { ids: ["12", "7"] }, idempotencyKey: KEY });
    expect(updateTag).toHaveBeenCalledWith("shop:home");
    expect(refresh).toHaveBeenCalled();
  });

  it("maps a refusal onto ids and does not revalidate", async () => {
    apiFetch.mockRejectedValueOnce(
      new ApiError(400, {
        code: "validation_error",
        message: "Maydonlarni tekshiring.",
        errors: [
          { field: "ids", code: "home_pick_unavailable", message: "«Serum» aksiyada emas." },
        ],
        request_id: "r",
      }),
    );
    expect(await saveHomeSection("promo", ["7"], KEY, CSRF)).toMatchObject({
      ok: false,
      fieldErrors: { ids: "«Serum» aksiyada emas." },
    });
    expect(updateTag).not.toHaveBeenCalled();
  });

  it("refuses an unknown section and too many ids before the round trip", async () => {
    expect(await saveHomeSection("banners", [], KEY, CSRF)).toMatchObject({ ok: false });
    const many = Array.from({ length: 13 }, (_, index) => String(index + 1));
    expect(await saveHomeSection("new", many, KEY, CSRF)).toMatchObject({ ok: false });
    expect(apiFetch).not.toHaveBeenCalled();
  });
});

describe("saving a section — mock mode", () => {
  beforeEach(() => {
    process.env.GLOWDERMA_DATA_SOURCE = "mock";
    resetHomeSections();
  });

  it("keeps the picks, refuses what customers could not see, and [] is automatic again", async () => {
    const before = await getHomeSections();
    expect(before.map((section) => section.key)).toEqual([
      "spotlight",
      "new",
      "promo",
      "bestsellers",
      "categories",
      "specialists",
    ]);
    expect(before.every((section) => !section.manual)).toBe(true);
    const automatic = before.find((section) => section.key === "new")!.automatic;
    const ids = [automatic[1]!.id, automatic[0]!.id];
    const saved = await saveHomeSection("new", ids, KEY, CSRF);
    expect(saved).toMatchObject({ ok: true, data: { manual: true } });
    expect(saved.ok && saved.data.picks.map((pick) => pick.id)).toEqual(ids);
    const categories = before.find((section) => section.key === "categories")!.automatic;
    expect((await saveHomeSection("categories", [categories[0]!.id], KEY, CSRF)).ok).toBe(true);
    expect(await saveHomeSection("new", ["999999"], KEY, CSRF)).toMatchObject({
      ok: false,
      fieldErrors: { ids: "Topilmadi." },
    });
    expect(await saveHomeSection("new", [ids[0]!, ids[0]!], KEY, CSRF)).toMatchObject({
      ok: false,
    });
    const back = await saveHomeSection("new", [], KEY, CSRF);
    expect(back).toMatchObject({ ok: true, data: { manual: false, picks: [] } });
  });
});
