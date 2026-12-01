import { describe, expect, it } from "vitest";

import {
  SIDEBAR_KEY,
  SIDEBAR_SCRIPT,
  buildSidebarScript,
  isSidebarShortcut,
  isTypingTarget,
  parseSidebarState,
  toggledSidebarState,
} from "./sidebar-state";

const key = (over: Partial<Parameters<typeof isSidebarShortcut>[0]>) => ({
  key: "b",
  ctrlKey: false,
  metaKey: false,
  altKey: false,
  shiftKey: false,
  ...over,
});

/** Runs the script against a fake `localStorage` / `document` and returns the dataset. */
function run(script: string, getItem: () => string | null) {
  const dataset: Record<string, string> = {};
  new Function("localStorage", "document", script)({ getItem }, { documentElement: { dataset } });
  return dataset;
}

describe("sidebar state", () => {
  it("parses only the two states", () => {
    expect(parseSidebarState("collapsed")).toBe("collapsed");
    expect(parseSidebarState("expanded")).toBe("expanded");
    expect(parseSidebarState("wide")).toBeUndefined();
    expect(parseSidebarState(null)).toBeUndefined();
  });

  it("toggles", () => {
    expect(toggledSidebarState("collapsed")).toBe("expanded");
    expect(toggledSidebarState("expanded")).toBe("collapsed");
  });

  it("detects Ctrl/Cmd+B only", () => {
    expect(isSidebarShortcut(key({ ctrlKey: true }))).toBe(true);
    expect(isSidebarShortcut(key({ metaKey: true, key: "B" }))).toBe(true);
    expect(isSidebarShortcut(key({}))).toBe(false);
    expect(isSidebarShortcut(key({ ctrlKey: true, shiftKey: true }))).toBe(false);
    expect(isSidebarShortcut(key({ ctrlKey: true, altKey: true }))).toBe(false);
    expect(isSidebarShortcut(key({ ctrlKey: true, key: "k" }))).toBe(false);
  });

  it("ignores typing targets", () => {
    expect(isTypingTarget({ tagName: "INPUT" })).toBe(true);
    expect(isTypingTarget({ tagName: "textarea" })).toBe(true);
    expect(isTypingTarget({ tagName: "DIV", isContentEditable: true })).toBe(true);
    expect(isTypingTarget({ tagName: "BUTTON" })).toBe(false);
    expect(isTypingTarget(null)).toBe(false);
  });
});

describe("sidebar head script", () => {
  it("marks the document when the stored state is collapsed", () => {
    const raw = JSON.stringify({ v: 1, data: "collapsed" });
    expect(run(SIDEBAR_SCRIPT, () => raw)).toEqual({ sidebar: "collapsed" });
  });

  it("leaves the default for expanded, missing, foreign-version and corrupt values", () => {
    expect(run(SIDEBAR_SCRIPT, () => JSON.stringify({ v: 1, data: "expanded" }))).toEqual({});
    expect(run(SIDEBAR_SCRIPT, () => null)).toEqual({});
    expect(run(SIDEBAR_SCRIPT, () => JSON.stringify({ v: 2, data: "collapsed" }))).toEqual({});
    expect(run(SIDEBAR_SCRIPT, () => "{nope")).toEqual({});
  });

  it("survives blocked storage", () => {
    expect(
      run(SIDEBAR_SCRIPT, () => {
        throw new Error("blocked");
      }),
    ).toEqual({});
  });

  it("reads the key it is built for", () => {
    const script = buildSidebarScript("other", 3);
    expect(script).toContain('"other"');
    expect(SIDEBAR_SCRIPT).toContain(JSON.stringify(SIDEBAR_KEY));
  });
});
