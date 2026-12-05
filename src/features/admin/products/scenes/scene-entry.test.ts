import { describe, expect, it } from "vitest";

import type { SceneJob } from "@/domain/scene";

import { sceneEntry } from "./scene-entry";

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
