import { describe, expect, it } from "vitest";

import {
  buildBeaconBody,
  dismissOutcome,
  parseBeaconBody,
  pendingReducer,
  visibleRows,
} from "./pending-delete";

describe("pendingReducer", () => {
  it("hides a key once and restores it", () => {
    const hidden = pendingReducer([], { type: "hide", key: "a" });
    expect(hidden).toEqual(["a"]);
    expect(pendingReducer(hidden, { type: "hide", key: "a" })).toBe(hidden);
    expect(pendingReducer(hidden, { type: "hide", key: "b" })).toEqual(["a", "b"]);
    expect(pendingReducer(["a", "b"], { type: "restore", key: "a" })).toEqual(["b"]);
  });

  it("returns the same state when restoring an unknown key", () => {
    const state = ["a"];
    expect(pendingReducer(state, { type: "restore", key: "z" })).toBe(state);
  });
});

describe("visibleRows", () => {
  const rows = [{ k: "1" }, { k: "2" }, { k: "3" }];
  const keyOf = (row: { k: string }) => row.k;

  it("returns the same array when nothing is hidden", () => {
    expect(visibleRows(rows, [], keyOf)).toBe(rows);
  });

  it("drops hidden rows and keeps the order, so an undone row returns to its place", () => {
    expect(visibleRows(rows, ["2"], keyOf).map(keyOf)).toEqual(["1", "3"]);
    expect(visibleRows(rows, [], keyOf).map(keyOf)).toEqual(["1", "2", "3"]);
  });
});

describe("dismissOutcome", () => {
  it("undoes only for the action; every other reason commits the delete", () => {
    expect(dismissOutcome("action")).toBe("undo");
    expect(dismissOutcome("timeout")).toBe("commit");
    expect(dismissOutcome("close")).toBe("commit");
    expect(dismissOutcome("evicted")).toBe("commit");
  });
});

describe("beacon body", () => {
  const body = (value: unknown) => JSON.stringify(value);

  it("round-trips", () => {
    const items = [
      { kind: "banner" as const, id: "12" },
      { kind: "category" as const, id: "serums" },
    ];
    expect(parseBeaconBody(buildBeaconBody("tok", items))).toEqual({ csrf: "tok", items });
  });

  it("carries the attribute kinds by slug", () => {
    const items = [
      { kind: "brand" as const, id: "cerave" },
      { kind: "skin-type" as const, id: "dry" },
      { kind: "concern" as const, id: "acne" },
    ];
    expect(parseBeaconBody(buildBeaconBody("tok", items))).toEqual({ csrf: "tok", items });
  });

  it("rejects anything else", () => {
    expect(parseBeaconBody("")).toBeNull();
    expect(parseBeaconBody("{")).toBeNull();
    expect(parseBeaconBody(body({ csrf: "", items: [{ kind: "banner", id: "1" }] }))).toBeNull();
    expect(parseBeaconBody(body({ csrf: "t", items: [] }))).toBeNull();
    expect(parseBeaconBody(body({ csrf: "t", items: [{ kind: "order", id: "1" }] }))).toBeNull();
    expect(parseBeaconBody(body({ csrf: "t", items: [{ kind: "banner", id: 1 }] }))).toBeNull();
    const many = Array.from({ length: 21 }, () => ({ kind: "banner", id: "1" }));
    expect(parseBeaconBody(body({ csrf: "t", items: many }))).toBeNull();
  });
});
