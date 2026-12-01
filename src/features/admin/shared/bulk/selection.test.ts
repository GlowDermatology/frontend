import { describe, expect, it } from "vitest";

import {
  EMPTY_SELECTION,
  pageSelection,
  pageToggleAction,
  selectionReducer,
  type SelectionState,
} from "./selection";

const state = (...selected: string[]): SelectionState => ({ selected });
const page = ["1", "2", "3", "4"];

describe("selectionReducer", () => {
  it("toggles a row on and off", () => {
    const on = selectionReducer(EMPTY_SELECTION, { type: "toggle", id: "2", limit: 50 });
    expect(on.selected).toEqual(["2"]);
    expect(selectionReducer(on, { type: "toggle", id: "2", limit: 50 }).selected).toEqual([]);
  });

  it("refuses a row past the limit and returns the same state", () => {
    const full = state("1", "2");
    expect(selectionReducer(full, { type: "toggle", id: "3", limit: 2 })).toBe(full);
    // Deselecting is still allowed at the limit.
    expect(selectionReducer(full, { type: "toggle", id: "1", limit: 2 }).selected).toEqual(["2"]);
  });

  it("selects the page up to the limit, keeping what was selected", () => {
    expect(
      selectionReducer(state("9"), { type: "selectPage", ids: page, limit: 3 }).selected,
    ).toEqual(["9", "1", "2"]);
    expect(
      selectionReducer(EMPTY_SELECTION, { type: "selectPage", ids: page, limit: 50 }).selected,
    ).toEqual(page);
  });

  it("deselects the page, leaving other selected rows", () => {
    expect(
      selectionReducer(state("9", "1", "2"), { type: "deselectPage", ids: page }).selected,
    ).toEqual(["9"]);
  });

  it("clears and retains; unchanged results keep the object", () => {
    expect(selectionReducer(state("1", "2"), { type: "clear" })).toBe(EMPTY_SELECTION);
    expect(selectionReducer(EMPTY_SELECTION, { type: "clear" })).toBe(EMPTY_SELECTION);
    expect(
      selectionReducer(state("1", "2", "3"), { type: "retain", ids: ["2", "9"] }).selected,
    ).toEqual(["2"]);
    const same = state("1");
    expect(selectionReducer(same, { type: "retain", ids: ["1", "2"] })).toBe(same);
    expect(selectionReducer(same, { type: "selectPage", ids: ["1"], limit: 50 })).toBe(same);
  });
});

describe("pageSelection / pageToggleAction", () => {
  it("reports none, some and all of the page", () => {
    expect(pageSelection([], page)).toBe("none");
    expect(pageSelection(["1"], page)).toBe("some");
    expect(pageSelection(["9", "1"], page)).toBe("some");
    expect(pageSelection(page, page)).toBe("all");
    expect(pageSelection(["1"], [])).toBe("none");
  });

  it("the header selects the rest, or deselects when full or capped", () => {
    expect(pageToggleAction([], page, 50)).toEqual({ type: "selectPage", ids: page, limit: 50 });
    expect(pageToggleAction(["1"], page, 50)).toEqual({ type: "selectPage", ids: page, limit: 50 });
    expect(pageToggleAction(page, page, 50)).toEqual({ type: "deselectPage", ids: page });
    // 2 of 4 selected and the cap is 2: it cannot grow, so the click clears the page.
    expect(pageToggleAction(["1", "2"], page, 2)).toEqual({ type: "deselectPage", ids: page });
  });
});
