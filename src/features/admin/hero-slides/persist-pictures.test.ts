import { describe, expect, it, vi } from "vitest";

import type { ActionResult } from "@/data/types";
import type { Crop } from "@/domain/crop";
import type { AdminHeroSlide } from "@/domain/hero-admin";

import {
  persistSlidePictures,
  type PendingPictures,
  type PictureActions,
} from "./persist-pictures";

const slide = (id: string) => ({ id }) as unknown as AdminHeroSlide;
const ok = (id: string): ActionResult<AdminHeroSlide> => ({ ok: true, data: slide(id) });
const crop: Crop = [0.1, 0.2, 0.5, 0.4];
const file = new File(["x"], "a.png", { type: "image/png" });

function actions(overrides: Partial<PictureActions> = {}) {
  const calls: string[] = [];
  const stub: PictureActions = {
    upload: vi.fn(async (_s, _f, key) => (calls.push(`upload:${key}`), ok(`up-${key}`))),
    remove: vi.fn(
      async (_s, shape, key) => (calls.push(`remove:${shape}:${key}`), ok(`rm-${key}`)),
    ),
    apply: vi.fn(async (job, _s, key) => (calls.push(`apply:${job}:${key}`), ok(`ai-${key}`))),
    ...overrides,
  };
  return { stub, calls };
}

describe("persistSlidePictures", () => {
  it("uploads, removes and applies in desktop→mobile order", async () => {
    const { stub, calls } = actions();
    const done: string[] = [];
    const pending: PendingPictures = {
      mobile: { kind: "ai", jobId: "j1", previewUrl: "blob:m", key: "km" },
      desktop: {
        kind: "upload",
        file,
        crop,
        size: { width: 100, height: 80 },
        previewUrl: "blob:d",
        key: "kd",
      },
    };
    const result = await persistSlidePictures({
      slideId: "s1",
      pending,
      actions: stub,
      onDone: (s) => done.push(s),
    });
    expect(calls).toEqual(["upload:kd", "apply:j1:km"]);
    expect(done).toEqual(["desktop", "mobile"]);
    expect(result).toEqual(ok("ai-km"));

    const second = actions();
    await persistSlidePictures({
      slideId: "s1",
      pending: { desktop: { kind: "remove", key: "a" }, mobile: { kind: "remove", key: "b" } },
      actions: second.stub,
      onDone: () => {},
    });
    expect(second.calls).toEqual(["remove:desktop:a", "remove:mobile:b"]);
  });

  it("stops at the first failure and keeps later pictures pending", async () => {
    const failure = {
      ok: false,
      error: "Rasm qabul qilinmadi",
      fieldErrors: { crop: "Kesish noto'g'ri" },
    } as ActionResult<AdminHeroSlide>;
    const { stub } = actions({ upload: vi.fn(async () => failure) });
    const onDone = vi.fn();
    const result = await persistSlidePictures({
      slideId: "s1",
      pending: {
        desktop: {
          kind: "upload",
          file,
          crop,
          size: { width: 100, height: 80 },
          previewUrl: "blob:d",
          key: "kd",
        },
        mobile: { kind: "ai", jobId: "j1", previewUrl: "blob:m", key: "km" },
      },
      actions: stub,
      onDone,
    });
    expect(result).toBe(failure);
    expect(onDone).not.toHaveBeenCalled();
    expect(stub.apply).not.toHaveBeenCalled();
  });

  it("returns null when nothing is pending", async () => {
    const { stub } = actions();
    const result = await persistSlidePictures({
      slideId: "s1",
      pending: {},
      actions: stub,
      onDone: () => {},
    });
    expect(result).toEqual({ ok: true, data: null });
  });

  it("sends the same FormData fields the field sends today", async () => {
    let sent: FormData | undefined;
    const { stub } = actions({ upload: vi.fn(async (_s, form) => ((sent = form), ok("x"))) });
    await persistSlidePictures({
      slideId: "s1",
      pending: {
        mobile: {
          kind: "upload",
          file,
          crop,
          size: { width: 400, height: 500 },
          previewUrl: "blob:m",
          key: "k",
        },
      },
      actions: stub,
      onDone: () => {},
    });
    expect(sent!.get("shape")).toBe("mobile");
    expect((sent!.get("image") as File).name).toBe("a.png");
    expect(JSON.parse(String(sent!.get("crop")))).toEqual(crop);
    expect(sent!.get("width")).toBe("400");
    expect(sent!.get("height")).toBe("500");
  });
});
