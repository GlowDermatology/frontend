import { describe, expect, it } from "vitest";

import {
  draftChanged,
  draftIds,
  homeSectionKind,
  isHomeSectionKey,
  savedSignature,
  startingPicks,
  type HomeSection,
} from "./home-section";

const item = (id: string) => ({ id, name: `#${id}`, imageUrl: null, issue: null });

const section = (manual: boolean): HomeSection => ({
  key: "new",
  manual,
  limit: 2,
  picks: manual ? [item("3"), item("1")] : [],
  automatic: [item("9"), item("8"), item("7")],
});

describe("home sections", () => {
  it("knows the sections and what each lists", () => {
    expect(isHomeSectionKey("spotlight")).toBe(true);
    expect(isHomeSectionKey("banners")).toBe(false);
    expect(homeSectionKind("promo")).toBe("products");
    expect(homeSectionKind("categories")).toBe("categories");
    expect(homeSectionKind("specialists")).toBe("specialists");
  });

  it("starts editing from the saved picks, or the automatic choice cut to the limit", () => {
    expect(startingPicks(section(true)).map((pick) => pick.id)).toEqual(["3", "1"]);
    expect(startingPicks(section(false)).map((pick) => pick.id)).toEqual(["9", "8"]);
  });

  it("sees a change of mode, ids or order, and sends none for automatic", () => {
    const saved = section(true);
    expect(draftChanged(saved, { manual: true, picks: saved.picks })).toBe(false);
    expect(draftChanged(saved, { manual: true, picks: [item("1"), item("3")] })).toBe(true);
    expect(draftChanged(saved, { manual: false, picks: saved.picks })).toBe(true);
    expect(draftChanged(section(false), { manual: false, picks: [item("5")] })).toBe(false);
    expect(draftIds({ manual: true, picks: [item("1"), item("3")] })).toEqual(["1", "3"]);
    expect(draftIds({ manual: false, picks: [item("1")] })).toEqual([]);
  });

  it("signs what is saved, so a refreshed copy of the same section keeps a draft", () => {
    const saved = section(true);
    const refreshed: HomeSection = { ...saved, automatic: [] };
    expect(savedSignature(refreshed)).toBe(savedSignature(saved));
    expect(savedSignature({ ...saved, picks: [item("1"), item("3")] })).not.toBe(
      savedSignature(saved),
    );
    expect(savedSignature(section(false))).toBe("automatic:");
  });
});
