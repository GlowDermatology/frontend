import { describe, expect, it } from "vitest";

import type { SceneJob } from "@/domain/scene";

import { sceneEntry, shouldDiscardOnClose } from "./scene-entry";

describe("sceneEntry", () => {
  it("builds a form tile from a finished scene job", () => {
    const job = {
      id: "42",
      sourceImageId: "7",
      result: { url: "https://x/c.webp" },
    } as unknown as SceneJob;
    expect(sceneEntry(job, "Rasm 1")).toEqual({
      id: "scene-42",
      label: "Rasm 1",
      src: "https://x/c.webp",
      alt: { uz: "", ru: "", en: "" },
    });
  });
});

describe("shouldDiscardOnClose", () => {
  const job = { id: "42" } as unknown as SceneJob;

  it("discards a candidate nobody added", () => {
    expect(shouldDiscardOnClose(job, new Set())).toBe(true);
    expect(shouldDiscardOnClose(job, new Set(["7"]))).toBe(true);
  });

  it("keeps a candidate already added to the gallery (the save accepts it)", () => {
    expect(shouldDiscardOnClose(job, new Set(["42"]))).toBe(false);
  });

  it("has nothing to discard without a job", () => {
    expect(shouldDiscardOnClose(null, new Set())).toBe(false);
  });
});
