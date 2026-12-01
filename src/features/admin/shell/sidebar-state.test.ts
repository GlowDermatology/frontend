import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import {
  SIDEBAR_KEY,
  SIDEBAR_SCRIPT,
  buildSidebarScript,
  isSidebarShortcut,
  isTypingTarget,
  mainMaxWidth,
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

describe("page column width", () => {
  it("grows by exactly the width the aside gives up", () => {
    expect(mainMaxWidth("expanded")).toBe(1280);
    expect(mainMaxWidth("collapsed")).toBe(1280 + (248 - 76));
  });

  it("is mirrored by the stylesheet's custom property and cap", () => {
    const css = readFileSync("src/app/globals.css", "utf8");
    expect(css).toMatch(/--gd-aside-w:\s*248px/);
    expect(css).toMatch(/html\[data-sidebar="collapsed"\]\s*\{\s*--gd-aside-w:\s*76px/);
    expect(css).toContain("max-width: calc(1280px + 248px - var(--gd-aside-w))");
  });
});
